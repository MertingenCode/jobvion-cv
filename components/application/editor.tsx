"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowRight, Check, Download, FileText, Save, SlidersHorizontal, Sparkles } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { DataChart } from "@/components/charts/data-chart";
import { Button } from "@/components/ui/button";
import { CvPaper, CvPaperStyles } from "@/components/cv/paper";
import { ProfileForm } from "@/components/cv/profile-form";
import { TemplateGallery } from "@/components/cv/gallery";
import { JobSourceFields } from "@/components/application/job-source";
import { cvPost, downloadCv, tailoredCvFilename, type CvErrorCode } from "@/lib/cv/client";
import { localeNames,locales,type Locale } from "@/i18n/config";
import { initialProfile, photoMaxBytes, profileSchema, type CvChoice, type Profile } from "@/lib/cv/model";
import { getTemplate, templates, type Template } from "@/lib/cv/templates";
import type { ApplicationFocus, JobReport } from "@/lib/application/model";

type Analysis={id:string;report:JobReport;matches:{term:string;matched:boolean;level:string}[]};
type Draft={profile:Profile;cover:string;language:Locale;focus?:ApplicationFocus;suggestedTitle?:string|null;jobRequirementsAdded?:boolean;
  before?:{title?:string;summary?:string;skills:string[];experience:Pick<Profile["experience"][number],"title"|"organization">[]}};
const failures=["limited","noCredits","budget","generationFailed","profileRequired","regenerationLimit","running","conflict","unavailable","invalid","reportUnreadable"] as const;

