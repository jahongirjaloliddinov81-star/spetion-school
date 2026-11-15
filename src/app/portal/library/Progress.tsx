"use client";
import { useTransition } from "react";
import { useTranslations } from "next-intl";
import { setProgress } from "./actions";

/** Reading progress picker; saves as soon as it changes. */
export function Progress({ itemId, value }: { itemId: string; value: number | null }) {
  const t = useTranslations("library");
  const [pending, start] = useTransition();
  return (
    <label className="inline-flex items-center gap-1.5 text-xs text-muted">
      <span>{t("progress")}</span>
      <select defaultValue={value ?? ""} disabled={pending} aria-label={t("progress")}
        onChange={(e) => { const v = Number(e.target.value); start(async () => { await setProgress(itemId, v); }); }}
        className="h-8 rounded-lg border border-line bg-surface px-2 text-xs text-fg">
        <option value="" disabled>{t("notStarted")}</option>
        {[0, 25, 50, 75, 100].map((p) => <option key={p} value={p}>{p === 100 ? t("finished") : p === 0 ? t("notStarted") : `${p}%`}</option>)}
      </select>
    </label>
  );
}
