import { getLocale, getTranslations } from "next-intl/server";
import { UserCheck } from "lucide-react";
import { Badge, Card, EmptyState, PageHeader, StatCard, type Tone } from "@/components/ui";
import { ChildSwitcher } from "@/components/portal/ChildSwitcher";
import { fmtDate, pick } from "@/lib/format";
import { resolveStudent } from "@/lib/session";
import type { AttendanceStatus, L10n } from "@/lib/types";

export const metadata = { title: "Attendance" };
const tone: Record<AttendanceStatus, Tone> = { present: "success", late: "warning", absent: "danger", excused: "primary", sick: "neutral" };

export default async function AttendancePage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const t = await getTranslations();
  const locale = await getLocale();
  const ctx = await resolveStudent(sp.child);
  const { data } = await ctx.supabase.from("attendance_records")
    .select("status, note, session:attendance_sessions!inner(held_on, entry:timetable_entries(period, subject:subjects(name)))")
    .eq("student_id", ctx.studentId);
  const rows = ((data ?? []) as unknown as { status: AttendanceStatus; note: string | null; session: { held_on: string; entry: { period: number; subject: { name: L10n } } } }[])
    .sort((a, b) => b.session.held_on.localeCompare(a.session.held_on) || b.session.entry.period - a.session.entry.period);
  const count = (s: AttendanceStatus) => rows.filter((r) => r.status === s).length;
  const rate = rows.length ? (100 * (count("present") + count("late"))) / rows.length : null;
  const issues = rows.filter((r) => r.status !== "present");

  return (
    <div>
      <ChildSwitcher items={ctx.children} current={ctx.studentId} />
      <PageHeader title={t("nav.attendance")} subtitle={t("attendance.subtitle")} />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard icon={UserCheck} label={t("dashboard.attendance")} value={rate !== null ? `${rate.toFixed(1)}%` : "—"} tone="success" />
        <StatCard icon={UserCheck} label={t("attendanceStatus.absent")} value={count("absent")} tone="danger" />
        <StatCard icon={UserCheck} label={t("attendanceStatus.late")} value={count("late")} tone="warning" />
        <StatCard icon={UserCheck} label={t("attendanceStatus.excused")} value={count("excused") + count("sick")} tone="primary" />
      </div>
      <Card>
        <h2 className="mb-3 font-semibold">{t("attendance.exceptions")}</h2>
        {issues.length === 0 ? <EmptyState icon={UserCheck} title={t("attendance.perfect")} /> : (
          <ul className="divide-y divide-line">
            {issues.map((r, i) => (
              <li key={i} className="row-y flex flex-wrap items-center gap-3 text-sm">
                <Badge tone={tone[r.status]}>{t(`attendanceStatus.${r.status}`)}</Badge>
                <span className="font-medium">{pick(r.session.entry.subject.name, locale)}</span>
                <span className="text-muted">{t("timetable.period", { n: r.session.entry.period })}</span>
                {r.note && <span className="text-muted">· {r.note}</span>}
                <span className="ml-auto text-muted">{fmtDate(r.session.held_on, locale, { weekday: "short", day: "numeric", month: "short" })}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
