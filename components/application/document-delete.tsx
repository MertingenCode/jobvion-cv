"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cvPost } from "@/lib/cv/client";
import type { Locale } from "@/i18n/config";

export function DeleteApplication({ id, locale }: { id: string; locale: Locale }) {
  const cv = useTranslations("cv");
  const t = useTranslations("workspaceTools");
  const router = useRouter();
  const [confirm, setConfirm] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);
  return <div className="cv-toolbar">
    <Button type="button" variant="quiet" disabled={pending} onClick={() => setConfirm(!confirm)} aria-expanded={confirm}>
      <Trash2 size={17} aria-hidden="true" />{cv("delete")}
    </Button>
    {confirm && <><p>{cv("deleteConfirm")}</p>
      <Button type="button" variant="outline" disabled={pending} onClick={async () => {
        setPending(true); setError(false);
        try {
          const response = await cvPost("/api/application", { operation: "delete", id });
          if (!response.ok) throw new Error();
          router.replace(`/${locale}/app`); router.refresh();
        } catch { setError(true); setPending(false); }
      }}>{cv("delete")}</Button>
      <Button type="button" variant="quiet" disabled={pending} onClick={() => setConfirm(false)}>{t("cancel")}</Button>
    </>}
    {error && <p role="alert" className="form-error">{cv("unavailable")}</p>}
  </div>;
}
