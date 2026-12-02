"use client";

import { Check, ChevronDown, Image as ImageIcon, LayoutTemplate, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { useTranslations } from "next-intl";
import SpotlightCard from "@/components/react-bits/spotlight-card";
import { renderCv } from "@/lib/cv/document";
import type { CvChoice } from "@/lib/cv/model";
import { sampleProfile } from "@/lib/cv/sample";
import { templates, type Template } from "@/lib/cv/templates";

const filters = ["all", "free", "premium", "ats", "photos", "photoFree"] as const;
type Filter = (typeof filters)[number];

export function TemplateGallery({ choice, select, disabled, initiallyOpen = false }: { choice: CvChoice; select: (template: Template) => void; disabled?: boolean; initiallyOpen?: boolean }) {
  const t = useTranslations("cv");

  const [filter, setFilter] = useState<Filter>("all");
  const [expanded, setExpanded] = useState(initiallyOpen);
  const visible = templates.filter((template) => filter === "all" || filter === template.tier ||
    (filter === "ats" && template.ats_safe) || (filter === "photos" && template.supports_photo) || (filter === "photoFree" && !template.supports_photo));
  const example = sampleProfile(choice.language);

  return <details className="cv-gallery cv-repeat corporate-gallery" open={initiallyOpen || undefined} onToggle={(event) => setExpanded(event.currentTarget.open)}>
    <summary><LayoutTemplate size={18} aria-hidden="true" /><strong>{t("templates")}</strong><span>{templates.length}</span><ChevronDown size={16} aria-hidden="true" /></summary>
    {expanded && <div className="cv-fields">
      <div className="cv-toolbar gallery-filter-group" role="group" aria-label={t("filter")}>
        {filters.map((item) => <button className="cv-filter" type="button" key={item} aria-pressed={filter === item}
          disabled={disabled} onClick={() => setFilter(item)}>{t(item)}</button>)}
      </div>
      <ul className="cv-gallery-grid">
        {visible.map((template) => <li key={template.id}><SpotlightCard className="gallery-spotlight">
          <button className="cv-gallery-card" type="button" aria-pressed={choice.template === template.id}
            aria-label={t("use") + ": " + template.name} disabled={disabled} onClick={() => select(template)}>
            <div className="cv-thumb" aria-hidden="true">
              <div dangerouslySetInnerHTML={{ __html: renderCv(example, { ...choice, paper: "A4", photo: false }, template) }} />
            </div>
            {choice.template === template.id && <span className="gallery-selected-mark"><Check size={14} aria-hidden="true" /></span>}
            <div className="gallery-card-caption"><div><strong>{template.name}</strong><span className={template.tier === "free" ? "gallery-tier gallery-tier-free" : "gallery-tier"}>{t(template.tier)}</span></div>
              <span className="gallery-design-meta">{template.ats_safe && <ShieldCheck size={13} aria-hidden="true" />}{t(template.ats_safe ? "ats" : "design")}</span>
              {template.supports_photo && <span className="gallery-design-meta"><ImageIcon size={13} aria-hidden="true" />{t("photos")}</span>}
            </div>
          </button>
        </SpotlightCard></li>)}
      </ul>
    </div>}
  </details>;
}
