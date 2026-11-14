import { getLocale, getTranslations } from "next-intl/server";
import { BookOpenCheck } from "lucide-react";
import { EmptyState, PageHeader } from "@/components/ui";
import { className, fmtDate, pick, schoolToday } from "@/lib/format";
import { requireSession } from "@/lib/session";
import type { L10n } from "@/lib/types";
import { GradeGrid } from "./GradeGrid";
import { NewAssessment } from "./NewAssessment";

export const metadata = { title: "Gradebook" };

export default async function GradebookPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const t = await getTranslations();
  const locale = await getLocale();
  const s = await requireSession(["teacher"]);
  const { data: pairsRaw } = await s.supabase.from("teacher_assignments")
    .select("class_id, subject_id, klass:classes(grade, letter), subject:subjects(name)").eq("teacher_id", s.profile.id);
  const pairs = ((pairsRaw ?? []) as unknown as { class_id: string; subject_id: string; klass: { grade: number; letter: string }; subject: { name: L10n } }[])
    .sort((a, b) => a.klass.grade - b.klass.grade || a.klass.letter.localeCompare(b.klass.letter));
  if (pairs.length === 0) return <><PageHeader title={t("nav.gradebook")} /><EmptyState icon={BookOpenCheck} title={t("gradebook.noAssignments")} /></>;

  const def = s.prefs?.role_settings?.default_class_subject;
  const selected = pairs.find((p) => `${p.class_id}:${p.subject_id}` === (sp.cs ?? def)) ?? pairs[0];
  const [{ data: students }, { data: assessments }] = await Promise.all([
    s.supabase.from("class_students").select("student:profiles(id, full_name)").eq("class_id", selected.class_id),
    s.supabase.from("assessments").select("id, title, kind, held_on, max_score").eq("class_id", selected.class_id).eq("subject_id", selected.subject_id)
      .order("held_on", { ascending: false }).order("created_at", { ascending: false }).limit(Number(sp.cols ?? 10)),
  ]);
  const list = ((students ?? []) as unknown as { student: { id: string; full_name: string } }[]).map((r) => r.student).sort((a, b) => a.full_name.localeCompare(b.full_name));
  const cols = ((assessments ?? []) as { id: string; title: string; kind: string; held_on: string; max_score: number }[]).reverse()
    .map((a) => ({ ...a, label: fmtDate(a.held_on, locale) }));
  const { data: grades } = cols.length ? await s.supabase.from("grade_records").select("assessment_id, student_id, score").in("assessment_id", cols.map((c) => c.id)) : { data: [] };
  const initial = Object.fromEntries(((grades ?? []) as { assessment_id: string; student_id: string; score: number }[]).map((g) => [`${g.assessment_id}:${g.student_id}`, Number(g.score)]));

  return (
    <div>
      <PageHeader title={t("nav.gradebook")} subtitle={t("gradebook.subtitle")} />
      <div className="mb-4 flex flex-wrap items-start gap-3">
        <form className="flex flex-wrap gap-2">
          <select name="cs" defaultValue={`${selected.class_id}:${selected.subject_id}`} className="h-10 rounded-[10px] border border-line bg-surface px-3 text-sm" aria-label={t("gradebook.classSubject")}>
            {pairs.map((p) => <option key={`${p.class_id}:${p.subject_id}`} value={`${p.class_id}:${p.subject_id}`}>{className(p.klass)} · {pick(p.subject.name, locale)}</option>)}
          </select>
          <select name="cols" defaultValue={sp.cols ?? "10"} className="h-10 rounded-[10px] border border-line bg-surface px-3 text-sm" aria-label={t("gradebook.columns")}>
            {["5", "10", "20", "40"].map((n) => <option key={n} value={n}>{t("gradebook.lastN", { n })}</option>)}
          </select>
          <button className="h-10 rounded-[10px] border border-line bg-surface px-4 text-sm font-medium hover:bg-surface-2">{t("common.open")}</button>
        </form>
        <a href={`/portal/export/gradebook?cs=${selected.class_id}:${selected.subject_id}`} className="inline-flex h-10 items-center gap-2 rounded-[10px] border border-line bg-surface px-4 text-sm font-medium hover:bg-surface-2">{t("reports.excel")}</a>
        <div className="ml-auto"><NewAssessment classId={selected.class_id} subjectId={selected.subject_id} today={schoolToday()} /></div>
      </div>
      {cols.length === 0 ? <EmptyState icon={BookOpenCheck} title={t("gradebook.noColumns")} /> :
        <GradeGrid key={cols.map((c) => c.id).join(",")} students={list} assessments={cols} initial={initial} />}
    </div>
  );
}
