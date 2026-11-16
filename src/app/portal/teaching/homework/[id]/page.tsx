import { notFound } from "next/navigation";
import { DeleteButton } from "@/components/ui/DeleteButton";
import { getLocale, getTranslations } from "next-intl/server";
import { Paperclip } from "lucide-react";
import { Badge, Card, CardHeader, PageHeader } from "@/components/ui";
import { className, fmtDateTime, pick } from "@/lib/format";
import { requireSession } from "@/lib/session";
import type { L10n } from "@/lib/types";
import { GradeForm } from "./GradeForm";

export const metadata = { title: "Homework" };

export default async function ReviewHomework({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const t = await getTranslations();
  const locale = await getLocale();
  const s = await requireSession(["teacher"]);
  const { data: a } = await s.supabase.from("assignments").select("id, title, instructions, due_at, max_score, class_id, klass:classes(grade, letter), subject:subjects(name)").eq("id", id).eq("teacher_id", s.profile.id).maybeSingle();
  if (!a) notFound();
  const as = a as unknown as { id: string; title: string; instructions: string; due_at: string; max_score: number; class_id: string; klass: { grade: number; letter: string }; subject: { name: L10n } };
  const [{ data: subs }, { data: roster }] = await Promise.all([
    s.supabase.from("assignment_submissions").select("id, student_id, body, file_paths, status, score, feedback, submitted_at").eq("assignment_id", id),
    s.supabase.from("class_students").select("student:profiles(id, full_name)").eq("class_id", as.class_id),
  ]);
  const students = ((roster ?? []) as unknown as { student: { id: string; full_name: string } }[]).map((r) => r.student).sort((x, y) => x.full_name.localeCompare(y.full_name));
  const subRows = (subs ?? []) as { id: string; student_id: string; body: string; file_paths: string[]; status: string; score: number | null; feedback: string | null; submitted_at: string }[];
  const byStudent = new Map(subRows.map((r) => [r.student_id, r]));
  const signed = new Map<string, string>();
  await Promise.all(subRows.flatMap((r) => r.file_paths).map(async (p) => {
    const { data } = await s.supabase.storage.from("student-uploads").createSignedUrl(p, 600);
    if (data?.signedUrl) signed.set(p, data.signedUrl);
  }));
  const order = { submitted: 0, needs_correction: 1, graded: 2 } as Record<string, number>;
  const submitted = students.filter((st) => byStudent.has(st.id)).sort((x, y) => (order[byStudent.get(x.id)!.status] ?? 3) - (order[byStudent.get(y.id)!.status] ?? 3));
  const missing = students.filter((st) => !byStudent.has(st.id));

  return (
    <div>
      <PageHeader title={as.title} subtitle={`${className(as.klass)} · ${pick(as.subject.name, locale)} · ${t("homework.due")} ${fmtDateTime(as.due_at, locale)}`}
        actions={<><Badge tone="primary">{t("teacher.submittedOf", { n: submitted.length, total: students.length })}</Badge><DeleteButton kind="assignment" id={id} name={as.title} warning={t("deleting.warn.assignment")} look="pill" redirectTo="/portal/teaching/homework" /></>} />
      <div className="grid gap-4 lg:grid-cols-[1fr_18rem]">
        <ul className="space-y-3">
          {submitted.map((st) => {
            const r = byStudent.get(st.id)!;
            return (
              <li key={st.id}><Card>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-semibold">{st.full_name}</p>
                  <div className="flex items-center gap-2 text-xs text-muted">{fmtDateTime(r.submitted_at, locale)}
                    <Badge tone={r.status === "graded" ? "success" : r.status === "needs_correction" ? "danger" : "warning"}>{t(`submissionStatus.${r.status}`)}</Badge></div>
                </div>
                {r.body && <p className="mt-2 whitespace-pre-wrap text-sm">{r.body}</p>}
                {r.file_paths.length > 0 && (
                  <ul className="mt-2 flex flex-wrap gap-2">{r.file_paths.map((p) => (
                    <li key={p}><a href={signed.get(p)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-lg bg-surface-2 px-2 py-1 text-xs text-primary hover:underline"><Paperclip className="size-3.5" />{p.split("/").pop()?.replace(/^\d+-/, "")}</a></li>
                  ))}</ul>
                )}
                <GradeForm submissionId={r.id} maxScore={Number(as.max_score)} score={r.score === null ? null : Number(r.score)} feedback={r.feedback} />
              </Card></li>
            );
          })}
          {submitted.length === 0 && <Card><p className="text-sm text-muted">{t("teacher.noSubmissions")}</p></Card>}
        </ul>
        <Card className="h-fit">
          <CardHeader title={t("teacher.notSubmitted", { n: missing.length })} />
          <ul className="space-y-1 text-sm">{missing.map((m) => <li key={m.id}>{m.full_name}</li>)}</ul>
        </Card>
      </div>
    </div>
  );
}
