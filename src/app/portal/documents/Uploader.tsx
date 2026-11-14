"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Loader2, Upload } from "lucide-react";
import { Alert, Button, Field, Select } from "@/components/ui";
import { getBrowserClient } from "@/lib/supabase/client";

export function Uploader({ students }: { students: { id: string; label: string }[] }) {
  const t = useTranslations("documents");
  const router = useRouter();
  const [target, setTarget] = useState("school");
  const [bucket, setBucket] = useState("school-documents");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  async function go() {
    if (!file) return;
    setBusy(true);
    const path = `${target}/${Date.now()}-${file.name.replace(/[^\w.\-]+/g, "_").slice(-90)}`;
    const { error } = await getBrowserClient().storage.from(target === "school" ? "school-documents" : bucket).upload(path, file, { contentType: file.type });
    setBusy(false);
    setMsg(error ? { ok: false, text: t("uploadError") } : { ok: true, text: t("uploaded") });
    if (!error) { setFile(null); router.refresh(); }
  }
  return (
    <div className="space-y-3">
      <Field label={t("for")} htmlFor="d-t"><Select id="d-t" value={target} onChange={(e) => setTarget(e.target.value)}><option value="school">{t("wholeSchool")}</option>{students.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</Select></Field>
      {target !== "school" && <Field label={t("kind")} htmlFor="d-b"><Select id="d-b" value={bucket} onChange={(e) => setBucket(e.target.value)}><option value="school-documents">{t("bucket.school-documents")}</option><option value="certificates">{t("bucket.certificates")}</option></Select></Field>}
      <input type="file" accept="application/pdf,image/png,image/jpeg" onChange={(e) => setFile(e.target.files?.[0] ?? null)} aria-label={t("file")} className="block w-full text-sm" />
      {msg && <Alert tone={msg.ok ? "success" : "danger"}>{msg.text}</Alert>}
      <Button onClick={go} disabled={!file || busy}>{busy ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />}{t("upload")}</Button>
    </div>
  );
}
