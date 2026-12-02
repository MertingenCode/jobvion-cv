import { z } from "zod";
import { cvLocale, profileSchema, sections, type Profile } from "@/lib/cv/model";
import { applicationCopy } from "@/lib/application/copy";
import type { Locale } from "@/i18n/config";

const short = (length: number) => z.string().trim().min(1).max(length);
export const reportSchema = z.strictObject({
  position: short(140), company: z.string().trim().max(140),
  required: z.array(short(80)).max(20), preferred: z.array(short(80)).max(16),
  responsibilities: z.array(short(160)).max(6).optional(),
  candidateMatches: z.array(z.strictObject({ term: short(80), evidence: short(500) })).max(36).optional(),
});
export type JobReport = z.infer<typeof reportSchema>;
const extractedTerms = z.array(z.string().max(16000)).max(100).nullish();
const extractedReport = z.object({
  position: z.string().trim().min(1).max(2000),
  company: z.string().max(2000).nullish(),
  required: extractedTerms,
  preferred: extractedTerms,
  responsibilities: extractedTerms,
});
export const selectionSchema = z.strictObject({
  skills: z.array(z.number().int().nonnegative()).max(40),
  experience: z.array(z.number().int().nonnegative()).max(12),
  evidence: z.array(z.number().int().nonnegative()).max(2),
  priorities: z.array(z.number().int().nonnegative()).max(2).optional(),
});
export type Selection = z.infer<typeof selectionSchema>;

export function stripContact(value: string, profile: Profile) {
  let safe = value;
  for (const item of [profile.name, profile.email, profile.phone, profile.location, profile.website]) {
    if (item.trim().length > 2) safe = safe.replace(new RegExp(item.trim().replace(/[.*+?^${}()|[\]\\]/g,"\\$&"), "giu"), "[private]");
  }
  return safe.replace(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi,"[private]")
    .replace(/https?:\/\/\S+/gi,"[private]")
    .replace(/(?:\+\d[\d .()-]{7,}\d|\b\d{10,15}\b)/g,"[private]");
}

const normalized = (value: string) => value.normalize("NFKC").toLowerCase().trim().replace(/\s+/g, " ");

function excerpt(value: string, limit: number) {
  const clean = value.trim().replace(/\s+/g, " ");
  if (clean.length <= limit) return clean;
  const words = clean.slice(0, limit + 1).replace(/\s+\S*$/, "").trim();
  return words.length && words.length <= limit ? words : clean.slice(0, limit);
}

export function groundedReportSchema(document: string) {
  return extractedReport.transform((report, context): JobReport => {
    const terms = (values: string[] | null | undefined, max = 80) =>
      (values ?? []).map((value) => excerpt(value, max)).filter(Boolean);
    try {
      const grounded = groundReport({
        position: excerpt(report.position, 140),
        company: excerpt(report.company ?? "", 140),
        required: terms(report.required),
        preferred: terms(report.preferred),
        responsibilities: terms(report.responsibilities, 160),
      }, document);
      return reportSchema.parse({
        ...grounded,
        required: [...new Set(grounded.required)].slice(0, 20),
        preferred: [...new Set(grounded.preferred)].slice(0, 16),
        responsibilities: [...new Set(grounded.responsibilities)].slice(0, 6),
      });
    } catch {
      context.addIssue({ code: "custom", path: ["position"], message: "Job title was not found in the posting." });
      return z.NEVER;
    }
  });
}

export function groundReport(report: JobReport, document: string) {
  const source = normalized(document);
  const found = (term: string) => {
    const text = normalized(term);
    return Boolean(text) && !text.includes("[private]") && source.includes(text);
  };
  if (!found(report.position)) throw new Error("Advertised role is missing.");
  return {
    position: report.position,
    company: found(report.company) ? report.company : "",
    required: report.required.filter(found),
    preferred: report.preferred.filter(found),
    ...(report.responsibilities ? { responsibilities: report.responsibilities.filter(found) } : {}),
  };
}

