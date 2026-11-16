import Link from "next/link";
import { DeleteButton } from "@/components/ui/DeleteButton";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { Badge, Card, CardHeader, PageHeader } from "@/components/ui";
import { className, fmtDateTime, pick } from "@/lib/format";
import { requireSession } from "@/lib/session";
import { cn } from "@/lib/cn";
import type { L10n } from "@/lib/types";
import { emptyDraft, type Draft, type QType } from "@/lib/exam-draft";
import { QuestionBuilder } from "../QuestionBuilder";
import { ExamActions, MarkForm } from "../ExamControls";

export const metadata = { title: "Exam" };

type Q = { id: string; type: QType; prompt: string; points: number; options: unknown; position: number };

function toDraft(q: Q, key: Record<string, unknown> | undefined): Draft {
  const d = { ...emptyDraft(q.type), prompt: q.prompt, points: Number(q.points) };
  const k = key ?? {};
  if (q.type === "single" || q.type === "multiple") {
    const opts = q.options as { id: string; text: string }[];
    const correct = q.type === "single" ? [k.choice] : ((k.choices as string[]) ?? []);
    d.choices = opts.map((o) => ({ text: o.text, correct: correct.includes(o.id) }));
  }
  if (q.type === "true_false") d.tf = k.value !== false;
  if (q.type === "numeric") { d.numeric = String(k.value ?? ""); d.tolerance = String(k.tolerance ?? 0); }
  if (q.type === "short") d.accepted = ((k.accepted as string[]) ?? []).join("\n");
  if (q.type === "fill_blank") d.blanks = ((k.blanks as string[][]) ?? []).map((b) => b.join(" | "));
  if (q.type === "matching") {
    const o = q.options as { left: { id: string; text: string }[]; right: { id: string; text: string }[] };
    const pairs = (k.pairs as Record<string, string>) ?? {};
    d.pairs = o.left.map((l) => ({ left: l.text, right: o.right.find((r) => r.id === pairs[l.id])?.text ?? "" }));
    const used = new Set(Object.values(pairs));
    d.extraRight = o.right.filter((r) => !used.has(r.id)).map((r) => r.text).join("; ");
  }
  return d;
}

