"use client";
import { useActionState, useState } from "react";
import { useTranslations } from "next-intl";
import { FileUp, Loader2 } from "lucide-react";
import { Alert, Button, Field, Input, Select, Textarea } from "@/components/ui";
import { getBrowserClient } from "@/lib/supabase/client";
import { createExam, type Res } from "@/app/portal/exams/actions";

export function ExamForm({ options, defaults }: { options: { value: string; label: string }[]; defaults: { opens: string; closes: string } }) {
  const t = useTranslations("examBuilder");
  const [state, action, pending] = useActionState<Res, FormData>(createExam, {});
  const [mode, setMode] = useState("online");
  const [cs, setCs] = useState(options[0]?.value ?? "");
  const [pdf, setPdf] = useState<{ path: string; name: string } | null>(null);
  const [uploading, setUploading] = useState(false);
  async function upload(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]; if (!f) return;
    setUploading(true);
    const path = `${cs.split(":")[0]}/exams/${Date.now()}-${f.name.replace(/[^\w.\-]+/g, "_").slice(-80)}`;
    const { error } = await getBrowserClient().storage.from("examination-files").upload(path, f, { contentType: f.type });
    setUploading(false);
    if (!error) setPdf({ path, name: f.name });
  }
  return (
    <form action={action} className="card max-w-3xl space-y-4">
      {state.error && <Alert tone="danger">{t(`error.${state.error === "dates" ? "dates" : "generic"}`)}</Alert>}
      <Field label={t("classSubject")} htmlFor="ex-cs"><Select id="ex-cs" name="classSubject" value={cs} onChange={(e) => setCs(e.target.value)}>{options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</Select></Field>
      <Field label={t("title")} htmlFor="ex-t"><Input id="ex-t" name="title" required minLength={2} maxLength={200} /></Field>
      <Field label={t("instructions")} htmlFor="ex-i"><Textarea id="ex-i" name="instructions" maxLength={5000} /></Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("mode")} htmlFor="ex-m"><Select id="ex-m" name="mode" value={mode} onChange={(e) => setMode(e.target.value)}><option value="online">{t("modeOnline")}</option><option value="pdf">{t("modePdf")}</option></Select></Field>
        <Field label={t("journalKind")} htmlFor="ex-k"><Select id="ex-k" name="journalKind" defaultValue="quiz">{["quiz", "classwork", "monthly", "midterm", "final"].map((k) => <option key={k} value={k}>{t(`kind.${k}`)}</option>)}</Select></Field>
        <Field label={t("opens")} hint={t("tz")} htmlFor="ex-o"><Input id="ex-o" name="opensAt" type="datetime-local" defaultValue={defaults.opens} required /></Field>
        <Field label={t("closes")} htmlFor="ex-c"><Input id="ex-c" name="closesAt" type="datetime-local" defaultValue={defaults.closes} required /></Field>
        {mode === "online" && <Field label={t("duration")} htmlFor="ex-d"><Input id="ex-d" name="duration" type="number" min={1} max={300} defaultValue={40} required /></Field>}
        {mode === "pdf" && <input type="hidden" name="duration" value="1" />}
      </div>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="practice" className="size-4" />{t("practice")}</label>
      {mode === "pdf" && (
        <div className="space-y-1">
          <input type="hidden" name="pdfPath" value={pdf?.path ?? ""} />
          <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-[10px] border border-line px-4 text-sm font-medium hover:bg-surface-2">
            {uploading ? <Loader2 className="size-4 animate-spin" /> : <FileUp className="size-4" />}{pdf ? pdf.name : t("uploadPdf")}
            <input type="file" accept="application/pdf" className="sr-only" onChange={upload} /></label>
        </div>
      )}
      <Button disabled={pending || uploading}>{pending && <Loader2 className="size-4 animate-spin" />}{t("create")}</Button>
    </form>
  );
}
