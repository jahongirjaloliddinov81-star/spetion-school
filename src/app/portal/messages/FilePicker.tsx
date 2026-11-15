"use client";
import { useTranslations } from "next-intl";
import { Paperclip, X } from "lucide-react";
import { ACCEPT } from "./attachments";

/** Small attachment chooser used by the new-message form and the reply box. */
export function FilePicker({ files, onChange }: { files: File[]; onChange: (f: File[]) => void }) {
  const t = useTranslations("messages");
  return (
    <div className="flex flex-wrap items-center gap-2">
      <label className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-[10px] border border-line px-3 text-sm text-muted hover:border-primary hover:text-primary">
        <Paperclip className="size-4" /><span className="sr-only sm:not-sr-only">{t("attach")}</span>
        <input type="file" multiple accept={ACCEPT} className="sr-only" aria-label={t("attach")}
          onChange={(e) => { onChange([...files, ...Array.from(e.target.files ?? [])]); e.target.value = ""; }} />
      </label>
      {files.map((f, i) => (
        <span key={i} className="inline-flex max-w-48 items-center gap-1 rounded-full bg-surface-2 px-2.5 py-1 text-xs">
          <span className="truncate">{f.name}</span>
          <button type="button" onClick={() => onChange(files.filter((_, j) => j !== i))} aria-label={t("removeFile", { name: f.name })}><X className="size-3.5" /></button>
        </span>
      ))}
    </div>
  );
}
