"use client";
import { useActionState, useState } from "react";
import { useTranslations } from "next-intl";
import { FileUp, Loader2 } from "lucide-react";
import { Alert, Button, Field, Input, Select, Textarea } from "@/components/ui";
import { getBrowserClient } from "@/lib/supabase/client";
import { addResource } from "./actions";

const KINDS = ["textbook", "book", "workbook", "worksheet", "presentation", "video", "mock_exam", "reference", "article", "other"];
export function AddResource({ subjects, classes }: { subjects: { id: string; label: string }[]; classes: { id: string; label: string }[] }) {
  const t = useTranslations("library");
  const [state, action, pending] = useActionState(addResource, {});
  const [file, setFile] = useState<{ path: string; name: string } | null>(null);
  const [busy, setBusy] = useState(false);
  async function upload(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]; if (!f) return;
    if (f.size > 100 * 1024 * 1024) return;
    setBusy(true);
    const path = `${Date.now()}-${f.name.replace(/[^\w.\-]+/g, "_").slice(-90)}`;
    const { error } = await getBrowserClient().storage.from("library-books").upload(path, f, { contentType: f.type });
    setBusy(false);
    if (!error) setFile({ path, name: f.name });
  }
  return (
    <form action={action} className="space-y-3">
      {state.ok && <Alert tone="success">{t("added")}</Alert>}
      {state.error && <Alert tone="danger">{t(state.error === "noFile" ? "needFile" : "error")}</Alert>}
      <input type="hidden" name="storagePath" value={file?.path ?? ""} />
      <Field label={t("titleLabel")} htmlFor="l-t"><Input id="l-t" name="title" required maxLength={200} /></Field>
      <Field label={t("author")} htmlFor="l-a"><Input id="l-a" name="author" maxLength={120} /></Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label={t("type")} htmlFor="l-k"><Select id="l-k" name="kind">{KINDS.map((k) => <option key={k} value={k}>{t(`kind.${k}`)}</option>)}</Select></Field>
        <Field label={t("grade")} htmlFor="l-g"><Select id="l-g" name="grade" defaultValue=""><option value="">—</option>{Array.from({ length: 11 }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}</Select></Field>
        <Field label={t("subject")} htmlFor="l-s"><Select id="l-s" name="subjectId" defaultValue=""><option value="">—</option>{subjects.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</Select></Field>
        <Field label={t("language")} htmlFor="l-lo"><Select id="l-lo" name="locale" defaultValue=""><option value="">—</option><option value="uz">UZ</option><option value="ru">RU</option><option value="en">EN</option></Select></Field>
      </div>
      <Field label={t("visibleTo")} htmlFor="l-c"><Select id="l-c" name="classId" defaultValue=""><option value="">{t("wholeSchool")}</option>{classes.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</Select></Field>
      <Field label={t("description")} htmlFor="l-d"><Textarea id="l-d" name="description" maxLength={1000} className="min-h-16" /></Field>
      <Field label={t("link")} hint={t("linkHint")} htmlFor="l-u"><Input id="l-u" name="url" type="url" placeholder="https://" /></Field>
      <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-[10px] border border-line px-4 text-sm font-medium hover:bg-surface-2">
        {busy ? <Loader2 className="size-4 animate-spin" /> : <FileUp className="size-4" />}{file ? file.name : t("upload")}
        <input type="file" accept="application/pdf,application/epub+zip" className="sr-only" onChange={upload} /></label>
      <Button disabled={pending || busy}>{t("add")}</Button>
    </form>
  );
}
