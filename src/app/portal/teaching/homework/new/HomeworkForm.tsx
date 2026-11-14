"use client";
import { useActionState, useState } from "react";
import { useTranslations } from "next-intl";
import { FileUp, Loader2, Paperclip, X } from "lucide-react";
import { Alert, Button, Field, Input, Select, Textarea } from "@/components/ui";
import { getBrowserClient } from "@/lib/supabase/client";
import { createHomework, type ActionResult } from "../../actions";

export function HomeworkForm({ options, defaultDue }: { options: { value: string; label: string }[]; defaultDue: string }) {
  const t = useTranslations();
  const [state, action, pending] = useActionState<ActionResult, FormData>(createHomework, {});
  const [cs, setCs] = useState(options[0]?.value ?? "");
  const [files, setFiles] = useState<{ path: string; name: string }[]>([]);
  const [uploading, setUploading] = useState(false);
  const [err, setErr] = useState(false);

  async function upload(e: React.ChangeEvent<HTMLInputElement>) {
    const list = Array.from(e.target.files ?? []);
    e.target.value = "";
    const classId = cs.split(":")[0];
    for (const f of list) {
      if (f.size > 50 * 1024 * 1024) { setErr(true); continue; }
      setUploading(true);
      const path = `${classId}/homework/${Date.now()}-${f.name.replace(/[^\w.\-]+/g, "_").slice(-80)}`;
      const { error } = await getBrowserClient().storage.from("teacher-resources").upload(path, f, { contentType: f.type });
      setUploading(false);
      if (error) setErr(true); else setFiles((x) => [...x, { path, name: f.name }]);
    }
  }

  return (
    <form action={action} className="card max-w-3xl space-y-4">
      {state.error && <Alert tone="danger">{t(`gradebook.error.${state.error}`)}</Alert>}
      {err && <Alert tone="warning">{t("homework.uploadFailed")}</Alert>}
      <input type="hidden" name="attachments" value={JSON.stringify(files)} />
      <Field label={t("gradebook.classSubject")} htmlFor="cs">
        <Select id="cs" name="classSubject" value={cs} onChange={(e) => { setCs(e.target.value); setFiles([]); }}>
          {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </Select>
      </Field>
      <Field label={t("gradebook.title")} htmlFor="hw-title"><Input id="hw-title" name="title" required minLength={2} maxLength={200} /></Field>
      <Field label={t("homework.instructions")} htmlFor="hw-ins"><Textarea id="hw-ins" name="instructions" maxLength={10000} rows={6} /></Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("homework.dueLabel")} hint={t("homework.tzHint")} htmlFor="hw-due"><Input id="hw-due" name="dueAt" type="datetime-local" defaultValue={defaultDue} required /></Field>
        <Field label={t("gradebook.maxScore")} htmlFor="hw-max"><Input id="hw-max" name="maxScore" type="number" min={1} max={100} defaultValue={5} required /></Field>
      </div>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="allowResubmit" defaultChecked className="size-4 accent-[var(--c-primary)]" />{t("homework.resubmitAllowed")}</label>
      <div className="space-y-2">
        {files.map((f) => (
          <p key={f.path} className="flex items-center gap-2 rounded-lg bg-surface-2 px-3 py-1.5 text-sm"><Paperclip className="size-4" />{f.name}
            <button type="button" className="ml-auto" onClick={() => setFiles((x) => x.filter((y) => y.path !== f.path))} aria-label={t("homework.removeFile")}><X className="size-4" /></button></p>
        ))}
        <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-[10px] border border-line px-4 text-sm font-medium hover:bg-surface-2">
          {uploading ? <Loader2 className="size-4 animate-spin" /> : <FileUp className="size-4" />}{t("homework.attach")}
          <input type="file" multiple className="sr-only" onChange={upload} disabled={uploading} />
        </label>
      </div>
      <Button disabled={pending || uploading}>{pending && <Loader2 className="size-4 animate-spin" />}{t("teacher.publishHomework")}</Button>
    </form>
  );
}
