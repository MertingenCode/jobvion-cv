import { describe, expect, it } from "vitest";
import { cvExtractionSchema, normalizedCvText } from "@/lib/cv/import-validation";
import { emptyEntry, initialProfile } from "@/lib/cv/model";

const document = "YAZILIM GELİŞTİRİCİ\nÖrnek–Teknoloji\n2022-09 — 2024-03\nTypeScript, C++, SQL\nRapor ekranları geliştirdim.\nİngilizce B2";
const extracted = { ...initialProfile, title: "Yazılım Geliştirici", skills: ["TypeScript", "C++", "SQL"],
  experience: [{ ...emptyEntry, title: "Yazılım Geliştirici", organization: "Örnek Teknoloji", start: "2022-09", end: "2024-03", detail: "Rapor ekranları geliştirdim." }],
  languages: [{ language: "İngilizce", level: "B2" }],
};

describe("grounded CV import", () => {
  it("accepts PDF punctuation, line breaks, Turkish case and language entry shape variations", () => {
    expect(normalizedCvText("YAZILIM GELİŞTİRİCİ")).toBe(normalizedCvText("Yazılım Geliştirici"));
    const profile = cvExtractionSchema(document).parse(extracted);
    expect(profile.experience[0].organization).toBe("Örnek Teknoloji");
    expect(profile.languages[0]).toEqual({ ...emptyEntry, title: "İngilizce", detail: "B2" });
  });
  it("rejects invented employers, qualifications and calculated numeric claims with repair paths", () => {
    const result = cvExtractionSchema(document).safeParse({ ...extracted,
      experience: [{ ...extracted.experience[0], organization: "Invented company" }] });
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.issues[0].path).toEqual(["experience", 0, "organization"]);
    expect(cvExtractionSchema(document).safeParse({ ...extracted, skills: ["Kotlin"] }).success).toBe(false);
    expect(cvExtractionSchema(document).safeParse({ ...extracted, summary: "5 years of experience" }).success).toBe(false);
    expect(cvExtractionSchema(document).safeParse({ ...extracted, experience: [{ ...extracted.experience[0], start: "2010-01" }] }).success).toBe(false);
  });
});
