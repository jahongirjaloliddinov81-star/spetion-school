import { getLocale, getTranslations } from "next-intl/server";
import { Card } from "@/components/ui";
import { ChildSwitcher } from "@/components/portal/ChildSwitcher";
import { PrintButton } from "@/app/portal/study-notes/[id]/PrintButton";
import { className, fmtDate, pick, schoolToday } from "@/lib/format";
import { getStudentClass, getSubjects } from "@/lib/queries";
import { resolveStudent } from "@/lib/session";
import type { L10n } from "@/lib/types";

export const metadata = { title: "Student report" };

/** Printable academic report (use the browser's "Save as PDF"). */
export default async function StudentReport({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const t = await getTranslations();
  const locale = await getLocale();
  const ctx = await resolveStudent(sp.child);
  const [klass, subjects, { data: profile }, { data: avgs }, { data: standing }, { data: att }, { data: ach }] = await Promise.all([
    getStudentClass(ctx.supabase, ctx.studentId), getSubjects(ctx.supabase),
    ctx.supabase.from("profiles").select("full_name, student_code").eq("id", ctx.studentId).single(),
    ctx.supabase.rpc("subject_averages", { p_student: ctx.studentId }),
    ctx.supabase.rpc("student_standing", { p_student: ctx.studentId }),
    ctx.supabase.from("attendance_records").select("status").eq("student_id", ctx.studentId),
    ctx.supabase.from("student_achievements").select("awarded_on, achievement:achievements(name)").eq("student_id", ctx.studentId),
  ]);
  const subjectBy = new Map(subjects.map((x) => [x.id, x]));
  const rows = ((avgs ?? []) as { subject_id: string; average: number; marks: number }[]).sort((a, b) => pick(subjectBy.get(a.subject_id)?.name, locale).localeCompare(pick(subjectBy.get(b.subject_id)?.name, locale)));
  const overall = rows.length ? rows.reduce((s, r) => s + Number(r.average), 0) / rows.length : null;
  const a = (att ?? []) as { status: string }[];
  const count = (s: string) => a.filter((x) => x.status === s).length;
  const st = (standing?.[0] ?? null) as { rank_position: number | null; class_size: number } | null;
  return (
    <div className="mx-auto max-w-3xl">
      <div className="no-print"><ChildSwitcher items={ctx.children} current={ctx.studentId} /></div>
      <div className="no-print mb-4 flex justify-end"><PrintButton label={t("reports.print")} /></div>
      <Card className="!p-8 print:!p-0">
        <div className="flex items-start justify-between gap-4 border-b border-line pb-4">
          <div><p className="text-xs font-semibold uppercase tracking-wider text-primary">Spetion Private School</p>
            <h1 className="mt-1 text-2xl font-bold">{t("reports.title")}</h1>
            <p className="text-sm text-muted">{t("reports.generated", { date: fmtDate(schoolToday(), locale, { day: "numeric", month: "long", year: "numeric" }) })}</p></div>
          <div className="text-right text-sm"><p className="font-semibold">{profile?.full_name}</p><p className="text-muted">{profile?.student_code}</p><p className="text-muted">{klass ? className(klass) : ""}</p></div>
        </div>
        <div className="grid grid-cols-3 gap-4 py-4 text-center">
          <div><p className="text-xs text-muted">{t("dashboard.average")}</p><p className="text-2xl font-bold">{overall ? overall.toFixed(2) : "—"}</p></div>
          <div><p className="text-xs text-muted">{t("dashboard.position")}</p><p className="text-2xl font-bold">{st?.rank_position ? `${st.rank_position}/${st.class_size}` : "—"}</p></div>
          <div><p className="text-xs text-muted">{t("dashboard.attendance")}</p><p className="text-2xl font-bold">{a.length ? `${((100 * (count("present") + count("late"))) / a.length).toFixed(1)}%` : "—"}</p></div>
        </div>
        <table className="w-full text-sm">
          <thead className="border-y border-line text-left text-xs uppercase text-muted"><tr><th className="py-2">{t("journal.subject")}</th><th className="py-2">{t("reports.marks")}</th><th className="py-2 text-right">{t("dashboard.average")}</th></tr></thead>
          <tbody className="divide-y divide-line">{rows.map((r) => <tr key={r.subject_id}><td className="py-2">{pick(subjectBy.get(r.subject_id)?.name, locale)}</td><td className="py-2">{r.marks}</td><td className="py-2 text-right font-semibold tabular-nums">{Number(r.average).toFixed(2)}</td></tr>)}</tbody>
        </table>
        <p className="mt-4 text-sm"><b>{t("nav.attendance")}:</b> {["absent", "late", "excused", "sick"].map((s) => `${t(`attendanceStatus.${s}`)} ${count(s)}`).join(" · ")}</p>
        {(ach ?? []).length > 0 && <p className="mt-2 text-sm"><b>{t("nav.achievements")}:</b> {((ach ?? []) as unknown as { awarded_on: string; achievement: { name: L10n } }[]).map((x) => pick(x.achievement.name, locale)).join(", ")}</p>}
        <div className="mt-10 grid grid-cols-2 gap-8 text-sm text-muted"><p className="border-t border-line pt-2">{t("reports.supervisorSignature")}</p><p className="border-t border-line pt-2">{t("reports.directorSignature")}</p></div>
      </Card>
    </div>
  );
}
