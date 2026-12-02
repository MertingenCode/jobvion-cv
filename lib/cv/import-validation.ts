import { z } from "zod";
import { emptyEntry, initialProfile, profileSchema, sections } from "@/lib/cv/model";

export const normalizedCvText = (text: string) => text.normalize("NFKC").replace(/[ıİ]/g, "i")
  .toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/[^\p{L}\p{N}+#]+/gu, " ").trim().replace(/\s+/g, " ");
const extractedEntry = profileSchema.shape.experience.element.partial().transform((entry) => ({ ...emptyEntry, ...entry }));
const languageEntry = z.union([extractedEntry, z.strictObject({
  language: z.string().max(140), level: z.string().max(1600).optional(),
}).transform(({ language, level }) => ({ ...emptyEntry, title: language, detail: level ?? "" }))]);
const extractionSchema = profileSchema.partial().extend({
  schema_version: z.literal(1).default(1),
  experience: z.array(extractedEntry).max(12).default([]),
  education: z.array(extractedEntry).max(10).default([]),
  projects: z.array(extractedEntry).max(10).default([]),
  certificates: z.array(extractedEntry).max(10).default([]),
  languages: z.array(languageEntry).max(10).default([]),
}).transform((profile) => profileSchema.parse({ ...initialProfile, ...profile }));

export function cvExtractionSchema(document: string) {
  const source = normalizedCvText(document);
  return extractionSchema.transform((candidate, context) => {
    const fields = [
      { path: ["title"], value: candidate.title },
      ...candidate.skills.map((value, index) => ({ path: ["skills", index], value })),
      ...sections.flatMap((section) => candidate[section].flatMap((entry, index) =>
        (["title", "organization", "location"] as const).map((key) => ({ path: [section, index, key], value: entry[key] })))),
    ];
    for (const { path, value } of fields) {
      if (value && !source.includes(normalizedCvText(value))) context.addIssue({
        code: "custom", path, message: "Copy this exact phrase from the original document. Do not expand an abbreviation, combine separate fields or translate it.",
      });
    }
    const numbers = new Set(document.match(/\d+/g) ?? []);
    for (const section of sections) {
      candidate[section].forEach((entry, index) => {
        for (const date of [entry.start, entry.end].filter(Boolean)) {
          if (!document.includes(date.slice(0, 4))) context.addIssue({
            code: "custom", path: [section, index, "start"], message: "Use only a year stated in the source document.",
          });
        }
        const narrative = [entry.title, entry.organization, entry.location, entry.detail].join(" ");
        if ((narrative.match(/\d+/g) ?? []).some((number) => !numbers.has(number))) context.addIssue({
          code: "custom", path: [section, index, "detail"], message: "Copy numeric quantities from the original entry without calculating new values.",
        });
      });
    }
    if (([candidate.title, candidate.summary, ...candidate.skills].join(" ").match(/\d+/g) ?? []).some((number) => !numbers.has(number))) {
      context.addIssue({ code: "custom", path: ["summary"], message: "Do not calculate a duration or introduce a new numeric qualification." });
    }
    return candidate;
  });
}
