"use client";

import Link from "next/link";
import { CircleUserRound, ChevronDown, Files, Coins, Settings, LogOut, LayoutGrid } from "lucide-react";
import { useRef } from "react";
import { useFormStatus } from "react-dom";
import { useTranslations } from "next-intl";
import { signOut } from "@/lib/auth/actions";
import type { Locale } from "@/i18n/config";

function LogoutButton({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return <button type="submit" disabled={pending}><LogOut aria-hidden="true" size={18} />{label}</button>;
}

export function ProfileMenu({ locale }: { locale: Locale }) {
  const label = useTranslations("workspaceTools");
  const base = useTranslations();
  const cv = useTranslations("cv");
  const release = useTranslations("release");
  const menu = useRef<HTMLDetailsElement>(null);
  const trigger = useRef<HTMLElement>(null);
  const links = [
    { path: "", text: label("home"), Icon: LayoutGrid },
    { path: "/cv#saved-cvs", text: cv("myDocuments"), Icon: Files },
    { path: "/billing", text: release("credits"), Icon: Coins },
    { path: "/account", text: release("account"), Icon: Settings },
  ];
  return <details className="profile-menu" ref={menu} onBlur={(event) => {
    if (menu.current && !menu.current.contains(event.relatedTarget as Node | null)) menu.current.open = false;
  }} onKeyDown={(event) => {
    if (event.key === "Escape" && menu.current?.open) {
      menu.current.open = false;
      trigger.current?.focus();
    }
  }}>
    <summary ref={trigger} aria-label={label("navLabel")}>
      <CircleUserRound aria-hidden="true" size={21} /><ChevronDown aria-hidden="true" size={14} />
    </summary>
    <nav aria-label={label("navLabel")} className="profile-menu-panel">
      {links.map(({ path, text, Icon }) => <Link key={path} href={`/${locale}/app${path}`} onClick={() => {
        if (menu.current) menu.current.open = false;
      }}><Icon aria-hidden="true" size={18} />{text}</Link>)}
      <form action={signOut.bind(null, locale)}>
        <LogoutButton label={base("logout")} />
      </form>
    </nav>
  </details>;
}
