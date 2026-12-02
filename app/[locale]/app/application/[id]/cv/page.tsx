import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { ApplicationDocument } from "@/components/application/document";
import { DeleteApplication } from "@/components/application/document-delete";
import { routeLocale } from "@/lib/admin/ui";
import { readApplication } from "@/lib/application/data";
import { cvSession } from "@/lib/cv/data";
import { cvLocale, profileSchema, type CvChoice } from "@/lib/cv/model";
import { getTemplate } from "@/lib/cv/templates";
import { readEnv } from "@/lib/env";

export const metadata = { robots: { index: false, follow: false } };
const draftSchema = z.object({ profile: profileSchema, language: cvLocale, focus: z.enum(["application", "letter"]).optional() });

export default async function TailoredCvPage({ params, searchParams }: {
  params: Promise<{ locale: string; id: string }>; searchParams: Promise<{ template?: string; photo?: string }>;
}) {
  const { id, ...route } = await params;
  const locale = await routeLocale(Promise.resolve(route));
  const session = await cvSession();
  if (!session) redirect(`/${locale}/login`);
  if (!z.uuid().safeParse(id).success || !readEnv().SUPABASE_SERVICE_ROLE_KEY) notFound();
  const application = await readApplication(session, id);
  const draft = draftSchema.safeParse(application.data?.draft);
  if (!draft.success || draft.data.focus === "letter") notFound();
  const requested = await searchParams;
  const template = typeof requested.template === "string" ? getTemplate(requested.template) : undefined;
  const usePhoto = requested.photo === "1" && template?.supports_photo === true;
  const permitted = template && (await session.db.rpc("can_use_cv_template", { p_template: template.id, p_photo: usePhoto })).data === true;
  const portrait = permitted && usePhoto
    ? await session.db.from("cv_profile_photos").select("updated_at").eq("user_id", session.id).maybeSingle()
    : null;
  const photo = portrait?.data?.updated_at;
  const choice: CvChoice = { template: permitted ? template.id : "essential", language: draft.data.language, paper: "A4", photo: Boolean(photo) };
  const [t, release] = await Promise.all([
    getTranslations({ locale, namespace: "workspaceTools" }), getTranslations({ locale, namespace: "release" }),
  ]);
  return <section className="container cv-workspace">
    <Link className="blog-link" href={`/${locale}/app/application`}>{release("application")}</Link>
    <h1>{t("tailoredCv")}</h1>
    <DeleteApplication id={id} locale={locale} />
    <ApplicationDocument profile={draft.data.profile} choice={choice} photo={photo ? "/api/cv/photo?v=" + encodeURIComponent(photo) : undefined} />
  </section>;
}
