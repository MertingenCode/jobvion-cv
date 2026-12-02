"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FileText, Search, Trash2, ArrowUpRight, Check } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { cvPost } from "@/lib/cv/client";
import type { Locale } from "@/i18n/config";

type Saved = { id: string; title: string; template: string; cv_language: string; created_at: string };
type Tailored = { id: string; role: string };

export function DocumentLibrary({ locale, saved, tailored }: { locale: Locale; saved: Saved[]; tailored: Tailored[] }) {
  const cv = useTranslations("cv");
  const t = useTranslations("workspaceTools");
  const router = useRouter();
  const [filter, setFilter] = useState<"all" | "saved" | "tailored">("all");
  const [query, setQuery] = useState("");
  const [confirm, setConfirm] = useState<string | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const [removed, setRemoved] = useState<string[]>([]);
  const [error, setError] = useState<"unavailable" | "running" | null>(null);
  const documents = [
    ...tailored.map(({ id, role }) => ({ id, title: role, kind: "tailored" as const, href: `/${locale}/app/application/${id}/cv`, detail: t("tailoredCv") })),
    ...saved.map(({ id, title, template, cv_language }) => ({
      id, title: title || cv("myDocuments"), kind: "saved" as const, href: `/${locale}/app/cv/${id}`,
      detail: template + " / " + cv_language.toUpperCase(),
    })),
  ].filter(({ id, kind, title }) => !removed.includes(kind + id) &&
    (filter === "all" || kind === filter) && title.toLocaleLowerCase(locale).includes(query.toLocaleLowerCase(locale)));
  async function remove(id: string, kind: "saved" | "tailored") {
    const key = kind + id;
    setPending(key); setError(null);
    try {
      const response = await cvPost(kind === "saved" ? "/api/cv" : "/api/application", { operation: "delete", id });
      const payload = await response.json();
      if (!response.ok) {
        setError(payload.error === "running" ? "running" : "unavailable"); return;
      }
      setRemoved((previous) => [...previous, key]); setConfirm(null);
      router.refresh();
    } catch { setError("unavailable"); }
    finally { setPending(null); }
  }
  return <section className="document-library" aria-label={t("documents")}>
    <div className="library-toolbar">
      <div className="library-filters" role="group" aria-label={cv("filter")}>
        {(["all", "saved", "tailored"] as const).map((value) => <button type="button" key={value} aria-pressed={filter === value}
          onClick={() => setFilter(value)}>{value === "all" ? cv("all") : value === "saved" ? cv("myDocuments") : t("tailoredCvList")}</button>)}
      </div>
      <label className="library-search"><Search size={17} aria-hidden="true" />
        <input type="search" value={query} maxLength={140} placeholder={t("searchDocuments")} aria-label={t("searchDocuments")} onChange={(event) => setQuery(event.target.value)} />
      </label>
    </div>
    {error && <p className="form-error" role="alert">{error === "running" ? t("documentBusy") : cv(error)}</p>}
    <div className="library-rows">
      {documents.length ? documents.map(({ id, title, kind, href, detail }) => {
        const key = kind + id;
        return <article className="library-document" key={key}>
          <div className="library-document-main">
            <span className="library-file-icon"><FileText size={22} aria-hidden="true" /></span>
            <div><Link className="library-document-title" href={href}>{title}</Link><p>{detail}</p></div>
            <div className="library-document-actions">
              <Link className="library-icon-action" href={href} aria-label={t("openDocument") + " " + title}><ArrowUpRight size={19} aria-hidden="true" /></Link>
              <button className="library-icon-action" type="button" disabled={Boolean(pending)} aria-label={cv("delete") + " " + title}
                aria-expanded={confirm === key} onClick={() => { setConfirm(confirm === key ? null : key); setError(null); }}>
                <Trash2 size={17} aria-hidden="true" />
              </button>
            </div>
          </div>
          {confirm === key && <div className="library-confirm" role="group" aria-label={cv("deleteConfirm")}>
            <p>{cv("deleteConfirm")}</p>
            <Button type="button" variant="outline" disabled={Boolean(pending)} onClick={() => void remove(id, kind)}>
              <Check size={16} aria-hidden="true" />{cv("delete")}
            </Button>
            <Button type="button" variant="quiet" disabled={Boolean(pending)} onClick={() => setConfirm(null)}>{t("cancel")}</Button>
          </div>}
        </article>;
      }) : <div className="library-empty"><FileText size={28} aria-hidden="true" /><p>{cv("none")}</p>
        <Link className="blog-link" href={`/${locale}/app/application?mode=new`}>{t("start")}</Link></div>}
    </div>
  </section>;
}
