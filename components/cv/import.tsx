"use client";

import { ArrowRight, FileText, Upload, Check } from "lucide-react";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { ProfileForm } from "@/components/cv/profile-form";
import { localeNames, locales } from "@/i18n/config";
import type { Profile } from "@/lib/cv/model";
import type { Locale } from "@/i18n/config";

export function CvImport({ locale, apply, hasProfile, open }: {
  locale: Locale; apply: (profile: Profile, language?: Locale) => void; hasProfile: boolean; open: boolean;
}) {
  const t = useTranslations("landing");
  const cv = useTranslations("cv");
  const tools = useTranslations("workspaceTools");
  const [source, setSource] = useState<"pdf" | "text">("pdf");
  const [isDragging, setIsDragging] = useState(false);
  const [fileName, setFileName] = useState("");
  const [reviewSection, setReviewSection] = useState<"basics" | "background">("basics");
  const [text, setText] = useState("");
  const [preview, setPreview] = useState<Profile | null>(null);
  const [accepted, setAccepted] = useState(false);
  const [applied, setApplied] = useState(false);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<"pdfUnreadable" | "unavailable" | "limited" | "budget" | null>(null);
  const [language, setLanguage] = useState(locale);
  const [original, setOriginal] = useState<Profile | null>(null);
  const [improved, setImproved] = useState(false);
  const [writtenLanguage, setWrittenLanguage] = useState<Locale | null>(null);
  const [formVersion, setFormVersion] = useState(0);

  async function structure(value: string) {
    const response = await fetch("/api/cv/import", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: value, locale }) });
    const data = await response.json();
    if (!response.ok) { setError(data.error === "budget" ? "budget" : response.status === 429 ? "limited" : "unavailable"); return; }
    setPreview(data.profile); setOriginal(data.profile); setImproved(false); setWrittenLanguage(null); setAccepted(false); setApplied(false);
    setFormVersion((value) => value + 1);
  }

  async function importPdf(file: File) {
    setError(null); setWorking(true); setFileName(file.name);
    try {
      if (file.size > 5 * 1024 * 1024) throw new Error();
      const result = await fetch("/api/cv/import?locale=" + encodeURIComponent(locale), {
        method: "POST", headers: { "Content-Type": "application/pdf" }, body: file,
      });
      if (result.status === 429) { setError("limited"); return; }
      if (!result.ok) throw new Error();
      const data = await result.json();
      setText(data.text); setPreview(null);
      await structure(data.text);
    } catch { setError("pdfUnreadable"); }
    finally { setWorking(false); }
  }

  async function improve(profile: Profile) {
    setError(null); setWorking(true);
    try {
      const result = await fetch("/api/cv/import", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ profile, language }),
      });
      if (result.status === 429) { setError("limited"); return; }
      if (!result.ok) {
        const body = await result.json().catch(() => null);
        setError(body?.error === "budget" ? "budget" : "unavailable"); return;
      }
      setPreview((await result.json()).profile);
      setFormVersion((value) => value + 1);
      setImproved(true);
      setWrittenLanguage(language);
    } catch { setError("unavailable"); }
    finally { setWorking(false); }
  }
  return <details className="cv-repeat editor-import import-workbench" open={open || undefined}>
    <summary><span className="workflow-icon"><Upload size={20} aria-hidden="true" /></span><span>{t("importTitle")}</span></summary>
    <div className="import-workbench-body" aria-busy={working}>
      <p className="cv-muted">{t("importHint")}</p>
        <aside className="import-process">
          <ol>
            <li data-complete={Boolean(original)}><span>{original ? <Check size={14} aria-hidden="true" /> : "1"}</span><strong>{tools("uploadPdf")}</strong></li>
            <li data-complete={improved}><span>{improved ? <Check size={14} aria-hidden="true" /> : "2"}</span><strong>{tools("improveAi")}</strong></li>
            <li data-complete={applied}><span>{applied ? <Check size={14} aria-hidden="true" /> : "3"}</span><strong>{t("reviewImport")}</strong></li>
          </ol>
          <p className="cv-muted">{tools("translationHint")}</p>
        </aside>
      <div className="import-source-layout">
        <div className="import-source-panel">
          <div className="workflow-control-tabs" role="group" aria-label={t("importTitle")}>
            <button type="button" aria-pressed={source === "pdf"} onClick={() => setSource("pdf")}><Upload size={16} aria-hidden="true" />{tools("uploadPdf")}</button>
            <button type="button" aria-pressed={source === "text"} onClick={() => setSource("text")}><FileText size={16} aria-hidden="true" />{t("pasteCv")}</button>
          </div>
          {source === "pdf" ? <div className="import-upload-zone" data-dragging={isDragging}
            onDragOver={(event) => { event.preventDefault(); if (!working) setIsDragging(true); }}
            onDragLeave={() => setIsDragging(false)} onDrop={(event) => { event.preventDefault(); setIsDragging(false); if (!working && event.dataTransfer.files[0]) void importPdf(event.dataTransfer.files[0]); }}>
            <span className="import-upload-icon"><Upload size={30} strokeWidth={1.5} aria-hidden="true" /></span>
            <strong>{tools("uploadPdf")}</strong>
            <p className="cv-muted">PDF · 5 MB</p>
            <label className="button button-outline import-upload-action" data-disabled={working} htmlFor="import-pdf"><Upload size={16} aria-hidden="true" />{tools("uploadPdf")}<input id="import-pdf" className="sr-only" type="file" accept="application/pdf,.pdf" disabled={working}
              onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ""; if (file) void importPdf(file); }} /></label>
            {fileName && <p className="import-file-name"><FileText size={16} aria-hidden="true" />{fileName}</p>}
          </div> : <div className="import-paste-panel">
            <label htmlFor="import-cv">{t("pasteCv")}</label>
            <textarea className="input" id="import-cv" rows={8} maxLength={16000} value={text} disabled={working}
              onChange={(event) => { setText(event.target.value); setPreview(null); setOriginal(null); setAccepted(false); setApplied(false); }} />
            <Button type="button" variant="outline" disabled={working || text.trim().length < 30} onClick={async () => {
              setWorking(true); setError(null);
              try { await structure(text); } catch { setError("unavailable"); } finally { setWorking(false); }
            }}>{t("reviewImport")}</Button>
          </div>}
        </div>

        <aside className="import-context-panel"><span className="workflow-icon"><FileText size={24} aria-hidden="true" /></span><h3>{t("reviewDetails")}</h3><p>{tools("translationHint")}</p><div className="import-context-language"><span>{cv("language")}</span><strong>{localeNames[language]}</strong></div></aside>
      </div>
      {error && <p role="alert" className="form-error">{error === "pdfUnreadable" ? tools(error) : error === "budget" ? tools("aiBudget") : cv(error)}</p>}
      {working && <p role="status" className="workflow-progress"><span aria-hidden="true" />{cv("saving")}</p>}
      {preview && <section className="import-review">
        <div className="workflow-document-toolbar"><div><p className="workflow-metadata">{t("reviewDetails")}</p><h2>{preview.name || preview.title}</h2></div>{improved && <span className="cv-tag cv-ats-tag">{tools("improveAi")} · {writtenLanguage?.toUpperCase()}</span>}</div>
        <div className="import-review-grid">
          <div className="import-review-form">
            <div className="workflow-control-tabs" role="group" aria-label={t("reviewDetails")}>
              <button type="button" aria-pressed={reviewSection === "basics"} onClick={() => setReviewSection("basics")}>{tools("basics")}</button>
              <button type="button" aria-pressed={reviewSection === "background"} onClick={() => setReviewSection("background")}>{tools("background")}</button>
            </div>
            <fieldset disabled={working} className="cv-fields">
              <legend className="sr-only">{t("reviewDetails")}</legend>
              <ProfileForm key={formVersion + reviewSection} profile={preview} update={setPreview} panel={reviewSection} />
            </fieldset>
          </div>
          <aside className="import-review-actions release-stack">
            <label htmlFor="import-language">{cv("language")}</label>
            <select id="import-language" className="input" value={language} disabled={working} onChange={(event) => setLanguage(event.target.value as Locale)}>
              {locales.map((locale) => <option key={locale} value={locale}>{localeNames[locale]}</option>)}
            </select>
            <Button type="button" variant="outline" disabled={working} onClick={() => void improve(preview)}>{tools("improveAi")}</Button>
            {original && improved && <details className="cv-repeat"><summary>{tools("previous")}</summary>
              <p>{original.title}</p><p>{original.summary}</p>
              {original.experience.map((entry, index) => <p key={index}>{entry.title} {entry.organization}<br />{entry.detail}</p>)}
            </details>}
            {hasProfile && <label className="cv-check"><input type="checkbox" checked={accepted} disabled={working} onChange={(event) => setAccepted(event.target.checked)} />{t("replaceProfile")}</label>}
            <Button type="button" disabled={working || (hasProfile && !accepted)} onClick={() => {
              apply(preview, writtenLanguage ?? undefined);
              setText(""); setPreview(null); setAccepted(false); setApplied(true);
            }}>{t("applyImport")}<ArrowRight size={16} aria-hidden="true" /></Button>
          </aside>
        </div>
      </section>}
      {applied && <p className="form-success" role="status">{t("reviewDetails")}</p>}
    </div>
  </details>;
}
