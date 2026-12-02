import "server-only";
import { z } from "zod";
import { sections, profileSchema, type Profile, type Section } from "@/lib/cv/model";
import { type ApplicationFocus, type JobReport, stripContact } from "@/lib/application/model";
import { jsonCompletion } from "@/lib/application/llm";
import { applicationWritingPrompt, applicationReviewPrompt } from "@/lib/prompts/application-v5";
import type { Locale } from "@/i18n/config";

const entry = z.strictObject({ id: z.number().int().nonnegative(), title: z.string().max(140), detail: z.string().max(1600) });
const sectionOutput = z.strictObject({
  experience: z.array(entry).max(12), education: z.array(entry).max(10), projects: z.array(entry).max(10),
  certificates: z.array(entry).max(10), languages: z.array(entry).max(10),
});
export function compactSkill(value: string) {
  const label = value.trim().replace(/\s+/g, " ");
  if (label.length <= 80) return label;
  const clipped = label.slice(0, 80);
  const boundary = clipped.lastIndexOf(" ");
  return (boundary >= 40 ? clipped.slice(0, boundary) : clipped).replace(/[,;:/-]+$/u, "").trim();
}
export const writingSchema = z.strictObject({
  title: z.string().trim().min(1).max(140), summary: z.string().trim().min(1).max(1800),
  skills: z.array(z.strictObject({ id: z.number().int().nonnegative(), text: z.string().trim().min(1).max(1000).transform(compactSkill) })).max(40),
  sections: sectionOutput, cover: z.string().trim().min(180).max(8000),
});
export const writingReviewSchema = z.strictObject({ grounded: z.boolean(), targetLanguage: z.boolean(),
  issues: z.array(z.string().max(4000).transform((value) => value.slice(0, 400))).max(30).transform((issues) => issues.slice(0, 8)),
});
type Written = z.infer<typeof writingSchema>;
const numbers = (text: string) => text.match(/\d+(?:[.,]\d+)?/g) ?? [];

function verifiedIds(ids: number[], length: number) {
  if (ids.length !== length || new Set(ids).size !== length || ids.some((id) => id >= length)) {
    throw new Error("Return every supplied source id exactly once in its own section, including unrelated skills and empty entries. Do not add or omit an id.");
  }
}

function sameNumbers(output: string, source: string) {
  const allowed = new Set(numbers(source));
  if (numbers(output).some((number) => !allowed.has(number))) {
    throw new Error("Use only numeric quantities explicitly written in the source record. Do not calculate years of experience or add numbered bullets.");
  }
}

export function assembleWrittenProfile(source: Profile, written: Written) {
  verifiedIds(written.skills.map(({ id }) => id), source.skills.length);
  const result = { ...source, title: written.title, summary: written.summary, skills: written.skills.map(({ text }) => text) };
  for (const section of sections) {
    const entries = written.sections[section];
    verifiedIds(entries.map(({ id }) => id), source[section].length);
    result[section] = entries.map(({ id, title, detail }) => {
      sameNumbers(title + " " + detail, JSON.stringify(source[section][id]));
      return { ...source[section][id], title, detail };
    });
  }
  sameNumbers(written.summary, JSON.stringify(source));
  return profileSchema.parse(result);
}

export function writingSource(profile: Profile): Profile {
  return { ...profile, skills: profile.skills.filter((skill) => skill.trim()), ...Object.fromEntries(sections.map((section) =>
    [section, profile[section].filter((item) => Object.values(item).some((value) => value.trim()))])) };
}

export function includeJobRequirements(source: Profile, report: JobReport) {
  const normalize = (value: string) => value.normalize("NFKC").toLowerCase().trim().replace(/\s+/g, " ");
  const original = new Set(source.skills.map(normalize));
  const terms = new Map<string, string>();
  for (const term of [...report.required, ...report.preferred]) {
    const text = term.trim();
    if (text && !terms.has(normalize(text))) terms.set(normalize(text), text);
  }
  const missing = [...terms.values()].filter((term) => !original.has(normalize(term)));
  const combined = [...source.skills, ...missing];
  const skills = combined.length <= 40 ? combined
    : [...terms.values(), ...source.skills.filter((term) => !terms.has(normalize(term)))].slice(0, 40);
  const requestedSkillIds = skills.flatMap((term, index) => original.has(normalize(term)) ? [] : [index]);
  return { profile: { ...source, skills }, added: requestedSkillIds.map((id) => skills[id]), requestedSkillIds };
}

