import Link from "next/link";
import { ArrowRight, BriefcaseBusiness, FilePlus2, FileScan, Mail, CreditCard, ShieldCheck } from "lucide-react";
import { adminSession } from "@/lib/admin/access";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { requireUser } from "@/lib/auth/session";
import { isLocale } from "@/i18n/config";
import { cvSession, readCvWorkspace } from "@/lib/cv/data";
import { readRecentApplicationCvs } from "@/lib/application/data";
import { readEnv } from "@/lib/env";
import { DocumentLibrary } from "@/components/application/document-library";
import { CvPaper, CvPaperStyles } from "@/components/cv/paper";
import { getTemplate } from "@/lib/cv/templates";
import { buttonVariants } from "@/components/ui/button";
import SpotlightCard from "@/components/react-bits/spotlight-card";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = await getTranslations({ locale, namespace: "workspaceTools" });
  return { title: t("home") + " | Jobvion", robots: { index: false, follow: false } };
}

export default async function Workspace({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  await requireUser(locale);
  const t = await getTranslations({ locale, namespace: "workspaceTools" });
  const admin = await adminSession();
  const adminMessages = await getTranslations({ locale, namespace: "admin" });
  const sections = await getTranslations({ locale, namespace: "release" });
  const authFlow = await getTranslations({ locale, namespace: "authFlow" });
  const cv = await getTranslations({ locale, namespace: "cv" });
  const session = await cvSession();
  const [workspace, tailored] = await Promise.all([
    session ? readCvWorkspace(session) : null,
    session && readEnv().SUPABASE_SERVICE_ROLE_KEY ? readRecentApplicationCvs(session) : [],
  ]);
  const documents = workspace?.cards ?? [];
  const marketing = await getTranslations({ locale, namespace: "landing" });
  const tools = [
    { title: t("start"), description: t("startHint"), path: "/application?mode=new", Icon: FilePlus2 },
    { title: sections("application"), description: t("tailorHint"), path: "/application", Icon: BriefcaseBusiness },
    { title: t("improve"), description: t("improveHint"), path: "/cv?mode=import", Icon: FileScan },
    { title: authFlow("aiLetter"), description: marketing("letterBody"), path: "/application?mode=letter", Icon: Mail },
  ];
  const currentProfile = workspace?.profile.name ? workspace.profile : null;
  const template = getTemplate("essential")!;
  return <section className="container document-dashboard corporate-dashboard">
    <header className="dashboard-header">
      <div><h1>{t("home")}</h1><p>{t("homeIntro")}</p></div>
      <Link className={buttonVariants()} href={"/" + locale + "/app/application?mode=new"}><FilePlus2 size={17} aria-hidden="true" />{marketing("newTitle")}</Link>
    </header>
    <section className="dashboard-tool-section" aria-label={t("dashboardTools")}>
      <ul className="dashboard-tool-cards">{tools.map(({path,title,description,Icon}, index) => <li key={path}>
        <SpotlightCard className="dashboard-tool-spotlight"><Link href={"/" + locale + "/app" + path} className={index === 0 ? "dashboard-tool-card dashboard-tool-card-primary" : "dashboard-tool-card"}>
          <span className="dashboard-tool-icon"><Icon size={23} strokeWidth={1.7} aria-hidden="true" /></span>
          <strong>{title}</strong><p>{description}</p><ArrowRight size={18} className="dashboard-tool-arrow" aria-hidden="true" />
        </Link></SpotlightCard>
      </li>)}</ul>
    </section>
    <div className="dashboard-content-grid">
      <section className="dashboard-library-region">
        <div className="dashboard-library-heading"><h2>{t("documents")}</h2><span>{new Intl.NumberFormat(locale).format(documents.length + tailored.length)}</span></div>
        <DocumentLibrary locale={locale} saved={documents} tailored={tailored} />
      </section>
      <aside className="dashboard-side-column">
        {currentProfile ? <section className="dashboard-profile corporate-profile-panel">
          <div className="dashboard-section-heading"><h2>{cv("draft")}</h2><Link href={"/" + locale + "/app/cv"}>{cv("editor")}<ArrowRight size={14} aria-hidden="true" /></Link></div>
          <div className="dashboard-profile-identity"><strong>{currentProfile.name}</strong>{currentProfile.title && <p>{currentProfile.title}</p>}</div>
          <div className="dashboard-profile-document"><CvPaperStyles /><CvPaper profile={currentProfile} choice={{template:template.id,language:locale,paper:"A4",photo:false}} template={template} /></div>
          <Link href={"/" + locale + "/app/cv"} className={buttonVariants({variant:"outline"})}>{cv("editor")}<ArrowRight size={16} aria-hidden="true" /></Link>
        </section> : <section className="dashboard-get-started corporate-profile-panel">
          <h2>{t("dashboardStart")}</h2><p>{t("dashboardStartHint")}</p>
          <ol>{[t("pasteLink"),t("basics"),t("chooseDesign")].map((step,index)=><li key={step}><span>{index+1}</span>{step}</li>)}</ol>
          <Link className={buttonVariants()} href={"/" + locale + "/app/application?mode=new"}>{marketing("newTitle")}<ArrowRight size={16} aria-hidden="true" /></Link>
        </section>}
        <nav className="dashboard-account-panel" aria-label={sections("account")}>
          <Link href={"/" + locale + "/app/billing"}><CreditCard size={18} aria-hidden="true" /><span>{sections("credits")}</span><ArrowRight size={15} aria-hidden="true" /></Link>
          {admin && <Link href={"/" + locale + "/admin"}><ShieldCheck size={18} aria-hidden="true" /><span>{adminMessages("title")}</span><ArrowRight size={15} aria-hidden="true" /></Link>}
        </nav>
      </aside>
    </div>
  </section>;
}