export default async function TeacherExam({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { id } = await params;
  const sp = await searchParams;
  const t = await getTranslations();
  const locale = await getLocale();
  const s = await requireSession(["teacher"]);
  const { data } = await s.supabase.from("exams").select("id, title, mode, status, opens_at, closes_at, duration_minutes, is_practice, class_id, klass:classes(grade, letter), subject:subjects(name)").eq("id", id).eq("teacher_id", s.profile.id).maybeSingle();
  if (!data) notFound();
  const e = data as unknown as { id: string; title: string; mode: string; status: string; opens_at: string; closes_at: string; duration_minutes: number; is_practice: boolean; class_id: string; klass: { grade: number; letter: string }; subject: { name: L10n } };
  const tab = sp.tab === "results" ? "results" : "questions";
  const { data: qs } = await s.supabase.from("exam_questions").select("id, type, prompt, points, options, position").eq("exam_id", id).order("position");
  const questions = (qs ?? []) as Q[];

  let content: React.ReactNode;
  if (tab === "questions") {
    const { data: keys } = questions.length ? await s.supabase.from("exam_answer_keys").select("question_id, answer").in("question_id", questions.map((q) => q.id)) : { data: [] };
    const keyBy = new Map(((keys ?? []) as { question_id: string; answer: Record<string, unknown> }[]).map((k) => [k.question_id, k.answer]));
    content = e.mode === "pdf" ? <Card><p className="text-sm text-muted">{t("examBuilder.pdfNote")}</p></Card>
      : <QuestionBuilder examId={id} locked={e.status !== "draft"} initial={questions.map((q) => toDraft(q, keyBy.get(q.id)))} />;
  } else {
    const [{ data: attempts }, { data: roster }] = await Promise.all([
      s.supabase.from("exam_attempts").select("id, student_id, status, score, max_score, submitted_at, auto_submitted, student:profiles!exam_attempts_student_id_fkey(full_name)").eq("exam_id", id),
      s.supabase.from("class_students").select("student:profiles(id, full_name)").eq("class_id", e.class_id),
    ]);
    const att = (attempts ?? []) as unknown as { id: string; student_id: string; status: string; score: number | null; max_score: number | null; submitted_at: string | null; auto_submitted: boolean; student: { full_name: string } }[];
    const longQs = questions.filter((q) => q.type === "long");
    const { data: longAns } = longQs.length && att.length ? await s.supabase.from("exam_answers").select("attempt_id, question_id, response, teacher_score, feedback").in("question_id", longQs.map((q) => q.id)) : { data: [] };
    const longBy = new Map<string, { question_id: string; response: unknown; teacher_score: number | null; feedback: string | null }[]>();
    for (const a of (longAns ?? []) as { attempt_id: string; question_id: string; response: unknown; teacher_score: number | null; feedback: string | null }[]) longBy.set(a.attempt_id, [...(longBy.get(a.attempt_id) ?? []), a]);
    const notStarted = ((roster ?? []) as unknown as { student: { id: string; full_name: string } }[]).map((r) => r.student).filter((st) => !att.some((a) => a.student_id === st.id));
    content = (
      <div className="grid gap-4 lg:grid-cols-[1fr_16rem]">
        <ul className="space-y-3">
          {att.length === 0 && <Card><p className="text-sm text-muted">{t("examBuilder.noAttempts")}</p></Card>}
          {att.sort((a, b) => a.student.full_name.localeCompare(b.student.full_name)).map((a) => (
            <li key={a.id}><Card>
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-semibold">{a.student.full_name}</p>
                <Badge tone={a.status === "graded" ? "success" : a.status === "submitted" ? "warning" : "primary"}>{t(`examBuilder.attempt.${a.status}`)}</Badge>
                {a.auto_submitted && <Badge>{t("exams.autoSubmitted")}</Badge>}
                <span className="ml-auto font-semibold tabular-nums">{a.score != null ? `${Number(a.score)}/${Number(a.max_score)}` : "—"}</span>
              </div>
              {(longBy.get(a.id) ?? []).map((ans) => {
                const q = longQs.find((x) => x.id === ans.question_id)!;
                return (
                  <div key={ans.question_id} className="mt-3 border-t border-line pt-3">
                    <p className="text-xs text-muted">{t("exams.questionN", { n: q.position })}: {q.prompt.slice(0, 120)}</p>
                    <p className="mt-1 whitespace-pre-wrap rounded-lg bg-surface-2 p-2 text-sm">{typeof ans.response === "string" && ans.response ? ans.response : "—"}</p>
                    {a.status !== "in_progress" && <MarkForm examId={id} attemptId={a.id} questionId={q.id} max={Number(q.points)} score={ans.teacher_score === null ? null : Number(ans.teacher_score)} feedback={ans.feedback} />}
                  </div>
                );
              })}
            </Card></li>
          ))}
        </ul>
        <Card className="h-fit"><CardHeader title={t("examBuilder.notStarted", { n: notStarted.length })} /><ul className="space-y-1 text-sm">{notStarted.map((n) => <li key={n.id}>{n.full_name}</li>)}</ul></Card>
      </div>
    );
  }
  return (
    <div>
      <PageHeader title={e.title} subtitle={`${className(e.klass)} · ${pick(e.subject.name, locale)} · ${fmtDateTime(e.opens_at, locale)} – ${fmtDateTime(e.closes_at, locale)}`}
        actions={<><Badge tone={e.status === "draft" ? "neutral" : "success"}>{t(`exams.state.${e.status === "draft" ? "draft" : e.status === "published" ? "open" : "results"}`)}</Badge>{e.is_practice && <Badge>{t("exams.practice")}</Badge>}<DeleteButton kind="exam" id={e.id} name={e.title} warning={t("deleting.warn.exam")} look="pill" redirectTo="/portal/exams" /></>} />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <nav className="flex gap-1 rounded-xl bg-surface-2 p-1" aria-label={t("examBuilder.tabs")}>
          {(["questions", "results"] as const).map((x) => <Link key={x} href={`?tab=${x}`} className={cn("rounded-lg px-4 py-1.5 text-sm font-medium", tab === x ? "bg-surface shadow-sm" : "text-muted")}>{t(`examBuilder.tab.${x}`)}</Link>)}
        </nav>
        <div className="ml-auto"><ExamActions examId={id} status={e.status} hasQuestions={questions.length > 0} mode={e.mode} /></div>
      </div>
      {content}
    </div>
  );
}
