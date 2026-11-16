import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { CalendarClock, Download, MessageSquareText, UserRound } from "lucide-react";
import { Alert, Badge, Card, CardHeader, MarkChip, PageHeader } from "@/components/ui";
import { fmtDateTime, markTone, pick } from "@/lib/format";
import { resolveStudent } from "@/lib/session";
import type { L10n } from "@/lib/types";
import { SubmitForm } from "../SubmitForm";

export const metadata = { title: "Homework" };

export default async function HomeworkDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { id } = await params;
  const sp = await searchParams;
  const t = await getTranslations();
  const locale = await getLocale();
  const ctx = await resolveStudent(sp.child);
  const { data: a } = await ctx.supabase.from("assignments")
    .select("id, title, instructions, due_at, max_score, allow_resubmit, class_id, subject:subjects(name, color), teacher:profiles!assignments_teacher_id_fkey(full_name), assignment_attachments(id, storage_path, file_name)")
    .eq("id", id).maybeSingle();
  if (!a) notFound();
  const as = a as unknown as { id: string; title: string; instructions: string; due_at: string; max_score: number; allow_resubmit: boolean; class_id: string;
    subject: { name: L10n; color: string }; teacher: { full_name: string } | null; assignment_attachments: { id: string; storage_path: string; file_name: string }[] };
  const { data: sub } = await ctx.supabase.from("assignment_submissions").select("body, file_paths, status, score, feedback, submitted_at, graded_at")
    .eq("assignment_id", id).eq("student_id", ctx.studentId).maybeSingle();
  const attachments = await Promise.all(as.assignment_attachments.map(async (f) => {
    const { data } = await ctx.supabase.storage.from("teacher-resources").createSignedUrl(f.storage_path, 300, { download: f.file_name });
    return { ...f, url: data?.signedUrl };
  }));
  const ownFiles = await Promise.all(((sub?.file_paths ?? []) as string[]).map(async (p) => {
    const { data } = await ctx.supabase.storage.from("student-uploads").createSignedUrl(p, 300);
    return { path: p, url: data?.signedUrl, name: p.split("/").pop()?.replace(/^\d+-/, "") };
  }));
  const isStudent = ctx.profile.role === "student";
  const locked = !isStudent || (sub?.status === "graded" && !as.allow_resubmit);
  const overdue = new Date(as.due_at).getTime() < Date.now();

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title={as.title} subtitle={pick(as.subject.name, locale)} actions={sub ? <Badge tone={sub.status === "graded" ? "success" : sub.status === "needs_correction" ? "danger" : "primary"}>{t(`submissionStatus.${sub.status}`)}</Badge> : undefined} />
      <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
        <div className="space-y-4">
          <Card>
            <CardHeader title={t("homework.instructions")} />
            <p className="whitespace-pre-wrap text-sm leading-relaxed">{as.instructions || "—"}</p>
            {attachments.length > 0 && (
              <ul className="mt-4 space-y-1.5">
                {attachments.map((f) => <li key={f.id}><a href={f.url} className="inline-flex items-center gap-2 text-sm text-primary hover:underline"><Download className="size-4" />{f.file_name}</a></li>)}
              </ul>
            )}
          </Card>
          <Card>
            <CardHeader title={isStudent ? t("homework.yourSubmission") : t("homework.childSubmission")} />
            {overdue && !sub && <div className="mb-3"><Alert tone="warning">{t("homework.overdueNote")}</Alert></div>}
            {isStudent ? (
              <SubmitForm assignmentId={as.id} userId={ctx.profile.id} initialBody={sub?.body ?? ""} initialFiles={(sub?.file_paths ?? []) as string[]} locked={locked} />
            ) : sub ? (
              <div className="space-y-2 text-sm"><p className="whitespace-pre-wrap">{sub.body || "—"}</p></div>
            ) : <p className="text-sm text-muted">{t("homework.notSubmitted")}</p>}
            {ownFiles.length > 0 && !isStudent && (
              <ul className="mt-3 space-y-1">{ownFiles.map((f) => <li key={f.path}><a href={f.url} className="text-sm text-primary hover:underline">{f.name}</a></li>)}</ul>
            )}
          </Card>
        </div>
        <div className="space-y-4">
          <Card className="space-y-3 text-sm">
            <p className="flex items-center gap-2"><CalendarClock className="size-4 text-muted" />{t("homework.due")} <b>{fmtDateTime(as.due_at, locale)}</b></p>
            <p className="flex items-center gap-2"><UserRound className="size-4 text-muted" />{as.teacher?.full_name}</p>
            <p className="text-muted">{t("homework.maxScore", { n: Number(as.max_score) })} · {as.allow_resubmit ? t("homework.resubmitAllowed") : t("homework.resubmitNotAllowed")}</p>
            {sub?.submitted_at && <p className="text-muted">{t("homework.submittedAt", { date: fmtDateTime(sub.submitted_at, locale) })}</p>}
          </Card>
          {sub && (sub.status === "graded" || sub.feedback) && (
            <Card>
              <CardHeader title={t("homework.feedback")} icon={MessageSquareText} />
              {sub.score !== null && <div className="mb-3 flex items-center gap-3"><MarkChip score={Number(sub.score)} max={Number(as.max_score)} tone={markTone(Number(sub.score), Number(as.max_score))} /><span className="text-sm text-muted">/ {Number(as.max_score)}</span></div>}
              {sub.feedback && <p className="whitespace-pre-wrap text-sm">{sub.feedback}</p>}
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
