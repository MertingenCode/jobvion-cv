import "server-only";
import type { Profile } from "@/lib/cv/model";
import type { Locale } from "@/i18n/config";
import { writeApplication } from "@/lib/application/writing";

export async function polishCv(user: string, profile: Profile, language: Locale = "en") {
  const result = await writeApplication(user, profile, {
    position: profile.title || "Professional", company: "", required: profile.skills, preferred: [],
  }, language, "application");
  return result.profile;
}
