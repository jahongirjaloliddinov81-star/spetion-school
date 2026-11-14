"use client";
import { useActionState, useState } from "react";
import { useTranslations } from "next-intl";
import { FileUp, Loader2, Paperclip, X } from "lucide-react";
import { Alert, Button, Textarea } from "@/components/ui";
import { getBrowserClient } from "@/lib/supabase/client";
import { submitHomework, type SubmitState } from "./actions";

const MAX = 20 * 1024 * 1024;
const TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "text/plain"];

export function SubmitForm({ assignmentId, userId, initialBody, initialFiles, locked }: { assignmentId: string; userId: string; initialBody: string; initialFiles: string[]; locked: boolean }) {
  const t = useTranslations("homework");
  const [state, action, pending] = useActionState<SubmitState, FormData>(submitHomework, {});
  const [files, setFiles] = useState<string[]>(initialFiles);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  async function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const list = Array.from(e.target.files ?? []);
    e.target.value = "";
    setUploadError(null);
    for (const f of list) {
      if (f.size > MAX || !TYPES.includes(f.type)) { setUploadError(t("fileRules")); continue; }
      setUploading(true);
      const safe = f.name.replace(/[^\w.\-]+/g, "_").slice(-80);
      const path = `${userId}/${assignmentId}/${Date.now()}-${safe}`;
      const { error } = await getBrowserClient().storage.from("student-uploads").upload(path, f, { contentType: f.type });
      setUploading(false);
      if (error) setUploadError(t("uploadFailed"));
      else setFiles((x) => [...x, path]);
    }
  }

  if (locked) return <Alert tone="neutral">{t("locked")}</Alert>;
  return (
    <form action={action} className="space-y-3">
      {state.ok && <Alert tone="success">{t("submitted")}</Alert>}
      {state.error && <Alert tone="danger">{t(`error.${state.error}`)}</Alert>}
      {uploadError && <Alert tone="warning">{uploadError}</Alert>}
      <input type="hidden" name="assignmentId" value={assignmentId} />
      <input type="hidden" name="files" value={JSON.stringify(files)} />
      <label htmlFor="answer" className="block text-sm font-medium">{t("yourAnswer")}</label>
      <Textarea id="answer" name="body" defaultValue={initialBody} maxLength={20000} placeholder={t("answerPlaceholder")} />
      {files.length > 0 && (
        <ul className="space-y-1">
          {files.map((f) => (
            <li key={f} className="flex items-center gap-2 rounded-lg bg-surface-2 px-3 py-1.5 text-sm">
              <Paperclip className="size-4 text-muted" /><span className="truncate">{f.split("/").pop()?.replace(/^\d+-/, "")}</span>
              <button type="button" className="ml-auto text-muted hover:text-danger-ink" onClick={() => setFiles((x) => x.filter((y) => y !== f))} aria-label={t("removeFile")}><X className="size-4" /></button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-[10px] border border-line bg-surface px-4 text-sm font-medium hover:bg-surface-2">
          {uploading ? <Loader2 className="size-4 animate-spin" /> : <FileUp className="size-4" />}{t("attach")}
          <input type="file" className="sr-only" multiple accept={TYPES.join(",")} onChange={onPick} disabled={uploading} />
        </label>
        <Button disabled={pending || uploading}>{pending && <Loader2 className="size-4 animate-spin" />}{initialBody || initialFiles.length ? t("resubmit") : t("submit")}</Button>
        <span className="text-xs text-muted">{t("fileRules")}</span>
      </div>
    </form>
  );
}
