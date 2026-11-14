"use client";
import { useActionState, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import { Alert, Button, Field, Input, Select, Textarea } from "@/components/ui";
import { saveNote, type NoteState } from "./actions";

const TEMPLATE = `## Main idea\n\n## Important formulas\n$$ $$\n\n## Step-by-step example\n1. \n\n## Common mistakes\n| Mistake | Why it is wrong |\n|---|---|\n| | |\n\n## Memory tip\n\n## Practice\n1. \n\n*Answers:* \n\n## Exam tips\n`;

export function NoteEditor({ note, subjects, canReview, saved }: {
  note?: { id: string; subject_id: string; grade: number; locale: string; title: string; summary: string; content_md: string; ai_assisted: boolean; status: string };
  subjects: { id: string; label: string }[]; canReview: boolean; saved?: boolean;
}) {
  const t = useTranslations("noteEditor");
  const [state, action, pending] = useActionState<NoteState, FormData>(saveNote, {});
  const [content, setContent] = useState(note?.content_md ?? TEMPLATE);
  const [preview, setPreview] = useState(false);
  const intent = useRef<HTMLInputElement>(null);
  const pickIntent = (v: string) => () => { if (intent.current) intent.current.value = v; };
  return (
    <form action={action} className="grid gap-4 xl:grid-cols-[1fr_1fr]">
      <div className="card space-y-4">
        {(state.ok || saved) && <Alert tone="success">{t("saved")}</Alert>}
        {state.error && <Alert tone="danger">{t(`error.${state.error === "notReviewer" ? "notReviewer" : "generic"}`)}</Alert>}
        {note && <p className="text-sm text-muted">{t("status")}: <b>{t(`statusName.${note.status}`)}</b></p>}
        <input type="hidden" name="id" value={note?.id ?? ""} />
        <input type="hidden" name="intent" ref={intent} defaultValue="draft" />
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label={t("subject")} htmlFor="n-s"><Select id="n-s" name="subjectId" defaultValue={note?.subject_id}>{subjects.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</Select></Field>
          <Field label={t("grade")} htmlFor="n-g"><Select id="n-g" name="grade" defaultValue={note?.grade ?? 5}>{Array.from({ length: 11 }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}</Select></Field>
          <Field label={t("language")} htmlFor="n-l"><Select id="n-l" name="locale" defaultValue={note?.locale ?? "uz"}><option value="uz">O‘zbekcha</option><option value="ru">Русский</option><option value="en">English</option></Select></Field>
        </div>
        <Field label={t("title")} htmlFor="n-t"><Input id="n-t" name="title" defaultValue={note?.title} required minLength={2} maxLength={200} /></Field>
        <Field label={t("summary")} htmlFor="n-su"><Input id="n-su" name="summary" defaultValue={note?.summary} maxLength={600} /></Field>
        <Field label={t("content")} hint={t("contentHint")} htmlFor="n-c"><Textarea id="n-c" name="content" value={content} onChange={(e) => setContent(e.target.value)} className="min-h-[28rem] font-mono text-xs" maxLength={60000} /></Field>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="aiAssisted" defaultChecked={note?.ai_assisted} className="size-4" />{t("aiAssisted")}</label>
        <div className="flex flex-wrap gap-2">
          <Button onClick={pickIntent("draft")} variant="secondary" disabled={pending}>{t("saveDraft")}</Button>
          <Button onClick={pickIntent("in_review")} disabled={pending}>{t("submitReview")}</Button>
          {canReview && note && <Button onClick={pickIntent("published")} disabled={pending}>{t("publish")}</Button>}
          {canReview && note?.status === "published" && <Button onClick={pickIntent("archived")} variant="ghost" disabled={pending}>{t("archive")}</Button>}
          <Button type="button" variant="ghost" className="xl:hidden" onClick={() => setPreview((p) => !p)}>{t("preview")}</Button>
        </div>
        <p className="text-xs text-muted">{t("reviewRule")}</p>
      </div>
      <div className={`card ${preview ? "" : "hidden xl:block"}`}>
        <p className="mb-3 text-xs font-semibold uppercase text-muted">{t("preview")}</p>
        <div className="prose-spetion"><ReactMarkdown remarkPlugins={[remarkGfm, remarkMath]} rehypePlugins={[rehypeKatex]}>{content}</ReactMarkdown></div>
      </div>
    </form>
  );
}
