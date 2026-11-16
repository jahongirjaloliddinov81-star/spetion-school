import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { Clock, Download, FileText } from "lucide-react";
import { Alert, Badge, Card, CardHeader, PageHeader } from "@/components/ui";
import { fmtDateTime, pick } from "@/lib/format";
import { resolveStudent } from "@/lib/session";
import type { L10n } from "@/lib/types";
import type { QuestionData } from "@/components/exam/Question";
import { ExamRunner } from "../ExamRunner";
import { StartButton } from "./StartButton";
import { ReviewList } from "./ReviewList";

export const metadata = { title: "Exam" };

export default async function ExamPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { id } = await params;
  const sp = await searchParams;
  const t = await getTranslations();
  const locale = await getLocale();
  const ctx = await resolveStudent(sp.child);
  const { data } = await ctx.supabase.from("exams").select("id, title, instructions, mode, is_practice, opens_at, closes_at, duration_minutes, shuffle_options, status, pdf_path, class_id, subject:subjects(name), teacher:profiles!exams_teacher_id_fkey(full_name)").eq("id", id).maybeSingle();
  if (!data) notFound();
  const e = data as unknown as { id: string; title: string; instructions: string; mode: string; is_practice: boolean; opens_at: string; closes_at: string; duration_minutes: number; shuffle_options: boolean; status: string; pdf_path: string | null; subject: { name: L10n }; teacher: { full_name: string } };
  const isStudent = ctx.profile.role === "student";
  const { data: attempt } = await ctx.supabase.from("exam_attempts").select("id, status, deadline_at, submitted_at, auto_submitted, score, max_score, question_order").eq("exam_id", id).eq("student_id", ctx.studentId).maybeSingle();
  const now = Date.now();
  const open = now >= new Date(e.opens_at).getTime() && now <= new Date(e.closes_at).getTime();
  const pdfUrl = e.pdf_path ? (await ctx.supabase.storage.from("examination-files").createSignedUrl(e.pdf_path, 600)).data?.signedUrl : null;

  let body: React.ReactNode = null;
  if (e.mode === "pdf") {
    body = <Card><CardHeader title={t("exams.pdfTitle")} icon={FileText} />{pdfUrl ? <a href={pdfUrl} className="inline-flex items-center gap-2 text-primary hover:underline"><Download className="size-4" />{t("exams.download")}</a> : <p className="text-sm text-muted">{t("exams.noFile")}</p>}</Card>;
  } else if (attempt && attempt.status === "in_progress" && isStudent && new Date(attempt.deadline_at).getTime() + 30000 > now) {
    const { data: qs } = await ctx.supabase.from("exam_questions").select("id, type, prompt, points, options").eq("exam_id", id);
    const byId = new Map(((qs ?? []) as QuestionData[]).map((q) => [q.id, q]));
    const ordered = (attempt.question_order as string[]).map((x) => byId.get(x)).filter(Boolean) as QuestionData[];
    const { data: ans } = await ctx.supabase.from("exam_answers").select("question_id, response").eq("attempt_id", attempt.id);
    body = <ExamRunner examId={id} attemptId={attempt.id} deadline={attempt.deadline_at} shuffleOptions={e.shuffle_options} questions={ordered}
      initial={Object.fromEntries(((ans ?? []) as { question_id: string; response: unknown }[]).map((a) => [a.question_id, a.response]))} />;
  } else if (attempt && attempt.status === "in_progress") {
    body = <Card><p className="text-sm">{t("exams.timeUp")}</p>{isStudent && <div className="mt-3"><StartButton examId={id} resume /></div>}</Card>;
  } else if (attempt) {
    const results = e.status === "results_published";
    let review: React.ReactNode = null;
    if (results) {
      const [{ data: qs }, { data: ans }] = await Promise.all([
        ctx.supabase.from("exam_questions").select("id, type, prompt, points, options, position").eq("exam_id", id).order("position"),
        ctx.supabase.from("exam_answers").select("question_id, response, auto_score, teacher_score, feedback").eq("attempt_id", attempt.id),
      ]);
      review = <ReviewList questions={(qs ?? []) as QuestionData[]} answers={(ans ?? []) as { question_id: string; response: unknown; auto_score: number | null; teacher_score: number | null; feedback: string | null }[]} />;
    }
    body = (
      <div className="space-y-4">
        <Card>
          {results ? <p className="text-lg font-semibold">{t("exams.yourScore", { score: Number(attempt.score), max: Number(attempt.max_score) })}</p>
            : <p className="font-medium">{t("exams.submittedWait")}</p>}
          <p className="mt-1 text-sm text-muted">{t("exams.submittedAt", { date: fmtDateTime(attempt.submitted_at!, locale) })}{attempt.auto_submitted ? ` · ${t("exams.autoSubmitted")}` : ""}</p>
        </Card>
        {review}
      </div>
    );
  } else if (isStudent && open && e.status !== "draft") {
    body = <Card className="space-y-3"><p className="text-sm">{t("exams.beforeStart", { n: e.duration_minutes })}</p><StartButton examId={id} resume={false} /></Card>;
  } else {
    body = <Alert tone="neutral">{now < new Date(e.opens_at).getTime() ? t("exams.opensAt", { date: fmtDateTime(e.opens_at, locale) }) : t("exams.notTaken")}</Alert>;
  }

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={e.title} subtitle={`${pick(e.subject.name, locale)} · ${e.teacher.full_name}`} actions={e.is_practice ? <Badge>{t("exams.practice")}</Badge> : undefined} />
      <Card className="mb-4 space-y-2 text-sm">
        <p className="flex flex-wrap items-center gap-2"><Clock className="size-4 text-muted" />{fmtDateTime(e.opens_at, locale)} – {fmtDateTime(e.closes_at, locale)}{e.mode === "online" && ` · ${t("exams.minutes", { n: e.duration_minutes })}`}</p>
        {e.instructions && <p className="whitespace-pre-wrap text-muted">{e.instructions}</p>}
      </Card>
      {body}
    </div>
  );
}
