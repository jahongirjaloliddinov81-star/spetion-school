import { getLocale, getTranslations } from "next-intl/server";
import { Trash2 } from "lucide-react";
import { Button, Card, CardHeader, EmptyState, PageHeader, Select } from "@/components/ui";
import { className, fmtDate, pick, schoolToday } from "@/lib/format";
import { getBells, getSubjects, getTimetable } from "@/lib/queries";
import { requireSession } from "@/lib/session";
import type { L10n } from "@/lib/types";
import { CalendarX2 } from "lucide-react";
import { Grid } from "./Grid";
import { addAssignment, removeAssignment } from "./actions";

export const metadata = { title: "Timetable editor" };

export default async function TimetableEditor({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const t = await getTranslations();
  const locale = await getLocale();
  const s = await requireSession(["admin"]);
  const { data: cls } = await s.supabase.from("classes").select("id, grade, letter, academic_years!inner(is_current)").eq("academic_years.is_current", true).order("grade").order("letter");
  const classes = (cls ?? []) as { id: string; grade: number; letter: string }[];
  const klass = classes.find((c) => c.id === sp.class) ?? classes[0];
  if (!klass) return <><PageHeader title={t("nav.timetableEditor")} /><EmptyState icon={CalendarX2} title={t("ttEditor.noClasses")} /></>;
  const [bells, subjects, entries, { data: teachers }, { data: assigns }] = await Promise.all([
    getBells(s.supabase), getSubjects(s.supabase), getTimetable(s.supabase, { classId: klass.id }, schoolToday()),
    s.supabase.from("profiles").select("id, full_name").eq("role", "teacher").eq("is_active", true).order("full_name"),
    s.supabase.from("teacher_assignments").select("id, teacher:profiles(full_name), subject:subjects(name)").eq("class_id", klass.id),
  ]);
  const initial = Object.fromEntries(entries.map((e) => [`${e.weekday}:${e.period}`, { subjectId: e.subject.id, teacherId: e.teacher?.id ?? "", room: e.room ?? "" }]));
  const days = Array.from({ length: 6 }, (_, i) => ({ n: i + 1, label: fmtDate(`2026-11-${16 + i}`, locale, { weekday: "long" }) }));
  const subjOpts = subjects.map((x) => ({ id: x.id, label: pick(x.name, locale) }));
  const teacherOpts = ((teachers ?? []) as { id: string; full_name: string }[]).map((x) => ({ id: x.id, label: x.full_name }));
  return (
    <div>
      <PageHeader title={t("nav.timetableEditor")} subtitle={t("ttEditor.subtitle")} />
      <form className="mb-4 flex gap-2"><Select name="class" defaultValue={klass.id} className="w-40" aria-label={t("ttEditor.class")}>{classes.map((c) => <option key={c.id} value={c.id}>{className(c)}</option>)}</Select>
        <button className="h-10 rounded-[10px] border border-line bg-surface px-4 text-sm font-medium">{t("common.open")}</button></form>
      {bells.length === 0 ? <EmptyState icon={CalendarX2} title={t("ttEditor.noBells")} /> :
        <Grid key={klass.id} classId={klass.id} periods={bells.map((b) => ({ period: b.period, label: `${b.starts_at.slice(0, 5)}–${b.ends_at.slice(0, 5)}` }))} days={days} initial={initial} subjects={subjOpts} teachers={teacherOpts} />}
      <Card className="mt-6"><CardHeader title={t("ttEditor.assignments", { klass: className(klass) })} />
        <p className="mb-3 text-xs text-muted">{t("ttEditor.assignmentsHint")}</p>
        <ul className="mb-3 divide-y divide-line">{((assigns ?? []) as unknown as { id: string; teacher: { full_name: string }; subject: { name: L10n } }[]).map((a) => (
          <li key={a.id} className="row-y flex items-center gap-2 text-sm"><span className="flex-1"><b>{pick(a.subject.name, locale)}</b> · {a.teacher.full_name}</span>
            <form action={removeAssignment.bind(null, a.id)}><Button bare className="text-muted hover:text-danger-ink" aria-label={t("ttEditor.remove")}><Trash2 className="size-4" /></Button></form></li>
        ))}</ul>
        {subjOpts.length === 0 || teacherOpts.length === 0 ? (
          <p className="rounded-xl border border-[#f59e0b]/40 bg-warning-soft px-4 py-3 text-sm">
            {subjOpts.length === 0 ? t("ttEditor.noSubjects") : t("ttEditor.noTeachers")}{" "}
            <a href={subjOpts.length === 0 ? "/portal/admin/school?tab=subjects" : "/portal/admin/users"} className="font-semibold text-primary hover:underline">{subjOpts.length === 0 ? t("ttEditor.goSubjects") : t("ttEditor.goUsers")}</a>
          </p>
        ) : (
        <form action={addAssignment.bind(null, klass.id)} className="flex flex-wrap gap-2">
          <Select name="subjectId" required className="w-48" aria-label={t("ttEditor.subject")}>{subjOpts.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</Select>
          <Select name="teacherId" required className="w-56" aria-label={t("ttEditor.teacher")}>{teacherOpts.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</Select>
          <Button variant="secondary">{t("ttEditor.addAssignment")}</Button></form>
        )}
      </Card>
    </div>
  );
}
