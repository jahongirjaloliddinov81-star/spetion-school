import { getLocale, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/ui";
import { className, pick, schoolToday } from "@/lib/format";
import { requireSession } from "@/lib/session";
import type { L10n } from "@/lib/types";
import { ExamForm } from "./ExamForm";

export const metadata = { title: "New exam" };

export default async function NewExamPage() {
  const t = await getTranslations();
  const locale = await getLocale();
  const s = await requireSession(["teacher"]);
  const { data } = await s.supabase.from("teacher_assignments").select("class_id, subject_id, klass:classes(grade, letter), subject:subjects(name)").eq("teacher_id", s.profile.id);
  const options = ((data ?? []) as unknown as { class_id: string; subject_id: string; klass: { grade: number; letter: string }; subject: { name: L10n } }[])
    .sort((a, b) => a.klass.grade - b.klass.grade || a.klass.letter.localeCompare(b.klass.letter))
    .map((p) => ({ value: `${p.class_id}:${p.subject_id}`, label: `${className(p.klass)} · ${pick(p.subject.name, locale)}` }));
  const d = new Date(`${schoolToday()}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + 1);
  const day = d.toISOString().slice(0, 10);
  return (
    <div>
      <PageHeader title={t("exams.new")} subtitle={t("examBuilder.newSubtitle")} />
      <ExamForm options={options} defaults={{ opens: `${day}T08:55`, closes: `${day}T09:40` }} />
    </div>
  );
}
