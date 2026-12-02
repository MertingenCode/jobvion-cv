"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CvPaper, CvPaperStyles } from "@/components/cv/paper";
import { downloadCv, tailoredCvFilename, type CvErrorCode } from "@/lib/cv/client";
import type { CvChoice, Profile } from "@/lib/cv/model";
import { getTemplate } from "@/lib/cv/templates";

export function ApplicationDocument({ profile, choice, photo }: { profile: Profile; choice: CvChoice; photo?: string }) {
  const t = useTranslations("workspaceTools");
  const cv = useTranslations("cv");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<CvErrorCode | null>(null);
  const template = getTemplate(choice.template);
  if (!template) return null;
  return <div className="cv-preview-saved">
    <div className="cv-toolbar">
      <Button type="button" disabled={pending} onClick={async () => {
        setPending(true); setError(null);
        setError(await downloadCv({ profile, choice }, tailoredCvFilename));
        setPending(false);
      }}><Download size={17} aria-hidden="true" />{t("downloadTailored")}</Button>
    </div>
    {error && <p className="form-error" role="status">{cv(error)}</p>}
    <CvPaperStyles />
    <CvPaper profile={profile} choice={choice} template={template} photo={photo} />
  </div>;
}
