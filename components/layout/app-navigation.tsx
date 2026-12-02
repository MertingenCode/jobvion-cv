"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { FilePlus2, ScanLine, Files, BriefcaseBusiness, Mail, CreditCard, Settings2, LayoutGrid, ChevronDown, ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";
import type { Locale } from "@/i18n/config";

export function AppNavigation({ locale }: { locale: Locale }) {
  const pathname = usePathname();
  const mode = useSearchParams().get("mode");
  const tools = useTranslations("workspaceTools");
  const release = useTranslations("release");
  const auth = useTranslations("authFlow");
  const cv = useTranslations("cv");
  const prefix = "/" + locale + "/app";
  const links = [
    { path: "", title: tools("home"), Icon: LayoutGrid },
    { path: "/application?mode=new", title: tools("start"), Icon: FilePlus2 },
    { path: "/application", title: release("application"), Icon: BriefcaseBusiness },
    { path: "/cv?mode=import", title: tools("improve"), Icon: ScanLine },
    { path: "/cv", title: cv("editor"), Icon: Files },
    { path: "/application?mode=letter", title: auth("aiLetter"), Icon: Mail },
    { path: "/billing", title: release("credits"), Icon: CreditCard },
    { path: "/account", title: release("account"), Icon: Settings2 },
  ];
  const selectedLink = links.find(({ path }) => {
    const [route, query] = path.split("?");
    const selectedMode = query ? new URLSearchParams(query).get("mode") : null;
    return (pathname === prefix + route || (route && pathname.startsWith(prefix + route + "/"))) && mode === selectedMode;
  }) ?? links[0];
  const selectedPath = selectedLink.path;
  const menu = <nav className="app-menu" aria-label={tools("home")}>
    {links.map(({ path, title, Icon }, index) => <div className="app-menu-item" key={path}>
      {index === 1 && <p className="app-menu-group">{tools("dashboardTools")}</p>}
      {index === 6 && <p className="app-menu-group">{release("account")}</p>}
      <Link href={prefix + path}
      aria-current={path === selectedPath ? "page" : undefined}
      className={index === 6 ? "app-menu-divider" : undefined}>
      <Icon size={19} strokeWidth={1.7} aria-hidden="true" /><span>{title}</span>
      {path === selectedPath && <ChevronRight size={15} aria-hidden="true" />}
    </Link></div>)}
  </nav>;
  return <>
    <div className="app-menu-desktop"><div className="app-rail-title"><Files size={20} aria-hidden="true" /><span>{tools("documents")}</span></div>{menu}</div>
    <details className="app-menu-mobile" key={pathname + "?" + (mode ?? "")} onKeyDown={(event) => {
      if (event.key === "Escape") {
        event.currentTarget.open = false;
        event.currentTarget.querySelector("summary")?.focus();
      }
    }}>
      <summary><selectedLink.Icon size={19} aria-hidden="true" /><span>{selectedLink.title}</span><ChevronDown size={17} aria-hidden="true" /></summary>
      {menu}
    </details>
  </>;
}
