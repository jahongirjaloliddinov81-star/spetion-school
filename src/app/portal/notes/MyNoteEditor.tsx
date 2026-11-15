"use client";
import { useActionState, useRef, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { ImagePlus, Loader2, Sigma } from "lucide-react";
import { Alert, Button, Field, Input, Select, Textarea } from "@/components/ui";
import { cn } from "@/lib/cn";
import { submitKeepingInput } from "@/lib/submit";
import { NoteMarkdown } from "./NoteMarkdown";
import { saveMyNote, uploadNoteImage, type MyNoteState } from "./actions";

export function MyNoteEditor({ note, subjects, folders, links: initialLinks, saved }: {
  note?: { id: string; title: string; body: string; folder: string | null; subject_id: string | null };
  subjects: { id: string; label: string }[]; folders: string[]; links: Record<string, string>; saved?: boolean;
}) {
  const t = useTranslations("myNotes");
  const [state, action, pending] = useActionState<MyNoteState, FormData>(saveMyNote, {});
  const [body, setBody] = useState(note?.body ?? "");
  const [links, setLinks] = useState(initialLinks);
  const [tab, setTab] = useState<"write" | "preview">("write");
  const [imgError, setImgError] = useState<string | null>(null);
  const [uploading, startUpload] = useTransition();
  const area = useRef<HTMLTextAreaElement>(null);

  const insert = (text: string) => {
    const el = area.current;
    const at = el ? el.selectionStart : body.length;
    setBody((b) => b.slice(0, at) + text + b.slice(at));
  };
  const onImage = (file: File | undefined) => {
    if (!file) return;
    setImgError(null);
    startUpload(async () => {
      const f = new FormData();
      f.set("image", file);
      const r = await uploadNoteImage(f);
      if (r.error || !r.ref) { setImgError(t(`imageError.${r.error ?? "generic"}`)); return; }
      if (r.url) setLinks((l) => ({ ...l, [r.ref!.slice(9)]: r.url! }));
      insert(`\n![${file.name.replace(/[[\]]/g, "")}](${r.ref})\n`);
    });
  };

  return (
    <form onSubmit={submitKeepingInput(action)} className="card space-y-4">
      {(state.ok || saved) && <Alert tone="success">{t("saved")}</Alert>}
      {state.error && <Alert tone="danger">{t("error")}</Alert>}
      <input type="hidden" name="id" value={note?.id ?? ""} />
      <input type="hidden" name="body" value={body} />
      <Field label={t("titleLabel")} htmlFor="mn-t"><Input id="mn-t" name="title" defaultValue={note?.title} required maxLength={200} /></Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t("subject")} htmlFor="mn-s"><Select id="mn-s" name="subjectId" defaultValue={note?.subject_id ?? ""}><option value="">—</option>{subjects.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</Select></Field>
        <Field label={t("folder")} hint={t("folderHint")} htmlFor="mn-f">
          <Input id="mn-f" name="folder" defaultValue={note?.folder ?? ""} maxLength={60} list="mn-folders" />
          <datalist id="mn-folders">{folders.map((f) => <option key={f} value={f} />)}</datalist>
        </Field>
      </div>
      <div>
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <div role="tablist" aria-label={t("editorTabs")} className="flex gap-2">
            {(["write", "preview"] as const).map((k) => (
              <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
                className={cn("rounded-[10px] border px-3 py-1.5 text-sm font-medium", tab === k ? "border-primary bg-primary-soft text-primary" : "border-line")}>{t(k)}</button>
            ))}
          </div>
          <span className="ml-auto flex gap-2">
            <button type="button" onClick={() => insert(" $x^2$ ")} className="inline-flex items-center gap-1 rounded-[10px] border border-line px-2.5 py-1.5 text-xs font-medium hover:border-primary"><Sigma className="size-4" />{t("formula")}</button>
            <label className="inline-flex cursor-pointer items-center gap-1 rounded-[10px] border border-line px-2.5 py-1.5 text-xs font-medium hover:border-primary">
              {uploading ? <Loader2 className="size-4 animate-spin" /> : <ImagePlus className="size-4" />}{t("addImage")}
              <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => { onImage(e.target.files?.[0]); e.target.value = ""; }} />
            </label>
          </span>
        </div>
        {imgError && <div className="mb-2"><Alert tone="danger">{imgError}</Alert></div>}
        {tab === "write"
          ? <Textarea ref={area} aria-label={t("body")} value={body} onChange={(e) => setBody(e.target.value)} className="min-h-80 font-mono text-sm" maxLength={50000} placeholder={t("bodyHint")} />
          : <div className="min-h-80 rounded-[10px] border border-line p-4">{body.trim() ? <NoteMarkdown body={body} links={links} /> : <p className="text-sm text-muted">{t("emptyPreview")}</p>}</div>}
      </div>
      <p className="text-xs text-muted">{t("privacy")}</p>
      <Button disabled={pending}>{pending && <Loader2 className="size-4 animate-spin" />}{t("save")}</Button>
    </form>
  );
}
