"use client";
import { useActionState, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Loader2 } from "lucide-react";
import { Alert, Button, Field, Input, Select } from "@/components/ui";
import { submitKeepingInput } from "@/lib/submit";
import { getBrowserClient } from "@/lib/supabase/client";
import { addGalleryItem, type GalleryState } from "./actions";

const TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

export function AddItem() {
  const t = useTranslations("gallery");
  const [kind, setKind] = useState<"photo" | "video">("photo");
  const [file, setFile] = useState<File | null>(null);
  const [shows, setShows] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const [state, action, pending] = useActionState<GalleryState, FormData>(async (p, f) => {
    // check everything that can be checked BEFORE uploading, so nothing is left behind in storage
    if (f.get("publish") && shows && !f.get("consentConfirmed")) return { error: "consent" };
    if (kind === "photo") {
      if (!file) return { error: "noPhoto" };
      if (!TYPES[file.type]) return { error: "type" };
      if (file.size > 10 * 1024 * 1024) return { error: "tooBig" };
      // photos go straight from the browser into the private gallery bucket (leadership only)
      const path = `${crypto.randomUUID()}.${TYPES[file.type]}`;
      const { error } = await getBrowserClient().storage.from("gallery").upload(path, file, { contentType: file.type });
      if (error) return { error: "upload" };
      f.set("storagePath", path);
    }
    const r = await addGalleryItem(p, f);
    if (r.ok) { form.current?.reset(); setFile(null); setShows(false); }
    return r;
  }, {});
  return (
    <form ref={form} onSubmit={submitKeepingInput(action)} className="space-y-3">
      {state.ok && <Alert tone="success">{t("added")}</Alert>}
      {state.error && <Alert tone="danger">{t(`error.${state.error}`)}</Alert>}
      <input type="hidden" name="storagePath" value="" />
      <Field label={t("kind")} htmlFor="g-k">
        <Select id="g-k" name="kind" value={kind} onChange={(e) => setKind(e.target.value as "photo" | "video")}><option value="photo">{t("photo")}</option><option value="video">{t("video")}</option></Select>
      </Field>
      {kind === "photo"
        ? <Field label={t("file")} hint={t("fileHint")} htmlFor="g-f"><Input id="g-f" key={file ? "chosen" : "empty"} type="file" accept="image/jpeg,image/png,image/webp" className="h-auto py-2" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></Field>
        : <Field label={t("videoUrl")} hint={t("videoHint")} htmlFor="g-v"><Input id="g-v" name="videoUrl" type="url" placeholder="https://" /></Field>}
      {kind === "photo" && <input type="hidden" name="videoUrl" value="" />}
      <Field label={t("captionUz")} htmlFor="g-cu"><Input id="g-cu" name="captionUz" maxLength={300} /></Field>
      <Field label={t("captionRu")} htmlFor="g-cr"><Input id="g-cr" name="captionRu" maxLength={300} /></Field>
      <Field label={t("captionEn")} htmlFor="g-ce"><Input id="g-ce" name="captionEn" maxLength={300} /></Field>
      <Field label={t("takenOn")} htmlFor="g-d"><Input id="g-d" name="takenOn" type="date" /></Field>
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="showsStudents" checked={shows} onChange={(e) => setShows(e.target.checked)} className="mt-0.5 size-4" />{t("showsStudents")}</label>
      {shows && <label className="flex items-start gap-2 rounded-lg bg-warning-soft p-2 text-sm text-warning-ink"><input type="checkbox" name="consentConfirmed" className="mt-0.5 size-4" />{t("consentConfirm")}</label>}
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="publish" className="size-4" />{t("publishNow")}</label>
      <Button disabled={pending}>{pending && <Loader2 className="size-4 animate-spin" />}{t("add")}</Button>
    </form>
  );
}