export function reportMatches(report: JobReport, profile: Profile) {
  const facts = [
    profile.title, profile.summary, ...profile.skills,
    ...sections.flatMap((section) => profile[section].flatMap(({ title, organization, detail }) => [title, organization, detail])),
  ].map(normalized);
  const seen = new Set<string>();
  const items = [...report.required.map((term) => ({term,level:"required" as const})),
    ...report.preferred.map((term) => ({term,level:"preferred" as const}))];
  return items.filter(({term}) => {
    const key = normalized(term);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).map((item) => {
    const needle = normalized(item.term).replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
    const pattern = new RegExp("(^|[^\\p{L}\\p{N}_])"+needle+"($|[^\\p{L}\\p{N}_])", "u");
    const quoted = report.candidateMatches?.some(({ term, evidence }) => normalized(term) === normalized(item.term) &&
      facts.some((fact) => fact.includes(normalized(evidence))));
    return { ...item, matched: quoted || facts.some((fact) => pattern.test(fact)) };
  });
}

export type ApplicationFocus = "application" | "letter";
export const tailoredCvVersion = 2;
const storedDraftSchema = z.looseObject({
  profile: profileSchema, language: cvLocale, focus: z.enum(["application", "letter"]).optional(),
  cvVersion: z.number().int().optional(),
});

export function applicationEvidence(profile: Profile) {
  return [...profile.experience, ...profile.projects, ...profile.education].map(({ title, detail }) => detail.trim() || title.trim());
}

export function applicationTopics(report: JobReport) {
  return report.responsibilities?.length ? report.responsibilities : [...report.required, ...report.preferred];
}

const tokens = (value: string) => normalized(value).split(/[^\p{L}\p{N}+#]+/u).filter(Boolean);
const topicWords = (phrases: string[]) => new Set(phrases.flatMap(tokens).filter((word) => word.length >= 3 && !/^\d+$/.test(word)));
const overlap = (value: string, terms: ReadonlySet<string>) =>
  [...new Set(tokens(value))].filter((term) => terms.has(term)).length;
const splitDetails = (detail: string) =>
  detail.split(/\r?\n|(?<=[.!?])\s+(?=[\p{Lu}])/u).map((line) => line.trim()).filter(Boolean);

export function tailoredSummary(profile: Profile, report: JobReport, locale: Locale, evidence: string[] = [], priorities: string[] = []) {
  const copy = applicationCopy[locale];
  const list = new Intl.ListFormat(locale, { style: "long", type: "conjunction" });
  const topics = priorities.length ? priorities : applicationTopics(report).slice(0, 2);
  const terms = topicWords([report.position, ...report.required, ...report.preferred, ...topics]);
  const exactMatches = new Set(reportMatches(report, profile).filter(({ matched }) => matched).map(({ term }) => normalized(term)));
  const relevantSkills = profile.skills.filter((skill) => exactMatches.has(normalized(skill)) || overlap(skill, terms) > 0).slice(0, 3);
  const template = relevantSkills.length ? copy.summarySkills
    : profile.title && normalized(profile.title) !== normalized(report.position) ? copy.summaryTransition : copy.summaryRole;
  const values: Record<string, string> = {
    role: report.position, skills: list.format(relevantSkills), title: profile.title,
  };
  const introduction = template.replace(/\{(role|skills|title)\}/gu, (_, field: string) => values[field]);
  const sentences = [...new Set([...evidence, ...applicationEvidence(profile), profile.summary].flatMap(splitDetails))];
  const relevantEvidence = sentences.map((sentence) => ({ sentence, score: overlap(sentence, terms) }))
    .filter(({ score }) => score > 0).sort((left, right) => right.score - left.score)[0]?.sentence;
  const proof = evidence.length
    ? evidence.flatMap(splitDetails).find((sentence) => overlap(sentence, terms) > 0) ?? relevantEvidence
    : relevantEvidence;
  const boundedProof = excerpt((proof ?? "").replace(/^[-•]\s*/, ""), 380);
  const context = topics.length && (!boundedProof || !relevantSkills.length)
    ? copy.summaryTopics.replace("{topics}", () => list.format(topics.map((topic) => topic.replace(/[.!?]+$/u, ""))))
    : "";
  return [introduction, boundedProof && (/[.!?]$/u.test(boundedProof) ? boundedProof : boundedProof + "."), context]
    .filter(Boolean).join(" ").slice(0, 1800);
}

export function displayDraft(output: unknown, report: JobReport, source: Profile) {
  const parsed = storedDraftSchema.safeParse(output);
  if (!parsed.success || parsed.data.focus === "letter" || (parsed.data.cvVersion ?? 0) >= tailoredCvVersion) return output;
  const draft = parsed.data;
  return {
    ...draft, cvVersion: tailoredCvVersion, suggestedTitle: report.position,
    profile: { ...draft.profile, title: report.position, summary: tailoredSummary(source, report, draft.language) },
  };
}

function prioritizeDetails(detail: string, terms: ReadonlySet<string>) {
  const lines = splitDetails(detail);
  if (lines.length < 2) return detail;
  const scored = lines.map((line, index) => {
    return { line, index, score: overlap(line, terms) };
  }).sort((left, right) => right.score - left.score || left.index - right.index);
  if (scored.every(({ index }, currentIndex) => index === currentIndex)) return detail;
  return scored.map(({ line }) => line).join("\n");
}

function reorder<T>(items: T[], proposed: number[]) {
  if (new Set(proposed).size !== proposed.length || proposed.some((index) => index < 0 || index >= items.length)) {
    throw new Error("Invalid profile reference.");
  }
  return [...proposed.map((index) => items[index]), ...items.filter((_, index) => !proposed.includes(index))];
}

export function buildApplication(profile: Profile, report: JobReport, selected: Selection, locale: Locale, focus: ApplicationFocus = "application") {
  const tailored = { ...profile, title: focus === "application" ? report.position : profile.title,
    skills: reorder(profile.skills, selected.skills),
    experience: reorder(profile.experience, selected.experience) };
  const evidence = applicationEvidence(profile);
  if (new Set(selected.evidence).size !== selected.evidence.length ||
      selected.evidence.some((index) => index < 0 || !evidence[index])) throw new Error("Invalid letter reference.");
  const copy = applicationCopy[locale];
  const list = new Intl.ListFormat(locale, { style: "long", type: "conjunction" });
  const intro = (report.company ? copy.atCompany : copy.applying)
    .replace(/\{(role|company)\}/g, (_, key: string) => key === "role" ? report.position : report.company);
  const topics = applicationTopics(report);
  const selectedTopics = [...new Set((selected.priorities ?? []).map((index) => topics[index]).filter(Boolean))];
  const interest = (selectedTopics.length ? selectedTopics : topics.slice(0, 2))
    .map((topic) => topic.replace(/[.!?]+$/u, ""));
  const picked = selected.evidence.map((index) => excerpt(evidence[index], 550));
  const relevantSkills = reportMatches(report, profile).filter(({ matched }) => matched).map(({ term }) => term).slice(0, 4);
  const skills = relevantSkills.length ? relevantSkills : tailored.skills.slice(0, 3);
  const background = profile.title && normalized(profile.title) !== normalized(report.position)
    ? copy.background.replace("{title}", () => profile.title) : "";
  if (focus === "application") {
    const terms = topicWords([report.position, ...report.required, ...selectedTopics]);
    const prioritize = (entries: Profile["experience"]) => entries.map((entry) => ({
      ...entry, detail: prioritizeDetails(entry.detail, terms),
    }));
    tailored.experience = prioritize(tailored.experience);
    const projectIndices = selected.evidence.filter((index) => index >= profile.experience.length &&
      index < profile.experience.length + profile.projects.length).map((index) => index - profile.experience.length);
    tailored.projects = prioritize(reorder(profile.projects, projectIndices));
    tailored.summary = tailoredSummary({ ...profile, skills: tailored.skills }, report, locale, picked, selectedTopics);
  }
  const proof = picked.length ? [copy.evidence, ...picked.map((item) => "- " + item)].join("\n") : excerpt(profile.summary, 550);
  const cover = [
    copy.greeting, intro + (interest.length ? " " + copy.interest.replace("{topics}", () => list.format(interest)) : ""),
    [background, proof].filter(Boolean).join("\n"),
    skills.length ? copy.letterSkills.replace("{skills}", () => list.format(skills)) : "",
    copy.closing, copy.signOff + "\n" + profile.name,
  ].filter(Boolean).join("\n\n");
  return {
    profile: tailored, cover, cvVersion: tailoredCvVersion, suggestedTitle: focus === "application" ? report.position : null,
    before: { title: profile.title, summary: profile.summary, skills: profile.skills, experience: profile.experience.map(({title, organization}) => ({title, organization})) },
  };
}
