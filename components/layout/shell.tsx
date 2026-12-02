import Link from "next/link";
import Image from "next/image";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import type { Locale } from "@/i18n/config";
import { MobileNavigation } from "@/components/layout/mobile-navigation";
import { ProfileMenu } from "@/components/layout/profile-menu";
import { Preferences } from "@/components/layout/preferences";
import { buttonVariants } from "@/components/ui/button";
import { NavigationMenu } from "@/components/layout/navigation-menu";

function Brand({ locale }: { locale: Locale }) {
  return <Link href={`/${locale}`} className="brand" aria-label="Jobvion">
    <Image src="/jobvion-mark.svg" alt="" width={34} height={34} priority />
    <span>Jobvion</span>
  </Link>;
}

export function Shell({ locale, signedIn, children }: { locale: Locale; signedIn: boolean; children: ReactNode }) {
  const t = useTranslations();
  const blog = useTranslations("blog");
  const release = useTranslations("release");
  const landing = useTranslations("landing");
  const tools = useTranslations("workspaceTools");
  const home = "/" + locale;
  const menuLabel = landing("menu");
  const start = (destination: "new" | "import" | "tailor" | "letter") => signedIn
    ? home + (destination === "import" ? "/app/cv?mode=import" : "/app/application" + (destination === "new" ? "?mode=new" : destination === "letter" ? "?mode=letter" : ""))
    : home + "/signup?next=" + (destination === "new" ? "cv" : destination);
  const productLinks = (["new", "import", "tailor", "letter"] as const).map((item) => ({
    href: start(item), label: landing(item + "Title"), description: landing(item + "Body"), icon: item,
  }));
  const links = [
    { href: home + "#tools", label: landing("tools") },
    { href: home + "#cv-check", label: landing("score") },
    { href: home + "/templates", label: release("templates") },
    { href: home + "#pricing", label: release("pricing") },
    { href: home + "/guides", label: release("guides") },
    { href: home + "/blog", label: blog("title") },
  ];
  return <>
    <a href="#content" className="skip-link">{t("skip")}</a>
    <header className="site-header">
      <div className="container header-row">
        <Brand locale={locale} />
        <nav className="site-nav" aria-label={menuLabel}>
          <NavigationMenu label={landing("tools")} items={productLinks} footer={links[0]} />
          {[links[1], links[2], links[3]].map(({ href, label }) => <Link key={href} href={href}>{label}</Link>)}
          <NavigationMenu label={tools("navResources")} items={[
            { ...links[4], icon: "guide" }, { ...links[5], icon: "blog" },
          ]} />
        </nav>
        <div className="header-controls">
          <Preferences locale={locale} labels={{
            language: t("language"), dark: t("dark"), light: t("light"), switchLanguage: t("switchLanguage"),
          }} />
          {signedIn ? <ProfileMenu locale={locale} /> : <Link className={buttonVariants({ variant: "outline" })} href={home + "/login"}>{t("login")}</Link>}
          <MobileNavigation label={menuLabel} links={[...links, ...productLinks]} />
        </div>
      </div>
    </header>
    <main id="content" tabIndex={-1}>{children}</main>
    <footer className="site-footer">
      <div className="container footer-grid">
        <div className="footer-brand"><Brand locale={locale} /><p>{t("copyright")}</p></div>
        <nav aria-label={landing("tools")}><h2>{landing("tools")}</h2>
          {productLinks.map(({href,label}) => <Link key={href} href={href}>{label}</Link>)}
          <Link href={home + "/templates"}>{release("templates")}</Link>
        </nav>
        <nav aria-label={tools("navResources")}><h2>{tools("navResources")}</h2>
          <Link href={home + "#pricing"}>{release("pricing")}</Link><Link href={home + "/guides"}>{release("guides")}</Link>
          <Link href={home + "/blog"}>{blog("title")}</Link><Link href={home + "#cv-check"}>{landing("score")}</Link>
        </nav>
        <nav aria-label={release("legal")}><h2>{release("legal")}</h2>
          <Link href={home + "/legal/privacy"}>{release("legal")}</Link>
          <Link href={home + "/legal/refunds"}>{release("refundPolicy")}</Link>
          <Link href={home + "/legal/terms"}>{release("terms")}</Link>
        </nav>
      </div>
    </footer>
  </>;
}
