"use client";

import { useRef, useState, type ChangeEvent } from "react";
import Link from "next/link";
import { Download, FileText, Palette, Save, SlidersHorizontal, Sparkles, UserRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { localeNames, locales, type Locale } from "@/i18n/config";
import { getTemplate, templates, type Template } from "@/lib/cv/templates";
import { cvLocale, paperSizes, photoMaxBytes, type Profile } from "@/lib/cv/model";
import { cvPost, downloadCv, responseError, type CvErrorCode } from "@/lib/cv/client";
import { CvPaper, CvPaperStyles } from "@/components/cv/paper";
import { CvImport } from "@/components/cv/import";
import { CvScore } from "@/components/cv/score";
import { scoreProfile } from "@/lib/cv/check";
import { ProfileForm } from "@/components/cv/profile-form";
import { TemplateGallery } from "@/components/cv/gallery";
import { useProfileDraft } from "@/components/cv/draft";
import { useCvChoice } from "@/components/cv/choice";
import type { SavedCard } from "@/lib/cv/data";

type EditorProps = {
  locale: Locale;
  openImport?: boolean;
  detached?: boolean;
  owner: string;
  profile: Profile;
  revision: number;
  premium: boolean;
  photoVersion: string | null;
  cards: SavedCard[];
};

export function CvEditor(props: EditorProps) {
  const t = useTranslations("cv");
  const router = useRouter();
  const landing = useTranslations("landing");
  const tools = useTranslations("workspaceTools");
  const draft = useProfileDraft(props.profile, props.revision, Boolean(props.detached));
  const [choice, setChoice] = useCvChoice(props.locale, props.owner);
  const [editorPanel, setEditorPanel] = useState<"basics" | "background" | "design">("basics");
  const [formVersion, setFormVersion] = useState(0);
  const [photoVersion, setPhotoVersion] = useState(props.photoVersion);
  const [message, setMessage] = useState<CvErrorCode | "photoReady" | "savedTitle" | null>(null);
  const [busy, setBusy] = useState(false);
  const [translated, setTranslated] = useState<{ source: string; language: Locale; profile: Profile } | null>(null);
  const [translationBudget, setTranslationBudget] = useState(false);
  const retrySave = useRef<{ payload: string; id: string } | null>(null);
  const template = getTemplate(choice.template) ?? templates[0];
  const locked = template.tier === "premium" && !props.premium;
  const resolvedChoice = { ...choice, photo: choice.photo && template.supports_photo && Boolean(photoVersion) };
  const outputProfile = translated?.source === JSON.stringify(draft.profile) && translated.language === choice.language
    ? translated.profile : draft.profile;
  const photo = photoVersion ? "/api/cv/photo?v=" + encodeURIComponent(photoVersion) : undefined;
  const ready = Boolean(draft.profile.name.trim()) && !locked;

  function selectTemplate(next: Template) {
    setChoice((current) => ({ ...current, template: next.id, photo: current.photo && next.supports_photo }));
    setMessage(null);
  }

  async function managePhoto(event?: ChangeEvent<HTMLInputElement>) {
    const file = event?.currentTarget.files?.[0];
    if (event) {
      event.currentTarget.value = "";
      if (!file) return;
    }
    if (file && (file.size > photoMaxBytes || !["image/jpeg", "image/png", "image/webp"].includes(file.type))) {
      setMessage("photoInvalid");
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch("/api/cv/photo", file ? {
        method: "POST", body: file, headers: { "Content-Type": file.type },
      } : { method: "DELETE" });
      if (!response.ok) return setMessage(await responseError(response));
      const result = await response.json() as { version: string | null };
      setPhotoVersion(result.version);
      if (result.version) setMessage("photoReady");
      else setChoice((current) => ({ ...current, photo: false }));
    } catch {
      setMessage("unavailable");
    } finally {
      setBusy(false);
    }
  }

  async function submit(save: boolean) {
    if (!ready || busy) return;
    setBusy(true);
    setMessage(null);
    const input = { profile: outputProfile, choice: resolvedChoice };
    try {
      if (!save) return setMessage(await downloadCv(input));
      const serialized = JSON.stringify(input);
      if (retrySave.current?.payload !== serialized) retrySave.current = { payload: serialized, id: crypto.randomUUID() };
      const result = await cvPost("/api/cv", { operation: "save", id: retrySave.current.id, ...input });
      if (!result.ok) return setMessage(await responseError(result));
      retrySave.current = null;
      if (input.profile === draft.profile) draft.recordSnapshot(input.profile);
      setMessage("savedTitle");
      router.refresh();
    } catch {
      setMessage("unavailable");
    } finally {
      setBusy(false);
    }
  }

  async function translateDocument() {
    if (busy || !draft.profile.name.trim()) return;
    setBusy(true); setMessage(null); setTranslationBudget(false);
    const profile = draft.profile;
    const language = choice.language;
    try {
      const response = await cvPost("/api/cv/import", { profile, language });
      const payload = await response.json();
      if (!response.ok) {
        setTranslationBudget(payload.error === "budget");
        if (payload.error !== "budget") setMessage("unavailable");
        return;
      }
      setTranslated({ source: JSON.stringify(profile), language, profile: payload.profile });
    } catch { setMessage("unavailable"); }
    finally { setBusy(false); }
  }

  const date = new Intl.DateTimeFormat(props.locale, { dateStyle: "medium" });
  const pending = draft.status === "saving" || draft.status === "waiting";
  return <div className="resume-workbench" aria-busy={busy}>
    <CvPaperStyles />
    <CvImport locale={props.locale} open={Boolean(props.openImport)} apply={(profile, language) => {
      draft.update(profile); setFormVersion((value) => value + 1); setEditorPanel("basics");
      if (props.openImport || language) setChoice((current) => ({ ...current, language: language ?? current.language,
        ...(props.openImport ? { template: "essential", photo: false } : {}) }));
    }} hasProfile={(!props.detached && props.revision > 0) || Boolean(draft.profile.name || draft.profile.summary || draft.profile.email)} />
    <section className="resume-studio">
      <header className="resume-studio-header">
        <div className="resume-document-identity"><span className="resume-document-symbol"><FileText size={23} aria-hidden="true" /></span><div><h2>{draft.profile.name || t("profile")}</h2><p>{draft.profile.title || t("editor")}</p></div></div>
        <div className="resume-studio-actions">
          <span className="resume-save-status" role="status" data-pending={pending} data-state={draft.status}><span aria-hidden="true" />{t(draft.status)}</span>
          {!props.detached && !pending && draft.status !== "saved" && draft.status !== "conflict" && <Button type="button" variant="quiet" onClick={() => void draft.flush()}>{t("retry")}</Button>}
          <Button type="button" variant="outline" disabled={!ready || busy} onClick={() => void submit(true)}><Save size={16} aria-hidden="true" />{t("newDocument")}</Button>
          <Button type="button" disabled={!ready || busy} onClick={() => void submit(false)}><Download size={16} aria-hidden="true" />{t("download")}</Button>
        </div>
      </header>
      {props.detached && <p className="resume-studio-notice cv-muted">{landing("scratchNote")}</p>}
      {translationBudget && <p className="form-error resume-studio-notice" role="status">{tools("aiBudget")}</p>}
      {message && <p role="status" className={(message === "photoReady" || message === "savedTitle" ? "form-success" : "form-error") + " resume-studio-notice"}>{t(message)}</p>}
      <div className="resume-studio-grid cv-editor-grid">
        <section className="cv-editor-form resume-inspector">
          <div className="resume-inspector-heading"><h3>{tools("editDocument")}</h3><span>{template.name}</span></div>
          <nav className="resume-inspector-tabs" aria-label={tools("editDocument")}>
            <button type="button" aria-pressed={editorPanel === "basics"} onClick={() => setEditorPanel("basics")}><UserRound size={17} aria-hidden="true" />{tools("basics")}</button>
            <button type="button" aria-pressed={editorPanel === "background"} onClick={() => setEditorPanel("background")}><SlidersHorizontal size={17} aria-hidden="true" />{tools("background")}</button>
            <button type="button" aria-pressed={editorPanel === "design"} onClick={() => setEditorPanel("design")}><Palette size={17} aria-hidden="true" />{t("templates")}</button>
          </nav>
          <div className="resume-inspector-body">
            <fieldset disabled={busy} className="workflow-question-fields" hidden={editorPanel !== "basics"}><legend className="sr-only">{tools("basics")}</legend><ProfileForm key={formVersion + "basics"} profile={draft.profile} update={draft.update} panel="basics" /></fieldset>
            <fieldset disabled={busy} className="workflow-question-fields" hidden={editorPanel !== "background"}><legend className="sr-only">{tools("background")}</legend><ProfileForm key={formVersion + "background"} profile={draft.profile} update={draft.update} panel="background" /></fieldset>
            <div className="resume-design-controls cv-fields" hidden={editorPanel !== "design"}>
              <div className="field"><label htmlFor="cv-template">{t("templates")}</label>
                <select className="input" id="cv-template" value={template.id} disabled={busy} onChange={(event) => {
                  const selected = getTemplate(event.target.value); if (selected) selectTemplate(selected);
                }}>{templates.map((item) => <option value={item.id} key={item.id}>{item.name} ({t(item.tier)})</option>)}</select>
              </div>
              {template.supports_photo && <div className="resume-photo-box cv-photo-controls">
                <div className="field"><label htmlFor="cv-photo-upload">{t("editPhoto")}</label>
                  <Input id="cv-photo-upload" className="cv-file-input" type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} aria-describedby="cv-photo-hint" onChange={(event) => void managePhoto(event)} />
                  <p className="cv-muted" id="cv-photo-hint">{t("photoHint")}</p>
                </div>
                {photoVersion && <><label className="cv-check"><input type="checkbox" checked={choice.photo} disabled={busy} onChange={(event) => setChoice({ ...choice, photo: event.target.checked })} />{t("enablePhoto")}</label><Button type="button" variant="quiet" disabled={busy} onClick={() => void managePhoto()}>{t("removePhoto")}</Button></>}
              </div>}
              <TemplateGallery choice={choice} select={selectTemplate} disabled={busy} initiallyOpen />
            </div>
          </div>
      <div className="resume-format-bar">
        <h3>{t("language")} · {t("paper")}</h3>
        <div className="field"><label htmlFor="cv-language">{t("language")}</label>
          <select className="input" id="cv-language" value={choice.language} disabled={busy} onChange={(event) => {
            const selected = cvLocale.safeParse(event.target.value);
            if (selected.success) setChoice({ ...choice, language: selected.data });
          }}>{locales.map((locale) => <option value={locale} key={locale} lang={locale}>{localeNames[locale]}</option>)}</select>
        </div>
        <div className="field"><label htmlFor="cv-page-size">{t("paper")}</label>
          <select className="input" id="cv-page-size" value={choice.paper} disabled={busy} onChange={(event) =>
            setChoice({ ...choice, paper: event.target.value === "Letter" ? "Letter" : "A4" })}>
            {paperSizes.map((paper) => <option value={paper} key={paper}>{paper}</option>)}
          </select>
        </div>
        <Button type="button" variant="outline" disabled={busy || !draft.profile.name.trim()} onClick={() => void translateDocument()}><Sparkles size={16} aria-hidden="true" />{busy ? tools("writing") : tools("translateDocument")}</Button>
        <p className="cv-muted resume-language-note">{tools("translationHint")}</p>
        <span className={template.ats_safe && !resolvedChoice.photo ? "cv-tag cv-ats-tag" : "cv-tag cv-design-tag"}>{t(template.ats_safe && !resolvedChoice.photo ? "ats" : "design")}</span>
      </div>
          <footer className="resume-inspector-footer">
            {locked ? <p className="cv-muted" role="status">{t("locked")}</p> : !ready ? <p className="cv-muted">{t("requiresName")}</p> : <span className="cv-muted">{template.name} · {t(template.tier)}</span>}
            <Button type="button" disabled={!ready || busy} onClick={() => void submit(true)}><Save size={16} aria-hidden="true" />{t("newDocument")}</Button>
          </footer>
        </section>
        <section className="cv-editor-preview resume-document-canvas">
          <div className="resume-canvas-heading"><div><span className="resume-canvas-label">{t("preview")}</span><h3>{outputProfile.name || t("profile")}</h3></div><span>{choice.paper} · {choice.language.toUpperCase()}</span></div>
          <CvPaper profile={outputProfile} choice={resolvedChoice} template={template} photo={photo} />
          <details className="resume-score-panel"><summary>{landing("score")}<span>{scoreProfile(outputProfile, template, resolvedChoice.photo).score}/100</span></summary><CvScore result={scoreProfile(outputProfile, template, resolvedChoice.photo)} note={landing("scoreLimit")} /></details>
        </section>
      </div>
    </section>
    <section className="cv-saved resume-saved-library" id="saved-cvs">
      <h2>{t("myDocuments")}</h2>
      {props.cards.length ? <ul>{props.cards.map((card) => <li key={card.id}><span className="resume-saved-icon"><FileText size={20} aria-hidden="true" /></span><Link href={`/${props.locale}/app/cv/${card.id}`}>{card.title || t("draft")}</Link><span>{getTemplate(card.template)?.name ?? card.template} · {date.format(new Date(card.created_at))}</span></li>)}</ul> : <p className="cv-muted">{t("none")}</p>}
    </section>
  </div>;
}
