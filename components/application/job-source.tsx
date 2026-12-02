"use client";

import { useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Link2, Images } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cvPost } from "@/lib/cv/client";

export function JobSourceFields({ disabled, onText }: { disabled: boolean; onText: (text: string) => void }) {
  const t = useTranslations("workspaceTools");
  const release = useTranslations("release");
  const cv = useTranslations("cv");
  const [url, setUrl] = useState("");
  const [source, setSource] = useState<URL | null>(null);
  const [images, setImages] = useState<File[]>([]);
  const [working, setWorking] = useState(false);
  const [status, setStatus] = useState<"linkUnreadable" | "imageUnreadable" | "invalid" | "limited" | "budget" | null>(null);
  const fallback = useRef<HTMLDetailsElement>(null);

  return <div className="release-stack w-full">
    <form className="flow-source-grid" onSubmit={async (event) => {
      event.preventDefault();
      if (working) return;
      setWorking(true); setStatus(null); setSource(null);
      try {
        const response = await cvPost("/api/application/source", { url: url.trim() });
        if (!response.ok) throw new Error(response.status === 429 ? "limited" : "linkUnreadable");
        onText((await response.json()).text);
        setSource(new URL(url.trim()));
      } catch (error) {
        setStatus(error instanceof Error && error.message === "limited" ? "limited" : "linkUnreadable");
        if (fallback.current) fallback.current.open = true;
      } finally { setWorking(false); }
    }}>
      <div className="field">
        <label htmlFor="job-url">{t("pasteLink")}</label>
        <input id="job-url" className="input" type="url" value={url} onChange={(event) => {setUrl(event.target.value);setSource(null);}}
          placeholder="https://" maxLength={2048} aria-describedby="job-board-list" disabled={disabled || working} required />
      </div>
      <Button type="submit" disabled={disabled || working || !url.trim()}><Link2 size={17} aria-hidden="true" />{t("readLink")}</Button>
    </form>
    <p className="cv-muted" id="job-board-list">{t("linkHint")}</p>
    {source && <a className="blog-link" href={source.href} target="_blank" rel="noreferrer">{source.hostname.replace(/^www\./, "")}</a>}
    <details className="flow-fallback" ref={fallback}>
      <summary>{t("pasteManually")}</summary>
      <div className="release-stack">
        <div className="field">
          <label htmlFor="job-screenshots">{t("screenshots")}</label>
          <input id="job-screenshots" type="file" className="cv-file-input" multiple accept="image/jpeg,image/png,image/webp"
            disabled={disabled || working} aria-describedby="job-image-hint" onChange={(event) => {
              const picked = Array.from(event.target.files ?? []);
              if (picked.length > 2 || picked.some((file) => file.size > 4 * 1024 * 1024)) {
                event.target.value = ""; setImages([]); setStatus("invalid");
              } else { setImages(picked); setStatus(null); }
            }} />
        </div>
        <p className="cv-muted" id="job-image-hint">{t("screenshotHint")}</p>
        <Button type="button" variant="outline" disabled={!images.length || disabled || working} onClick={async () => {
          setWorking(true); setStatus(null); setSource(null);
          try {
            const data = new FormData();
            images.forEach((file) => data.append("image", file));
            const response = await fetch("/api/application/source", { method: "POST", body: data });
            const body = await response.json();
            if (!response.ok) {
              setStatus(body.error === "budget" ? "budget" : response.status === 429 ? "limited" : "imageUnreadable");
              return;
            }
            onText(body.text);
          } catch { setStatus("imageUnreadable"); }
          finally { setWorking(false); }
        }}><Images size={17} aria-hidden="true" />{t("readImages")}</Button>
      </div>
    </details>
    {working && <p role="status">{cv("saving")}</p>}
    {status && <p role="alert" className="form-error">{status === "invalid" ? release(status) : status === "budget" ? release(status) : status === "limited" ? cv(status) : t(status)}</p>}
  </div>;
}
