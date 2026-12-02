import "server-only";
import { initialProfile, profileSchema, type Profile } from "@/lib/cv/model";
import { importCvText } from "@/lib/cv/check";
import { jsonCompletion } from "@/lib/application/llm";
import { cvExtractionPrompt } from "@/lib/prompts/application-v4";
import type { Locale } from "@/i18n/config";
import { cvExtractionSchema } from "@/lib/cv/import-validation";

function redactDocument(text: string, identity: Profile) {
  let safe = text;
  const contacts = [identity.name, identity.email, identity.phone, identity.location, identity.website].filter((value) => value.trim().length > 2);
  for (const [index, contact] of contacts.entries()) safe = safe.replaceAll(contact, "[CONTACT_" + index + "]");
  return safe.replace(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi, "[EMAIL]")
    .replace(/https?:\/\/\S+/gi, "[URL]").replace(/\+\d[\d ().-]{7,}\d/g, "[PHONE]");
}

export async function extractProfile(user: string, text: string, locale: Locale) {
  const fallback = importCvText(text, locale);
  const document = redactDocument(text, fallback);
  const grounded = cvExtractionSchema(document);
  const extracted = await jsonCompletion(user, "cv-import", cvExtractionPrompt, { document }, grounded, undefined, [],
    { maxTokens: 8000, timeoutMs: 45000 });
  return profileSchema.parse({
    ...initialProfile, ...extracted, name: fallback.name, email: fallback.email, phone: fallback.phone,
    website: fallback.website, location: fallback.location,
  });
}
