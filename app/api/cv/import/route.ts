import { z } from "zod";
import { allowAuthAttempt } from "@/lib/auth/rate-limit";
import { cvSession } from "@/lib/cv/data";
import { cvError, cvJson, cvSameOrigin, readBytes, readCvJson } from "@/lib/cv/http";
import { cvLocale, profileSchema } from "@/lib/cv/model";
import { extractCvPdf } from "@/lib/cv/pdf-text";
import { importCvText } from "@/lib/cv/check";
import { polishCv } from "@/lib/application/polish";
import { extractProfile } from "@/lib/cv/ai-import";
import { BudgetLimit } from "@/lib/application/llm";

export const runtime = "nodejs";
const pdfLimit = 5 * 1024 * 1024;

export async function POST(request: Request) {
  if (!cvSameOrigin(request)) return cvError("unauthorized", 403);
  const session = await cvSession();
  if (!session) return cvError("unauthorized", 401);
  if (!await allowAuthAttempt("cv-import", session.id)) return cvError("limited", 429);
  const type = request.headers.get("content-type")?.split(";")[0];
  try {
    if (type === "application/pdf") {
      const locale = cvLocale.safeParse(new URL(request.url).searchParams.get("locale"));
      if (!locale.success) return cvError("invalid", 400);
      const bytes = await readBytes(request, pdfLimit);
      const text = await extractCvPdf(bytes);
      return text ? cvJson({ text, profile: importCvText(text, locale.data), extracted: false }) : cvError("pdfUnreadable", 422);
    }
    if (type === "application/json") {
      const parsed = z.union([
        z.strictObject({ profile: profileSchema, language: cvLocale.optional() }),
        z.strictObject({ text: z.string().trim().min(30).max(16000), locale: cvLocale }),
      ]).safeParse(await readCvJson(request));
      if (!parsed.success) return cvError("invalid", 400);
      if ("text" in parsed.data) {
        return cvJson({ profile: await extractProfile(session.id, parsed.data.text, parsed.data.locale), extracted: true });
      }
      return cvJson({ profile: await polishCv(session.id, parsed.data.profile, parsed.data.language) });
    }
    return cvError("invalid", 400);
  } catch (error) {
    if (process.env.NODE_ENV === "development" && error instanceof Error) console.warn("[jobvion] CV import failed", error.name);
    return cvError(error instanceof BudgetLimit ? "budget" : type === "application/pdf" ? "pdfUnreadable" : "unavailable", 422);
  }
}
