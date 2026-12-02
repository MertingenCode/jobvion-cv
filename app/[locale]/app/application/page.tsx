import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { routeLocale } from "@/lib/admin/ui";
import { cvSession, readCvWorkspace } from "@/lib/cv/data";
import { readEnv } from "@/lib/env";
import { serviceSupabase } from "@/lib/supabase/admin";
import { ApplicationEditor } from "@/components/application/editor";

export const metadata={robots:{index:false,follow:false}};
export default async function Application({params,searchParams}:{params:Promise<{locale:string}>;searchParams:Promise<{mode?:string}>}) {
  const locale=await routeLocale(params);
  const session = await cvSession();
  if(!session)redirect(`/${locale}/login`);
  const mode = (await searchParams).mode;
  const focus = mode === "letter" ? "letter" : "application";
  const newCv = mode === "new";
  const t = await getTranslations({locale,namespace:newCv ? "workspaceTools" : focus === "letter" ? "authFlow" : "release"});
  const recent = readEnv().SUPABASE_SERVICE_ROLE_KEY
    ? (await serviceSupabase().from("job_matches").select("id,report").eq("user_id", session.id)
      .order("created_at", { ascending: false }).limit(25)).data ?? [] : [];
  const workspace = focus === "application" ? await readCvWorkspace(session) : null;
  return <section className="container cv-workspace">
    <h1>{t(newCv ? "start" : focus === "letter" ? "aiLetter" : "application")}</h1>
    <ApplicationEditor key={mode ?? focus} focus={focus} newCv={newCv} locale={locale} owner={session.id} savedCvs={workspace?.cards ?? []}
      premium={workspace?.premium ?? false} initialPhoto={workspace?.photoVersion ?? null}
      recent={recent.map(({id,report}) => ({id, title: typeof report?.position === "string" ? report.position : ""}))}/>
  </section>;
}
