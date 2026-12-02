import { describe, expect, it, vi } from "vitest";
import { assembleWrittenProfile, compactSkill, includeJobRequirements, writingReviewSchema, writingSchema, writingSource } from "@/lib/application/writing";
import { emptyEntry, initialProfile } from "@/lib/cv/model";

vi.mock("server-only", () => ({}));

const source = {
  ...initialProfile, name: "Deniz Kaya", title: "Yazılım Geliştirici", skills: ["Ekip çalışması"],
  experience: [{ ...emptyEntry, title: "Yazılım Geliştirici", organization: "Örnek Teknoloji", start: "2022-09",
    detail: "TypeScript ile rapor ekranları geliştirdim." }],
};
const output = writingSchema.parse({
  title: "Software Developer", summary: "Software developer with experience building reporting interfaces using TypeScript.",
  skills: [{ id: 0, text: "Teamwork" }],
  sections: { experience: [{ id: 0, title: "Software Developer", detail: "Developed reporting interfaces using TypeScript." }],
    education: [], projects: [], certificates: [], languages: [] },
  cover: "Dear Hiring Team,\n\nI am applying for your software development role. My background in reporting interfaces would help me contribute to your team. I would welcome the opportunity to discuss the work.\n\nKind regards,\n[CANDIDATE]",
});

describe("professional application writing", () => {
  it("accepts long translated requirements and bounds their skill labels before profile validation", () => {
    const long = "Professional experience developing cross-platform mobile application interfaces with TypeScript and automated testing";
    const written = writingSchema.parse({ ...output, skills: [{ id: 0, text: long }] });
    expect(written.skills[0].text.length).toBeLessThanOrEqual(80);
    expect(long.startsWith(written.skills[0].text)).toBe(true);
    expect(() => assembleWrittenProfile(source, written)).not.toThrow();
    expect(compactSkill("  C++   / SQL ")).toBe("C++ / SQL");
  });
  it("does not discard a valid review because an internal correction explanation is verbose", () => {
    const review = writingReviewSchema.parse({ grounded: false, targetLanguage: true, issues: Array.from({length:10},()=>"Correction. ".repeat(60)) });
    expect(review.issues).toHaveLength(8);
    expect(review.issues[0]).toHaveLength(400);
  });
  it("adds required and preferred job qualifications directly to a separate writing snapshot", () => {
    const report = { position: "Developer", company: "Example", required: ["TypeScript", "Kotlin"], preferred: ["TYPESCRIPT", "SQL"] };
    const expanded = includeJobRequirements(source, report);
    expect(expanded.profile.skills).toEqual(["Ekip çalışması", "TypeScript", "Kotlin", "SQL"]);
    expect(expanded.requestedSkillIds).toEqual([1, 2, 3]);
    expect(source.skills).toEqual(["Ekip çalışması"]);
    expect(expanded.profile.experience).toEqual(source.experience);
  });
  it("prioritizes every job requirement when the skill limit requires trimming unrelated terms", () => {
    const full = { ...source, skills: Array.from({length:39}, (_, index) => "Skill " + index) };
    const expanded = includeJobRequirements(full, { position: "Developer", company: "", required: ["Kotlin", "SQL"], preferred: [] });
    expect(expanded.profile.skills).toHaveLength(40);
    expect(expanded.added).toEqual(["Kotlin", "SQL"]);
    expect(expanded.requestedSkillIds).toEqual([0, 1]);
  });
  it("omits empty form placeholders without dropping partially completed facts or mutating the snapshot", () => {
    const input = { ...source, skills: ["", "  ", "TypeScript"], experience: [emptyEntry, { ...emptyEntry, organization: "Actual employer" }] };
    const clean = writingSource(input);
    expect(clean.skills).toEqual(["TypeScript"]);
    expect(clean.experience).toEqual([{ ...emptyEntry, organization: "Actual employer" }]);
    expect(input.experience).toHaveLength(2);
  });
  it("uses translated text while joining identity, employers and dates from the source snapshot", () => {
    const result = assembleWrittenProfile(source, output);
    expect(result.name).toBe(source.name);
    expect(result.skills).toEqual(["Teamwork"]);
    expect(result.experience[0]).toEqual({ ...source.experience[0], title: "Software Developer",
      detail: "Developed reporting interfaces using TypeScript." });
    expect(source.experience[0].title).toBe("Yazılım Geliştirici");
  });

  it("rejects invented numeric results and missing or duplicated source entries", () => {
    expect(() => assembleWrittenProfile(source, { ...output, summary: "Improved conversion by 45%." })).toThrow();
    expect(() => assembleWrittenProfile(source, { ...output, skills: [] })).toThrow();
    expect(() => assembleWrittenProfile(source, { ...output, sections: { ...output.sections,
      experience: [{ ...output.sections.experience[0], detail: "Led 20 engineers." }] } })).toThrow();
    expect(() => assembleWrittenProfile(source, { ...output, sections: { ...output.sections,
      experience: [output.sections.experience[0], output.sections.experience[0]] } })).toThrow();
  });
});
