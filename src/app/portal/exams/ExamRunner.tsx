"use client";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { AlertTriangle, CheckCircle2, Clock, Loader2, Send } from "lucide-react";
import { Alert, Button, Card } from "@/components/ui";
import { cn } from "@/lib/cn";
import { formatDuration } from "@/lib/lesson-clock";
import { Prompt, QuestionInput, type Choice, type QuestionData } from "@/components/exam/Question";
import { saveAnswer, submitExam } from "./actions";

/** Deterministic shuffle per attempt (same order after a refresh). */
function seeded(seed: string) {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0) / 4294967296);
}

export function ExamRunner({ examId, attemptId, deadline, questions, initial, shuffleOptions }: {
  examId: string; attemptId: string; deadline: string; questions: QuestionData[]; initial: Record<string, unknown>; shuffleOptions: boolean;
}) {
  const t = useTranslations("exams");
  const router = useRouter();
  const [answers, setAnswers] = useState<Record<string, unknown>>(initial);
  const [saving, setSaving] = useState<Record<string, "saving" | "saved" | "error">>({});
  const [left, setLeft] = useState<number | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [pending, start] = useTransition();
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const submitted = useRef(false);

  const order = useMemo(() => (c: Choice[]) => {
    if (!shuffleOptions) return c;
    const r = seeded(attemptId + c.map((x) => x.id).join());
    return [...c].map((x) => [r(), x] as const).sort((a, b) => a[0] - b[0]).map(([, x]) => x);
  }, [attemptId, shuffleOptions]);

  const doSubmit = useCallback(() => {
    if (submitted.current) return;
    submitted.current = true;
    start(async () => {
      await Promise.all(Object.values(timers.current).map((x) => clearTimeout(x)));
      await submitExam(attemptId, examId);
      router.refresh();
    });
  }, [attemptId, examId, router]);

  useEffect(() => {
    const tick = () => {
      const s = Math.floor((new Date(deadline).getTime() - Date.now()) / 1000);
      setLeft(s);
      if (s <= 0) doSubmit();    // automatic submission when time is up
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [deadline, doSubmit]);

  const change = (qid: string, v: unknown) => {
    setAnswers((a) => ({ ...a, [qid]: v }));
    setSaving((s) => ({ ...s, [qid]: "saving" }));
    clearTimeout(timers.current[qid]);
    timers.current[qid] = setTimeout(async () => {            // autosave
      const r = await saveAnswer(attemptId, qid, v);
      setSaving((s) => ({ ...s, [qid]: r.ok ? "saved" : "error" }));
    }, 700);
  };
  const answered = questions.filter((q) => {
    const v = answers[q.id];
    return v !== undefined && v !== null && v !== "" && !(Array.isArray(v) && v.every((x) => !x)) && !(typeof v === "object" && !Array.isArray(v) && Object.keys(v as object).length === 0);
  }).length;
  const low = left !== null && left < 120;

  return (
    <div className="space-y-4">
      <div className={cn("glass sticky top-16 z-30 flex flex-wrap items-center gap-3 rounded-[var(--radius)] border border-line p-3 shadow-card", low && "border-danger")}>
        <span className={cn("flex items-center gap-2 font-display text-xl font-bold tabular-nums", low && "text-danger-ink")} role="timer" aria-live={low ? "polite" : "off"}>
          <Clock className="size-5" />{left === null ? "--:--" : formatDuration(left)}
        </span>
        <span className="text-sm text-muted">{t("answeredOf", { n: answered, total: questions.length })}</span>
        <Button className="ml-auto" onClick={() => setConfirm(true)} disabled={pending}><Send className="size-4" />{t("finish")}</Button>
      </div>
      {confirm && (
        <Alert tone="warning"><span className="flex flex-wrap items-center gap-3"><AlertTriangle className="size-4" />
          {answered < questions.length ? t("confirmUnanswered", { n: questions.length - answered }) : t("confirmSubmit")}
          <Button size="sm" onClick={doSubmit} disabled={pending}>{pending && <Loader2 className="size-3.5 animate-spin" />}{t("submitNow")}</Button>
          <Button size="sm" variant="secondary" onClick={() => setConfirm(false)}>{t("keepWorking")}</Button></span></Alert>
      )}
      <ol className="space-y-4">
        {questions.map((q, i) => (
          <li key={q.id}><Card>
            <div className="mb-3 flex items-start justify-between gap-3">
              <div className="min-w-0"><p className="text-xs font-semibold text-muted">{t("questionN", { n: i + 1 })} · {t("points", { n: Number(q.points) })}</p>
                <div className="mt-1 font-medium"><Prompt text={q.prompt} /></div></div>
              <span className="shrink-0 text-xs text-muted" aria-live="polite">
                {saving[q.id] === "saving" && <Loader2 className="size-4 animate-spin" />}
                {saving[q.id] === "saved" && <CheckCircle2 className="size-4 text-success-ink" aria-label={t("saved")} />}
                {saving[q.id] === "error" && <span className="text-danger-ink">{t("notSaved")}</span>}
              </span>
            </div>
            <QuestionInput q={q} value={answers[q.id]} onChange={(v) => change(q.id, v)} disabled={pending} order={order} />
          </Card></li>
        ))}
      </ol>
      <p className="text-xs text-muted">{t("integrityNote")}</p>
    </div>
  );
}
