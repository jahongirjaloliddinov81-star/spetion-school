"use client";
import { useActionState, useEffect, useRef } from "react";
import { useTranslations } from "next-intl";
import { Loader2 } from "lucide-react";
import { Alert, Button, Field, Input, Select, Textarea } from "@/components/ui";
import { submitKeepingInput } from "@/lib/submit";
import { uploadDocument } from "./actions";

export function UploadForm({ subjects }: { subjects: { id: string; label: string }[] }) {
  const t = useTranslations("aiDocs");
  const [state, action, pending] = useActionState(uploadDocument, {});
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state.ok) form.current?.reset(); }, [state]);
  return (
    <form ref={form} onSubmit={submitKeepingInput(action)} className="space-y-3">
      {state.ok && <Alert tone="success">{t("uploaded", { n: state.chunks ?? 0 })}{state.pending ? ` ${t("indexLater")}` : ""}</Alert>}
      {state.error && <Alert tone="danger">{t(`error.${state.error}`)}</Alert>}
      <Field label={t("titleLabel")} htmlFor="d-t"><Input id="d-t" name="title" required maxLength={200} /></Field>
      <div className="grid grid-cols-3 gap-2">
        <Field label={t("subject")} htmlFor="d-s"><Select id="d-s" name="subjectId" defaultValue=""><option value="">—</option>{subjects.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</Select></Field>
        <Field label={t("grade")} htmlFor="d-g"><Select id="d-g" name="grade" defaultValue=""><option value="">—</option>{Array.from({ length: 11 }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}</Select></Field>
        <Field label={t("language")} htmlFor="d-l"><Select id="d-l" name="locale" defaultValue="uz"><option value="uz">UZ</option><option value="ru">RU</option><option value="en">EN</option></Select></Field>
      </div>
      <Field label={t("file")} hint={t("fileHint")} htmlFor="d-f"><Input id="d-f" name="file" type="file" accept=".pdf,.docx,.txt,.md,application/pdf,text/plain" className="h-auto py-2" /></Field>
      <Field label={t("orPaste")} htmlFor="d-x"><Textarea id="d-x" name="text" className="min-h-28" maxLength={300000} /></Field>
      <p className="text-xs text-muted">{t("reviewRule")}</p>
      <Button disabled={pending}>{pending && <Loader2 className="size-4 animate-spin" />}{t("upload")}</Button>
    </form>
  );
}
