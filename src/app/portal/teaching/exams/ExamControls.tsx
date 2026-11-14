"use client";
import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Loader2 } from "lucide-react";
import { Button, Input } from "@/components/ui";
import { closeExpired, markAnswer, publishExam, publishResults } from "@/app/portal/exams/actions";

export function ExamActions({ examId, status, hasQuestions, mode }: { examId: string; status: string; hasQuestions: boolean; mode: string }) {
  const t = useTranslations("examBuilder");
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const run = (fn: () => Promise<{ ok?: boolean; error?: string }>, ok: string) => start(async () => { const r = await fn(); setMsg(r.ok ? ok : r.error && /marking/.test(r.error) ? t("needMarking") : t("error.generic")); });
  return (
    <div className="flex flex-wrap items-center gap-2">
      {status === "draft" && <Button disabled={pending || (mode === "online" && !hasQuestions)} onClick={() => run(() => publishExam(examId), t("published"))}>{pending && <Loader2 className="size-4 animate-spin" />}{t("publish")}</Button>}
      {status === "published" && mode === "online" && <>
        <Button variant="secondary" disabled={pending} onClick={() => run(() => closeExpired(examId), t("closed"))}>{t("closeExpired")}</Button>
        <Button disabled={pending} onClick={() => run(() => publishResults(examId), t("resultsPublished"))}>{pending && <Loader2 className="size-4 animate-spin" />}{t("publishResults")}</Button>
      </>}
      {msg && <span role="status" className="text-sm text-muted">{msg}</span>}
    </div>
  );
}

export function MarkForm({ examId, attemptId, questionId, max, score, feedback }: { examId: string; attemptId: string; questionId: string; max: number; score: number | null; feedback: string | null }) {
  const t = useTranslations("examBuilder");
  const [s, setS] = useState(score === null ? "" : String(score));
  const [f, setF] = useState(feedback ?? "");
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2">
      <Input type="number" min={0} max={max} step={0.5} value={s} onChange={(e) => setS(e.target.value)} className="w-24" aria-label={t("score")} />
      <span className="text-sm text-muted">/ {max}</span>
      <Input value={f} onChange={(e) => setF(e.target.value)} placeholder={t("feedback")} className="min-w-48 flex-1" aria-label={t("feedback")} />
      <Button size="sm" disabled={pending || s === ""} onClick={() => start(async () => { const r = await markAnswer(attemptId, questionId, Number(s), f, examId); setMsg(r.ok ? t("saved") : t("error.generic")); })}>{t("saveMark")}</Button>
      {msg && <span className="text-xs text-muted" role="status">{msg}</span>}
    </div>
  );
}