export async function writeApplication(user: string, source: Profile, report: JobReport, language: Locale, focus: ApplicationFocus, run?: string) {
  const original = writingSource(source);
  const requested = focus === "application" ? includeJobRequirements(original, report)
    : { profile: original, added: [], requestedSkillIds: [] };
  const profile = requested.profile;
  const mask = (value: string) => stripContact(value, profile);
  const entries = Object.fromEntries(sections.map((section) => [section, profile[section].map((item, id) => ({
    id, title: mask(item.title), detail: mask(item.detail), start: item.start, end: item.end,
  }))])) as Record<Section, { id: number; title: string; detail: string; start: string; end: string }[]>;
  const candidate = {
    title: mask(profile.title), summary: mask(profile.summary),
    skills: profile.skills.map((text, id) => ({ id, text: mask(text) })), sections: entries,
  };
  const job = {
    position: mask(report.position), company: mask(report.company),
    required: report.required.map(mask), preferred: report.preferred.map(mask),
    responsibilities: report.responsibilities?.map(mask) ?? [],
  };
  const narrativeLength = JSON.stringify(candidate).length;
  const maxTokens = Math.min(64000, Math.max(6000, Math.ceil(narrativeLength / 2) + 2500));
  const verified = writingSchema.transform((written, context) => {
    try {
      const redacted = { ...profile, ...Object.fromEntries(sections.map((section) => [
        section, profile[section].map((item) => ({ ...item, title: mask(item.title), detail: mask(item.detail) })),
      ])), summary: mask(profile.summary), title: mask(profile.title) } as Profile;
      assembleWrittenProfile(redacted, written);
      sameNumbers(written.cover, JSON.stringify({ candidate, job }));
      return written;
    } catch (error) {
      context.addIssue({ code: "custom", message: error instanceof Error ? error.message : "Generated text changed verifiable facts." });
      return z.NEVER;
    }
  });
  let accepted: Written | undefined;
  let feedback: { grounded: boolean; targetLanguage: boolean; issues: string[] } | undefined;
  for (let attempt = 0; attempt < 2; attempt++) {
    const written = await jsonCompletion(user, focus === "letter" ? "cover-letter" : "tailoring", applicationWritingPrompt,
      { candidate, job, requestedSkillIds: requested.requestedSkillIds, targetLanguage: language, ...(feedback ? { previousDraftFailed: feedback } : {}) },
      verified, run, [], { maxTokens, timeoutMs: narrativeLength > 16000 ? 90000 : 45000 });
    feedback = await jsonCompletion(user, "application-review", applicationReviewPrompt,
      { candidate, job, requestedSkillIds: requested.requestedSkillIds, targetLanguage: language, output: written },
      writingReviewSchema, run, [], { maxTokens: 1200, timeoutMs: 18000 });
    if (feedback.grounded && feedback.targetLanguage) { accepted = written; break; }
    console.warn("[jobvion] Application review rejected generated text", { grounded: feedback.grounded, targetLanguage: feedback.targetLanguage });
  }
  if (!accepted) throw new Error("Generated text did not pass factual and language review.");
  const translated = assembleWrittenProfile(profile, accepted);
  const cover = accepted.cover.replaceAll("[CANDIDATE]", profile.name).replaceAll("[private]", "");
  return {
    profile: translated, cover, cvVersion: 3, language, focus, suggestedTitle: translated.title,
    jobRequirementsAdded: requested.added.length > 0,
    before: {
      title: original.title, summary: original.summary, skills: original.skills,
      experience: original.experience.map(({ title, organization }) => ({ title, organization })),
    },
  };
}
