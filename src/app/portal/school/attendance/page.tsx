import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { AlertTriangle, CalendarCheck, Clock3, Download, UserCheck, UserX } from "lucide-react";
import { Avatar, Card, CardHeader, EmptyState, PageHeader, StatCard } from "@/components/ui";
import { DailyStatusBars, RateLine } from "@/components/portal/Charts";
import { className, fmtDate } from "@/lib/format";
import { requireSession } from "@/lib/session";
import { cn } from "@/lib/cn";
import type { AnalyticsRow } from "../classes/page";

export const metadata = { title: "Attendance overview" };
const PERIODS = [30, 60, 90] as const;

/** Attendance analytics for leadership. Every figure is counted from the attendance records. */
export default async function AttendanceOverview({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const t = await getTranslations();
  const locale = await getLocale();
  const s = await requireSession(["director", "admin"]);
  const { data } = await s.supabase.from("classes").select("id, grade, letter, academic_years!inner(is_current)").eq("academic_years.is_current", true).order("grade").order("letter");
  const classes = (data ?? []) as { id: string; grade: number; letter: string }[];
  const selected = classes.find((c) => c.id === sp.class) ?? classes[0];
  const days = PERIODS.includes(Number(sp.days) as 30) ? Number(sp.days) : 30;
  const from = new Date(Date.now() - days * 864e5).toISOString().slice(0, 10);
  const [{ data: daily }, { data: an }] = selected
    ? await Promise.all([
        s.supabase.rpc("class_attendance_daily", { p_class: selected.id, p_from: from }),
        s.supabase.rpc("class_analytics", { p_class: selected.id, p_from: from }),
      ])
    : [{ data: [] }, { data: [] }];
  const d = (daily ?? []) as { day: string; present: number; absent: number; late: number; excused: number; total: number; rate: number }[];
  const rows = ((an ?? []) as AnalyticsRow[]).filter((r) => r.lessons > 0);
  const sum = (k: "present" | "absent" | "late" | "excused" | "total") => d.reduce((a, x) => a + x[k], 0);
  const total = sum("total");
  const rate = total ? (100 * (sum("present") + sum("late"))) / total : null;
  const ordered = [...rows].sort((a, b) => Number(b.attendance_rate) - Number(a.attendance_rate) || a.full_name.localeCompare(b.full_name));
  const attention = rows.filter((r) => Number(r.attendance_rate) < 90 || r.absent >= 12).sort((a, b) => Number(a.attendance_rate) - Number(b.attendance_rate));
  const label = (day: string) => fmtDate(day, locale, { day: "numeric", month: "short" });
  const q = (o: Record<string, string | number>) => "?" + new URLSearchParams({ class: selected?.id ?? "", days: String(days), ...Object.fromEntries(Object.entries(o).map(([k, v]) => [k, String(v)])) }).toString();

  return (
    <div className="space-y-6">
      <PageHeader title={t("attOverview.title")} subtitle={t("attOverview.subtitle")}
        actions={selected && <a href={`/portal/export/attendance?class=${selected.id}&from=${from}`} className="inline-flex items-center gap-1.5 rounded-full border border-line px-4 py-2 text-sm hover:border-primary"><Download className="size-4" />{t("reports.excelAttendance")}</a>} />
      {classes.length === 0 ? <EmptyState icon={CalendarCheck} title={t("common.noData")} text={t("ranking.noClasses")} /> : (<>
        <div className="flex flex-wrap items-center gap-2">
          {classes.map((c) => <a key={c.id} href={q({ class: c.id })} aria-current={c.id === selected?.id ? "page" : undefined}
            className={cn("rounded-full border px-3.5 py-1.5 text-sm font-semibold", c.id === selected?.id ? "border-[#ef233c]/60 bg-primary-soft text-primary" : "border-line hover:border-line-strong")}>{className(c)}</a>)}
          <span className="ml-auto flex gap-1.5" role="tablist" aria-label={t("attOverview.period")}>
            {PERIODS.map((p) => <a key={p} href={q({ days: p })} role="tab" aria-selected={days === p}
              className={cn("rounded-full border px-3 py-1 text-xs font-medium", days === p ? "border-[#ef233c]/60 bg-primary-soft text-primary" : "border-line text-muted")}>{t("attOverview.lastDays", { n: p })}</a>)}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <StatCard icon={UserCheck} label={t("attOverview.rate")} value={rate === null ? "—" : `${rate.toFixed(1)}%`} hint={t("attOverview.days", { n: d.length })} tone="success" />
          <StatCard icon={CalendarCheck} label={t("attendanceStatus.present")} value={sum("present")} hint={t("attOverview.lessonRecords")} />
          <StatCard icon={UserX} label={t("attendanceStatus.absent")} value={sum("absent")} hint={t("attOverview.excusedN", { n: sum("excused") })} tone="danger" />
          <StatCard icon={Clock3} label={t("attendanceStatus.late")} value={sum("late")} tone="warning" />
        </div>
        {d.length === 0 ? <EmptyState icon={CalendarCheck} title={t("common.noData")} /> : (<>
          <div className="grid gap-4 lg:grid-cols-2">
            <Card><CardHeader title={t("attOverview.trend")} icon={UserCheck} /><RateLine data={d.map((x) => ({ label: label(x.day), value: Number(x.rate) }))} label={t("attOverview.rate")} /></Card>
            <Card><CardHeader title={t("attOverview.daily")} icon={CalendarCheck} />
              <DailyStatusBars data={d.map((x) => ({ label: label(x.day), present: x.present, late: x.late, excused: x.excused, absent: x.absent }))}
                labels={{ present: t("attendanceStatus.present"), late: t("attendanceStatus.late"), excused: t("attendanceStatus.excused"), absent: t("attendanceStatus.absent") }} /></Card>
          </div>
          <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
            <Card className="!p-0">
              <div className="border-b border-line p-4"><h2 className="font-semibold">{t("attOverview.ranking")}</h2><p className="text-xs text-muted">{t("attOverview.formula")}</p></div>
              <div className="overflow-x-auto"><table className="w-full min-w-[34rem] text-sm">
                <thead className="bg-white/[0.02] text-left text-xs uppercase tracking-wider text-muted"><tr><th className="px-4 py-2.5">#</th><th className="px-4 py-2.5">{t("gradebook.student")}</th>
                  <th className="px-4 py-2.5">{t("attOverview.rate")}</th><th className="px-4 py-2.5">{t("attendanceStatus.absent")}</th><th className="px-4 py-2.5">{t("attendanceStatus.late")}</th><th className="px-4 py-2.5">{t("attendanceStatus.excused")}</th></tr></thead>
                <tbody className="divide-y divide-line">{ordered.map((r, i) => (
                  <tr key={r.student_id} className="hover:bg-white/[0.02]">
                    <td className="px-4 py-2 text-muted tabular-nums">{i + 1}</td>
                    <td className="px-4 py-2"><Link href={`/portal/school/students/${r.student_id}`} className="flex items-center gap-2.5 font-medium hover:text-primary"><Avatar name={r.full_name} className="size-7 text-[0.65rem]" />{r.full_name}</Link></td>
                    <td className="px-4 py-2"><div className="flex items-center gap-2"><span className="h-1.5 w-20 overflow-hidden rounded-full bg-white/10"><span className={cn("block h-full rounded-full", Number(r.attendance_rate) >= 95 ? "bg-success" : Number(r.attendance_rate) >= 90 ? "bg-warning" : "bg-[#ef233c]")} style={{ width: `${r.attendance_rate}%` }} /></span><span className="tabular-nums">{Number(r.attendance_rate).toFixed(1)}%</span></div></td>
                    <td className="px-4 py-2 tabular-nums">{r.absent}</td><td className="px-4 py-2 tabular-nums">{r.late}</td><td className="px-4 py-2 tabular-nums">{r.excused}</td>
                  </tr>))}</tbody>
              </table></div>
            </Card>
            <Card>
              <CardHeader title={t("attOverview.attention")} icon={AlertTriangle} />
              <p className="mb-3 text-xs text-muted">{t("attOverview.attentionRule")}</p>
              {attention.length === 0 ? <p className="text-sm text-success-ink">{t("attOverview.noneAttention")}</p> : (
                <ul className="space-y-2">{attention.map((r) => (
                  <li key={r.student_id}><Link href={`/portal/school/students/${r.student_id}`} className="flex items-center gap-3 rounded-xl border border-line p-3 hover:border-[#ef233c]/50">
                    <Avatar name={r.full_name} className="size-8" />
                    <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{r.full_name}</span>
                      <span className="text-xs text-muted">{t("ranking.absences", { n: r.absent, late: r.late })}</span></span>
                    <span className="font-display text-lg font-bold tabular-nums text-danger-ink">{Number(r.attendance_rate).toFixed(0)}%</span>
                  </Link></li>))}</ul>
              )}
            </Card>
          </div>
        </>)}
      </>)}
    </div>
  );
}
