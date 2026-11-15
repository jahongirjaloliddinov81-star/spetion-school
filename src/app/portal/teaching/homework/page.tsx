import Link from "next/link";
import { DeleteButton } from "@/components/ui/DeleteButton";
import { getLocale, getTranslations } from "next-intl/server";
import { ClipboardList, Plus } from "lucide-react";
import { Badge, Card, EmptyState, LinkButton, PageHeader } from "@/components/ui";
import { className, fmtDateTime, pick } from "@/lib/format";
import { requireSession } from "@/lib/session";
import type { L10n } from "@/lib/types";

export const metadata = { title: "Homework" };

export default async function TeacherHomeworkList() {
  const t = await getTranslations();
  const locale = await getLocale();
  const s = await requireSession(["teacher"]);
  const { data } = await s.supabase.from("assignments")
    .select("id, title, due_at, klass:classes(grade, letter), subject:subjects(name), assignment_submissions(status)")
    .eq("teacher_id", s.profile.id).order("due_at", { ascending: false }).limit(60);
  const rows = (data ?? []) as unknown as { id: string; title: string; due_at: string; klass: { grade: number; letter: string }; subject: { name: L10n }; assignment_submissions: { status: string }[] }[];
  return (
    <div>
      <PageHeader title={t("nav.teacherHomework")} subtitle={t("teacher.homeworkSubtitle")} actions={<LinkButton href="/portal/teaching/homework/new"><Plus className="size-4" />{t("teacher.newHomework")}</LinkButton>} />
      {rows.length === 0 ? <EmptyState icon={ClipboardList} title={t("teacher.noHomework")} /> : (
        <ul className="grid gap-3 md:grid-cols-2">
          {rows.map((r) => {
            const toReview = r.assignment_submissions.filter((x) => x.status === "submitted").length;
            return (
              <li key={r.id} className="relative"><Link href={`/portal/teaching/homework/${r.id}`}><Card className="h-full hover:shadow-card">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-muted">{className(r.klass)} · {pick(r.subject.name, locale)}</p>
                    <p className="mt-0.5 font-semibold">{r.title}</p>
                    <p className="mt-2 text-xs text-muted">{t("homework.due")} {fmtDateTime(r.due_at, locale)}</p>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <Badge tone="primary">{t("teacher.submissions", { n: r.assignment_submissions.length })}</Badge>
                    {toReview > 0 && <Badge tone="warning">{t("teacher.toReviewN", { n: toReview })}</Badge>}
                  </div>
                </div>
              </Card></Link>
                <DeleteButton kind="assignment" id={r.id} name={r.title} warning={t("deleting.warn.assignment")} className="absolute bottom-2 right-2" /></li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
