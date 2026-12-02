import "server-only";
import { displayDraft, reportMatches, reportSchema } from "@/lib/application/model";
import { profileSchema } from "@/lib/cv/model";
import type { CvSession } from "@/lib/cv/data";
import { serviceSupabase } from "@/lib/supabase/admin";

export async function readApplication(session: CvSession, id: string) {
  const db = serviceSupabase();
  const saved = await db.from("job_matches").select("report,profile")
    .eq("user_id", session.id).eq("id", id).maybeSingle();
  if (saved.error) return { error: "unavailable" } as const;
  if (!saved.data) return { error: "notFound" } as const;
  const profile = profileSchema.parse(saved.data.profile);
  const report = reportSchema.parse(saved.data.report);
  const pack = await db.from("application_packs").select("output").eq("job_id", id).maybeSingle();
  if (pack.error) return { error: "unavailable" } as const;
  return { data: { id, report, matches: reportMatches(report, profile), draft: displayDraft(pack.data?.output ?? null, report, profile) } };
}

export async function readRecentApplicationCvs(session: CvSession) {
  const result = await serviceSupabase().from("job_matches")
    .select("id,role:report->>position,application_packs!inner(focus:output->>focus)")
    .eq("user_id", session.id).not("application_packs.output", "is", null)
    .order("created_at", { ascending: false }).limit(50);
  return (result.data ?? []).flatMap(({ id, role, application_packs }) => {
    const pack = Array.isArray(application_packs) ? application_packs[0] : application_packs;
    return pack && pack.focus !== "letter" && typeof id === "string" && typeof role === "string" ? [{ id, role }] : [];
  });
}