export function ApplicationEditor({ locale, recent, focus, newCv, owner, savedCvs, premium, initialPhoto }: {
  locale: Locale; focus: ApplicationFocus; recent: {id:string;title:string}[]; newCv: boolean; owner: string;
  savedCvs: {id:string;title:string}[]; premium: boolean; initialPhoto: string | null;
}) {
  const t=useTranslations("release");
  const cv=useTranslations("cv");
  const authFlow = useTranslations("authFlow");
  const tools = useTranslations("workspaceTools");
  const letterOnly = focus === "letter";
  const [text,changeText]=useState("");
  const [questionnaire, setQuestionnaire] = useState<Profile>(initialProfile);
  const [question, setQuestion] = useState<0 | 1 | 2>(0);
  const [cvSource, setCvSource] = useState("");
  const [templateId, setTemplateId] = useState("essential");
  const [usePhoto, setUsePhoto] = useState(false);
  const [photoVersion, setPhotoVersion] = useState(initialPhoto);
  const [photoError, setPhotoError] = useState(false);
  const [pdfError, setPdfError] = useState<CvErrorCode | null>(null);
  const [language,setLanguage]=useState(locale);
  const [history,setHistory]=useState(recent);
  const [analysis,setAnalysis]=useState<Analysis|null>(null);
  const [draft,setDraft]=useState<Draft|null>(null);
  const [stage, setStage] = useState<"source" | "report" | "documents">("source");
  const [controls, setControls] = useState<"content" | "design">("content");
  const [documentTab, setDocumentTab] = useState<"cv" | "letter">("cv");
  const [documentRevision, setDocumentRevision] = useState(0);
  const [savedCvId, setSavedCvId] = useState<string | null>(null);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState<typeof failures[number]|"saved"|"draftReady"|null>(null);
  const [request,setRequest]=useState<{id:string;retry:boolean;language:Locale}|null>(null);
  const draftPanel = useRef<HTMLElement>(null);
  const cvChoice: CvChoice | null = draft && { template: templateId, language: draft.language, paper: "A4", photo: usePhoto };
  const cvTemplate = cvChoice && getTemplate(cvChoice.template);
  const exportBlocked = busy || (cvTemplate?.tier === "premium" && !premium) || (usePhoto && !photoVersion);
  const cvDocumentPath = analysis && cvChoice
    ? `/${locale}/app/application/${analysis.id}/cv?` + new URLSearchParams({ template: cvChoice.template, photo: usePhoto ? "1" : "0" })
    : null;
  const questionnaireKey = "jobvion:application-draft:" + owner;

  useEffect(() => {
    if (message === "draftReady") draftPanel.current?.focus();
  }, [message]);

  function beginQuestions() {
    try {
      const stored = sessionStorage.getItem(questionnaireKey);
      if (stored) {
        const parsed = profileSchema.safeParse(JSON.parse(stored));
        if (parsed.success) setQuestionnaire(parsed.data);
      }
    } catch { /* The questionnaire still works when browser storage is unavailable. */ }
    setQuestion(1);
  }

  function updateQuestionnaire(profile: Profile) {
    setQuestionnaire(profile);
    setAnalysis(null); setDraft(null); setRequest(null); setSavedCvId(null);
    try { sessionStorage.setItem(questionnaireKey, JSON.stringify(profile)); }
    catch { /* The current page retains the answers. */ }
  }

  async function open(id: string) {
    if (!id || busy) return;
    setBusy(true); setMessage(null);
    try {
      const response = await fetch("/api/application?id=" + encodeURIComponent(id));
      if (!response.ok) throw new Error();
      const saved = await response.json();
      setAnalysis(saved); setDraft(saved.draft); setSavedCvId(null); setRequest(null); changeText("");
      setDocumentRevision((value) => value + 1);
      setQuestion(0); setUsePhoto(false); setTemplateId("essential");
      setStage(saved.draft ? "documents" : "report");
      if (saved.draft) setLanguage(saved.draft.language);
      setDocumentTab(letterOnly || saved.draft?.focus === "letter" ? "letter" : "cv");
    } catch {
      setMessage("unavailable");
    } finally {
      setBusy(false);
    }
  }

  function inputText(value: string) {
    setStage("source"); changeText(value); setAnalysis(null); setDraft(null); setSavedCvId(null); setPdfError(null); setRequest(null); setQuestion(0);
  }

  function selectTemplate(template: Template) {
    setTemplateId(template.id); setUsePhoto(false); setSavedCvId(null); setPdfError(null);
  }

  async function uploadPhoto(file: File) {
    setPhotoError(false);
    if (file.size > photoMaxBytes) { setPhotoError(true); return; }
    setBusy(true);
    try {
      const response = await fetch("/api/cv/photo", { method: "POST", headers: { "Content-Type": file.type }, body: file });
      if (!response.ok) throw new Error();
      setPhotoVersion((await response.json()).version);
      setSavedCvId(null);
    } catch { setPhotoError(true); }
    finally { setBusy(false); }
  }

  async function action(kind:"analyze"|"tailor"|"generate"|"regenerate"|"letter"|"cv"|"pdf") {
    if(busy)return;
    setBusy(true);setMessage(null);
    try{
      if(kind==="pdf"&&draft&&cvChoice){
        setPdfError(null);
        setPdfError(await downloadCv({profile:draft.profile,choice:cvChoice}, tailoredCvFilename));
        return;
      }
      let response:Response | undefined;
      if(kind==="analyze" || kind === "tailor"){
        let known = kind === "tailor" ? analysis : null;
        if (!known) {
          response=await cvPost("/api/application",{operation:"analyze",text,
            ...(newCv ? { profile: questionnaire } : cvSource ? { cvId: cvSource } : {})});
          if (response.ok) {
            const result = await response.json() as Analysis;
            known = result;
            setAnalysis(result);setDraft(null);setSavedCvId(null);setStage("report");
            setHistory((items) => [{id: result.id, title: result.report.position}, ...items].slice(0,25));
            if (kind === "analyze") { setStage("report"); setRequest(null); return; }
          }
        }
        if (known) {
          const attempt = request && !request.retry && request.language === language
            ? request : { id: crypto.randomUUID(), retry: false, language };
          setRequest(attempt);
          response = await cvPost("/api/application", {operation:"generate",id:known.id,request:attempt.id,regenerate:false,language,focus});
        }
      }else if(kind==="generate"||kind==="regenerate"){
        if(!analysis)return;
        const regenerate=kind==="regenerate";
        const attempt=request?.retry===regenerate && request.language === language ? request : {id:crypto.randomUUID(),retry:regenerate,language};
        setRequest(attempt);
        response=await cvPost("/api/application",{operation:"generate",id:analysis.id,request:attempt.id,regenerate,language,focus});
      }else{
        if(!draft||!analysis||!cvChoice)return;
        response=kind==="letter"?await cvPost("/api/application",{operation:"edit",id:analysis.id,cover:draft.cover})
          :await cvPost("/api/cv",{operation:"save",id:crypto.randomUUID(),profile:draft.profile,
            choice:cvChoice});
      }
      if (!response) throw new Error("Missing response");
      if(!response.ok){
        const data=await response.json().catch(()=>null);
        const failure=failures.find((error)=>error===data?.error)??"unavailable";
        setMessage(failure);
        if(failure!=="running"&&failure!=="unavailable")setRequest(null);
        return;
      }
      const data=await response.json();
      if(kind==="tailor"||kind==="generate"||kind==="regenerate"){
        setDraft(data);setSavedCvId(null);setPdfError(null);
        setDocumentRevision((value) => value + 1);
        setDocumentTab(letterOnly ? "letter" : "cv");
        setMessage("draftReady"); setStage("documents"); setControls("content");
        if (newCv) {
          try { sessionStorage.removeItem(questionnaireKey); } catch { /* Browser storage is optional. */ }
        }
      }
      else {
        if (kind === "cv") setSavedCvId(data.id);
        setMessage("saved");
      }
      setRequest(null);
    }catch{setMessage("unavailable");}finally{setBusy(false);}
  }

  function downloadLetter() {
    if (!draft?.cover.trim()) return;
    const url = URL.createObjectURL(new Blob([draft.cover], { type: "text/plain;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "Jobvion-cover-letter.txt";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const hasCvDraft = !letterOnly && draft?.focus !== "letter";
  return <div className="application-flow" aria-busy={busy}>
    <div className="workflow-context">
      <nav className="workflow-stages" aria-label={tools("documents")}>
        {(["source", "report", "documents"] as const).map((step, index) => <button key={step} type="button"
          aria-current={stage === step ? "step" : undefined} disabled={busy || (step === "report" && !analysis) || (step === "documents" && !draft)}
          onClick={() => setStage(step)}><span>{(step === "source" && analysis) || (step === "report" && draft) ? <Check size={14} aria-hidden="true" /> : index + 1}</span>
          {step === "source" ? tools("jobInput") : step === "report" ? t("matches") : tools("documents")}
        </button>)}
      </nav>
      {history.length > 0 && <label className="workflow-history"><span>{tools("history")}</span>
        <select className="input" value={analysis?.id ?? ""} disabled={busy} onChange={(event) => void open(event.target.value)}>
          <option value="" disabled>{tools("selectPosting")}</option>
          {history.map(({id,title}) => <option key={id} value={id}>{title}</option>)}
        </select>
      </label>}
    </div>
    {newCv && stage === "source" && <ol className="flow-steps" aria-label={tools("start")}>
      {[tools("pasteLink"), tools("basics"), tools("background")].map((label, index) =>
        <li key={label} aria-current={index === question ? "step" : undefined}><span>{index + 1}</span>{label}</li>)}
    </ol>}
    {stage === "source" && question === 0 && <section className="flow-panel flow-input-panel">
    <div className="workflow-panel-heading"><span className="workflow-icon"><FileText size={21} aria-hidden="true" /></span><div><h2>{tools("jobInput")}</h2><p className="cv-muted">{newCv ? tools("startHint") : tools("tailorHint")}</p></div></div>
    <div className="workflow-source-layout">
    <aside className="workflow-source-options"><div className="workflow-source-caption"><span>01</span><h3>{tools("pasteLink")}</h3></div><JobSourceFields disabled={busy} onText={inputText} /></aside>
    <div className="workflow-source-text"><div className="workflow-source-caption"><span>02</span><h3>{t("job")}</h3></div>
    <form className="release-stack w-full" onSubmit={(event)=>{
      event.preventDefault();
      if (newCv) beginQuestions();
      else if (letterOnly || !analysis) void action(letterOnly ? "analyze" : "tailor");
    }}>
      <label className="sr-only" htmlFor="job-paste">{t("job")}</label>
      <textarea className="input" id="job-paste" rows={10} minLength={80} maxLength={16000} value={text}
        onChange={(event)=>inputText(event.target.value)} required disabled={busy}/>
      {!newCv && !letterOnly && <div className="field">
        <label htmlFor="source-cv">{tools("sourceCv")}</label>
        <select id="source-cv" className="input" value={cvSource} disabled={busy} onChange={(event) => {
          setCvSource(event.target.value); setAnalysis(null); setDraft(null); setRequest(null);
        }}>
          <option value="">{tools("currentProfile")}</option>
          {savedCvs.map(({ id, title }) => <option value={id} key={id}>{title || cv("myDocuments")}</option>)}
        </select>
      </div>}
      {!newCv && !letterOnly && <p className="cv-muted">{t("requestCost")}</p>}
      <div className="cv-toolbar workflow-action-footer">
        {(newCv || letterOnly || !analysis) && <Button type="submit" disabled={busy||text.trim().length<80}>
          {newCv ? tools("useSource") : t(letterOnly ? "analyze" : "generate")}<ArrowRight size={16} aria-hidden="true" />
        </Button>}
        {!newCv && !letterOnly && <Button type="button" variant="outline" disabled={busy || text.trim().length < 80} onClick={() => void action("analyze")}>{t("analyze")}</Button>}
      </div>
    </form>
    </div></div></section>}
    {stage === "source" && newCv && question > 0 && <section className="release-stack flow-panel">
      <h2>{tools(question === 1 ? "basics" : "background")}</h2>
      {question === 2 && <p className="cv-muted">{tools("aiSummary")}</p>}
      <fieldset className="workflow-question-fields" disabled={busy}><ProfileForm key={question} profile={questionnaire} update={updateQuestionnaire} panel={question === 1 ? "basics" : "background"} /></fieldset>
      <div className="cv-toolbar">
        <Button type="button" variant="outline" disabled={busy} onClick={() => setQuestion(question === 2 ? 1 : 0)}>{tools("back")}</Button>
        <Button type="button" disabled={busy || !questionnaire.name.trim()} onClick={() => {
          if (question === 1) setQuestion(2);
          else void action("tailor");
        }}>{question === 1 ? tools("next") : t("generate")}</Button>
        {question === 2 && <Button type="button" variant="outline" disabled={busy || !questionnaire.name.trim()} onClick={() => void action("analyze")}>{t("analyze")}</Button>}
      </div>
      {question === 2 && <p className="cv-muted">{t("requestCost")}</p>}
    </section>}
    {analysis && stage === "report" && <section className="flow-panel workflow-analysis">
      <div className="workflow-analysis-body">
      <div className="workflow-panel-heading"><span className="workflow-icon"><Check size={21} aria-hidden="true" /></span><div><p className="workflow-metadata">{t("matches")}</p><h2>{analysis.report.position}</h2>{analysis.report.company && <p className="cv-muted">{analysis.report.company}</p>}</div></div>
      <div className="workflow-report-overview"><DataChart title={t("matches")} locale={locale} kind="donut" items={[
        { label: t("matched"), value: analysis.matches.filter((item) => item.matched).length },
        { label: t("missing"), value: analysis.matches.filter((item) => !item.matched).length },
      ]} />
      {Boolean(analysis.report.responsibilities?.length) && <div className="workflow-responsibilities">
        <h3>{tools("responsibilities")}</h3>
        <ul>{analysis.report.responsibilities?.map((item, index) => <li key={index}>{item}</li>)}</ul>
      </div>}
      </div>
      <div className="workflow-match-grid">
        {[true,false].map((matched)=><div className={matched ? "workflow-match workflow-match-found" : "workflow-match"} key={String(matched)}><h3>{t(matched?"matched":"missing")}<span className="workflow-match-count">{analysis.matches.filter((item) => item.matched === matched).length}</span></h3>
          <ul className="release-list">{analysis.matches.filter((item)=>item.matched===matched)
            .map((item)=><li key={item.term}>{item.term}</li>)}</ul>
        </div>)}
      </div>
      </div>
      <aside className="workflow-generation release-stack">
      <h3><Sparkles size={18} aria-hidden="true" />{tools("documents")}</h3>
      <label htmlFor="application-language">{t("language")}</label>
      <select className="input" id="application-language" value={language}
        onChange={(e)=>setLanguage(e.target.value as Locale)} disabled={busy}>
        {locales.map((code)=><option key={code} value={code}>{localeNames[code]}</option>)}
      </select>
      <p className="cv-muted">{t("requestCost")}</p>
      <Button type="button" onClick={()=>void action(draft?"regenerate":"generate")} disabled={busy}>
        {busy ? tools("writing") : draft && draft.language !== language ? tools("translateAndTailor") :
          draft && (letterOnly || hasCvDraft) ? t("regenerate") : letterOnly ? authFlow("writeLetter") : t("generate")}
      </Button>
      {newCv && question === 2 && !draft && <Button type="button" variant="outline" disabled={busy} onClick={() => {setAnalysis(null);setRequest(null);setStage("source");}}>{tools("back")}</Button>}
      </aside>
    </section>}
    {draft && stage === "documents" && <section className="release-stack flow-panel workflow-results" ref={draftPanel} tabIndex={-1}>
      {draft.jobRequirementsAdded && <p className="score-note" role="status">{tools("requirementsAdded")}</p>}
      {message === "draftReady" && <p className="form-success" role="status">{tools(letterOnly ? "newLetterReady" : "newDraftReady")}</p>}
      {draft.language !== language && <p className="cv-muted" role="status">{tools("languagePending")}</p>}
      {hasCvDraft && <div className="document-tabs" role="group" aria-label={tools("documents")}>
        <button type="button" aria-pressed={documentTab === "cv"} onClick={() => setDocumentTab("cv")}>{tools("tailoredCv")}</button>
        <button type="button" aria-pressed={documentTab === "letter"} onClick={() => setDocumentTab("letter")}>{t("cover")}</button>
      </div>}
      <div className="workflow-output-settings">
        <label htmlFor="result-language">{t("language")}</label>
        <select className="input" id="result-language" value={language} disabled={busy} onChange={(event) => setLanguage(event.target.value as Locale)}>
          {locales.map((code) => <option value={code} key={code}>{localeNames[code]}</option>)}
        </select>
        <Button type="button" variant="outline" disabled={busy} onClick={() => void action("regenerate")}>{busy ? tools("writing") : draft.language !== language ? tools("translateAndTailor") : t("regenerate")}</Button>
      </div>
      {hasCvDraft && documentTab === "cv" && <>
      <div className="workflow-document-toolbar"><div><p className="workflow-metadata">{tools("tailoredCv")} · {draft.language.toUpperCase()}</p><h2>{draft.profile.title || analysis?.report.position}</h2></div>
      <div className="cv-toolbar">
        <Button type="button" onClick={()=>void action("pdf")} disabled={exportBlocked}><Download size={17} aria-hidden="true" />{tools("downloadTailored")}</Button>
        {cvDocumentPath && <Link className="blog-link" href={cvDocumentPath}>{tools("openTailored")}</Link>}
      </div></div>
      {pdfError && <p className="form-error" role="status">{cv(pdfError)}</p>}
      <div className="document-review-grid">
      <div className="workflow-paper-stage"><div className="resume-canvas-heading"><span>{cv("preview")}</span><span>{cvChoice?.paper} · {draft.language.toUpperCase()}</span></div>
      {cvChoice && cvTemplate && <div className="cv-preview-saved w-full">
        <CvPaperStyles />
        <CvPaper profile={draft.profile} choice={cvChoice} template={cvTemplate}
          photo={photoVersion ? "/api/cv/photo?v=" + encodeURIComponent(photoVersion) : undefined} />
      </div>}
      </div>
      <aside className="workflow-inspector release-stack w-full"><div className="resume-inspector-heading"><h3>{tools("editDocument")}</h3><span>{cvTemplate?.name}</span></div>
      <div className="workflow-control-tabs" role="group" aria-label={tools("editDocument")}>
        <button type="button" aria-pressed={controls === "content"} onClick={() => setControls("content")}><FileText size={16} aria-hidden="true" />{tools("editDocument")}</button>
        <button type="button" aria-pressed={controls === "design"} onClick={() => setControls("design")}><SlidersHorizontal size={16} aria-hidden="true" />{tools("chooseDesign")}</button>
      </div>
      <div className="workflow-content-controls release-stack" hidden={controls !== "content"}>
      {draft.before && <details>
        <summary>{tools("previous")}</summary>
        {draft.before.title && <p>{draft.before.title}</p>}
        {draft.before.summary && <p>{draft.before.summary}</p>}
        <div className="release-grid">
          <div><h3>{cv("experience")}</h3>
            <ol>{draft.before.experience.map((item,index) => <li key={index}>{item.title} {item.organization}</li>)}</ol>
          </div>
          <div><h3>{cv("skills")}</h3><ol>{draft.before.skills.map((skill,index) => <li key={index}>{skill}</li>)}</ol></div>
        </div>
      </details>}
      <div className="field">
        <label htmlFor="tailored-title">{cv("title")}</label>
        <input className="input" id="tailored-title" value={draft.profile.title} maxLength={140} readOnly={busy}
          onChange={(e) => { setDraft({...draft,profile:{...draft.profile,title:e.target.value}});setSavedCvId(null); }} />
      </div>
      {draft.suggestedTitle && draft.profile.title !== draft.suggestedTitle && <Button type="button" variant="outline" disabled={busy} onClick={() => {
        setDraft({...draft,profile:{...draft.profile,title:draft.suggestedTitle ?? draft.profile.title}});setSavedCvId(null);
      }}>{tools("acceptTitle")}</Button>}
      <label htmlFor="tailored-summary">{t("summary")}</label>
      <textarea className="input" id="tailored-summary" rows={4} maxLength={1800} value={draft.profile.summary} readOnly={busy}
        onChange={(e)=>{setDraft({...draft,profile:{...draft.profile,summary:e.target.value}});setSavedCvId(null);}}/>
      <details className="cv-repeat w-full">
        <summary>{tools("editDocument")}</summary>
        <fieldset className="workflow-question-fields" disabled={busy}><ProfileForm key={documentRevision} profile={draft.profile} panel="sections" update={(profile) => {
          setDraft({ ...draft, profile }); setSavedCvId(null);
        }} /></fieldset>
      </details>
      </div>
      {cvChoice && cvTemplate && <section className="flow-design" hidden={controls !== "design"}>
          <div className="field">
          <label htmlFor="application-template">{cv("templates")}</label>
          <select id="application-template" className="input" value={cvChoice.template} disabled={busy} onChange={(event) => {
            const template = getTemplate(event.target.value);
            if (template) selectTemplate(template);
          }}>
            {templates.map((template) => <option value={template.id} key={template.id}>{template.name} ({cv(template.tier)})</option>)}
          </select>
        </div>
        <TemplateGallery choice={cvChoice} select={selectTemplate} disabled={busy} initiallyOpen />
        <span className={cvTemplate.ats_safe && !usePhoto ? "cv-tag cv-ats-tag" : "cv-tag cv-design-tag"}>
          {cv(cvTemplate.ats_safe && !usePhoto ? "ats" : "design")}
        </span>
        {cvTemplate.tier === "premium" && !premium && <p className="cv-muted">{cv("locked")}</p>}
        {cvTemplate.supports_photo && <label className="cv-check"><input type="checkbox" checked={usePhoto} disabled={busy}
          onChange={(event) => {setUsePhoto(event.target.checked);setSavedCvId(null);}} />{cv("enablePhoto")}</label>}
        {usePhoto && <>
          <p className="cv-muted">{tools("photoWarning")}</p>
          <label className="field">{cv("editPhoto")}
            <input className="cv-file-input" type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) void uploadPhoto(file);
            }} />
          </label>
          {photoError && <p className="form-error" role="alert">{cv("photoInvalid")}</p>}
        </>}
      </section>}
      <div className="cv-toolbar workflow-inspector-footer">
        <Button type="button" onClick={()=>void action("cv")} disabled={exportBlocked}><Save size={16} aria-hidden="true" />{t("saveCv")}</Button>
        {savedCvId && <Link className="blog-link" href={`/${locale}/app/cv/${savedCvId}`}>{cv("saved")}</Link>}
      </div>
      </aside>
      </div>
      </>}
      {(documentTab === "letter" || !hasCvDraft) && <div className="letter-review">
      <div className="workflow-document-toolbar"><div><p className="workflow-metadata">{draft.language.toUpperCase()}</p><label htmlFor="letter">{t("cover")}</label></div><span className="cv-muted">{analysis?.report.company}</span></div>
      <textarea className="input" id="letter" rows={14} maxLength={8000} value={draft.cover}
        onChange={(e)=>setDraft({...draft,cover:e.target.value})}/>
      <div className="cv-toolbar workflow-action-footer">
        <Button type="button" onClick={()=>void action("letter")} disabled={busy||!draft.cover.trim()}>{t("saveCover")}</Button>
        <Button type="button" variant="outline" onClick={downloadLetter} disabled={busy||!draft.cover.trim()}>{authFlow("exportLetter")}</Button>
        {letterOnly && <Link className="blog-link" href={`/${locale}/app/application`}>{t("application")}</Link>}
      </div>
      </div>}
    </section>}
    {busy && <p role="status" className="workflow-progress"><span aria-hidden="true" />{tools("writing")}</p>}
    {message&&message!=="draftReady"&&<p role="status" className={message==="saved"?"form-success":"form-error"}>{
      message === "limited" ? cv("limited") : message === "reportUnreadable" ? tools(message) : t(message)
    }</p>}
    {message==="profileRequired"&&<Link className="blog-link" href={`/${locale}/app/cv`}>{cv("editor")}</Link>}
  </div>;
}
