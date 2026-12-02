import type { ReactNode } from "react";
import { Suspense } from "react";
import { routeLocale } from "@/lib/admin/ui";
import { requireUser } from "@/lib/auth/session";
import { AppNavigation } from "@/components/layout/app-navigation";
import "./workspace.css";
import "./dashboard.css";

export default async function WorkspaceLayout({ children, params }: { children: ReactNode; params: Promise<{ locale: string }> }) {
  const locale = await routeLocale(params);
  await requireUser(locale);
  return <div className="jobvion-app-shell">
    <aside className="jobvion-app-rail"><Suspense fallback={<div className="app-navigation-skeleton" aria-hidden="true" />}><AppNavigation locale={locale} /></Suspense></aside>
    <div className="application-main jobvion-app-content">{children}</div>
  </div>;
}
