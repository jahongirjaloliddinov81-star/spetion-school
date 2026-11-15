import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { ArrowDownRight, ArrowRight, ArrowUpRight, BarChart3, ClipboardList, Download, GraduationCap, Medal, Trophy, UserCheck, Users } from "lucide-react";
import { Avatar, Card, CardHeader, EmptyState, PageHeader, StatCard } from "@/components/ui";
import { SubjectBars, TrendLine } from "@/components/portal/Charts";
import { className, fmtDate, pick } from "@/lib/format";
import { requireSession } from "@/lib/session";
import { cn } from "@/lib/cn";
import type { L10n } from "@/lib/types";

export const metadata = { title: "Classes" };

export type AnalyticsRow = {
  student_id: string; full_name: string; student_code: string | null; avatar_path: string | null;
  rank_position: number | null; overall: number | null; subjects: number;
  attendance_rate: number | null; present: number; absent: number; late: number; excused: number; lessons: number;
  assignments_done: number; assignments_total: number; trend: number | null;
};
const VIEWS = ["all", "top5", "top10", "lowest", "attHigh", "attLow"] as const;
type View = (typeof VIEWS)[number];

function applyView(rows: AnalyticsRow[], view: View) {
  const ranked = rows.filter((r) => r.overall !== null);
  const att = (r: AnalyticsRow) => r.attendance_rate ?? -1;
  switch (view) {
    case "top5": return ranked.filter((r) => (r.rank_position ?? 99) <= 5);
    case "top10": return ranked.filter((r) => (r.rank_position ?? 99) <= 10);
    case "lowest": return [...ranked].sort((a, b) => Number(a.overall) - Number(b.overall)).slice(0, 5);
    case "attHigh": return [...rows].filter((r) => r.lessons > 0).sort((a, b) => att(b) - att(a) || a.full_name.localeCompare(b.full_name));
    case "attLow": return [...rows].filter((r) => r.lessons > 0).sort((a, b) => att(a) - att(b) || a.full_name.localeCompare(b.full_name));
    default: return rows;
  }
}

export default async function ClassesPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const t = await getTranslations();
  const locale = await getLocale();
  const s = await requireSession(["director", "admin"]);
  const { data } = await s.supabase.from("classes").select("id, grade, letter, home_room, academic_years!inner(is_current), class_supervisors(teacher:profiles(full_name)), class_students(count)")
    .eq("academic_years.is_current", true).order("grade").order("letter");
  const classes = (data ?? []) as unknown as { id: string; grade: number; letter: string; home_room: string | null; class_supervisors: { teacher: { full_name: string } }[] | { teacher: { full_name: string } } | null; class_students: { count: number }[] }[];
  const selected = classes.find((c) => c.id === sp.class) ?? classes[0];
  const view: View = VIEWS.includes(sp.view as View) ? (sp.view as View) : "all";
  const [{ data: an }, { data: subj }, { data: monthly }] = selected
    ? await Promise.all([
        s.supabase.rpc("class_analytics", { p_class: selected.id }),
        s.supabase.rpc("class_subject_summary", { p_class: selected.id }),
        s.supabase.rpc("class_monthly_performance", { p_class: selected.id }),
      ])
    : [{ data: [] }, { data: [] }, { data: [] }];
  const rows = (an ?? []) as AnalyticsRow[];
  const shown = applyView(rows, view);
  const subjects = (subj ?? []) as { subject_id: string; code: string; name: L10n; color: string; average: number | null; marks: number; teacher_name: string | null }[];
  const months = (monthly ?? []) as { month: string; average: number; marks: number }[];
  const sup = (c: (typeof classes)[number]) => { const v = c.class_supervisors; const x = Array.isArray(v) ? v[0] : v; return x?.teacher.full_name ?? "—"; };

  const ranked = rows.filter((r) => r.overall !== null);
  const avg = ranked.length ? ranked.reduce((a, r) => a + Number(r.overall), 0) / ranked.length : null;
  const lessons = rows.reduce((a, r) => a + r.lessons, 0);
  const attRate = lessons ? (100 * rows.reduce((a, r) => a + r.present + r.late, 0)) / lessons : null;
  const hwTotal = rows.reduce((a, r) => a + r.assignments_total, 0);
  const hwRate = hwTotal ? (100 * rows.reduce((a, r) => a + r.assignments_done, 0)) / hwTotal : null;
  const podium = [2, 1, 3].map((p) => ranked.filter((r) => r.rank_position === p)).map((list, i) => ({ place: [2, 1, 3][i], list }));
  const qs = (o: Record<string, string>) => "?" + new URLSearchParams({ class: selected?.id ?? "", view, ...o }).toString();

  return (
    <div>
      <PageHeader title={t("ranking.title")} subtitle={t("ranking.subtitle")} />
      {classes.length === 0 ? <EmptyState icon={BarChart3} title={t("common.noData")} text={t("ranking.noClasses")} /> : (
        <div className="space-y-6">
          <nav aria-label={t("nav.classes")} className="flex flex-wrap gap-2">
            {classes.map((c) => (
              <a key={c.id} href={`?class=${c.id}`} aria-current={c.id === selected?.id ? "page" : undefined}
                className={cn("card card-hover flex items-center gap-3 !rounded-full !px-4 !py-2 text-sm", c.id === selected?.id && "!border-[#ef233c]/50 bg-primary-soft")}>
                <span className="font-display font-bold">{className(c)}</span>
                <span className="text-xs text-muted">{sup(c)} · {c.class_students[0]?.count ?? 0}</span>
              </a>
            ))}
          </nav>

          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatCard icon={Users} label={t("ranking.students")} value={rows.length} />
            <StatCard icon={GraduationCap} label={t("ranking.classAverage")} value={avg === null ? "—" : avg.toFixed(2)} hint={t("ranking.outOf5")} />
            <StatCard icon={UserCheck} label={t("ranking.attendance")} value={attRate === null ? "—" : `${attRate.toFixed(1)}%`} tone="success" />
            <StatCard icon={ClipboardList} label={t("ranking.homework")} value={hwRate === null ? "—" : `${hwRate.toFixed(0)}%`} tone="warning" />
          </div>

          {ranked.length >= 1 && (
            <Card className="relative overflow-hidden !p-6">
              <div className="pointer-events-none absolute inset-x-0 -top-24 mx-auto h-48 w-2/3 rounded-full bg-[#ef233c]/15 blur-3xl" aria-hidden />
              <CardHeader title={t("ranking.podium")} icon={Trophy} />
              <ol className="relative mx-auto grid max-w-3xl grid-cols-3 items-end gap-3" aria-label={t("ranking.podium")}>
                {podium.map(({ place, list }) => (
                  <li key={place} className="flex flex-col items-center text-center">
                    {list.length === 0 ? <span className="text-sm text-muted">—</span> : list.map((r) => (
                      <Link key={r.student_id} href={`/portal/school/students/${r.student_id}`} className="group mb-2 flex flex-col items-center">
                        <Avatar name={r.full_name} className={cn(place === 1 ? "size-16 text-lg ring-4 ring-[#ef233c]/40" : "size-12 text-sm")} />
                        <span className="mt-2 line-clamp-2 text-sm font-semibold group-hover:text-primary">{r.full_name}</span>
                        <span className="font-display text-lg font-bold tabular-nums text-primary">{Number(r.overall).toFixed(2)}</span>
                      </Link>
                    ))}
                    <div className={cn("flex w-full items-start justify-center rounded-t-2xl border border-b-0 border-line pt-3 font-display text-3xl font-bold",
                      place === 1 ? "h-32 bg-gradient-to-b from-[#ef233c]/35 to-transparent" : place === 2 ? "h-24 bg-gradient-to-b from-white/10 to-transparent" : "h-16 bg-gradient-to-b from-[#b45309]/25 to-transparent")}>
                      <Medal className={cn("mr-1 size-6", place === 1 ? "text-[#ef233c]" : place === 2 ? "text-zinc-300" : "text-amber-600")} aria-hidden />{place}
                    </div>
                  </li>
                ))}
              </ol>
            </Card>
          )}

          <Card className="!p-0">
            <div className="flex flex-wrap items-center gap-3 border-b border-line p-4">
              <div>
                <h2 className="font-semibold">{t("director.rankingOf", { klass: selected ? className(selected) : "" })}</h2>
                <p className="text-xs text-muted">{t("ranking.formula")}</p>
              </div>
              {selected && (
                <div className="ml-auto flex flex-wrap gap-2 text-sm">
                  <a href={`/portal/export/class?class=${selected.id}`} className="inline-flex items-center gap-1.5 rounded-full border border-line px-3 py-1.5 hover:border-primary"><Download className="size-4" />{t("ranking.exportClass")}</a>
                  <a href={`/portal/export/attendance?class=${selected.id}`} className="inline-flex items-center gap-1.5 rounded-full border border-line px-3 py-1.5 hover:border-primary"><Download className="size-4" />{t("reports.excelAttendance")}</a>
                </div>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5 border-b border-line p-3" role="tablist" aria-label={t("ranking.filter")}>
              {VIEWS.map((v) => (
                <a key={v} href={qs({ view: v })} role="tab" aria-selected={view === v}
                  className={cn("rounded-full border px-3 py-1 text-xs font-medium", view === v ? "border-[#ef233c]/60 bg-primary-soft text-primary" : "border-line text-muted hover:text-fg")}>{t(`ranking.view.${v}`)}</a>
              ))}
            </div>
            {shown.length === 0 ? <div className="p-6"><EmptyState icon={BarChart3} title={t("common.noData")} /></div> : (
              <div className="overflow-x-auto"><table className="w-full min-w-[46rem] text-sm">
                <thead className="bg-white/[0.02] text-left text-xs uppercase tracking-wider text-muted"><tr>
                  <th className="px-4 py-3">#</th><th className="px-4 py-3">{t("gradebook.student")}</th><th className="px-4 py-3">{t("dashboard.average")}</th>
                  <th className="px-4 py-3">{t("ranking.attendance")}</th><th className="px-4 py-3">{t("ranking.trend")}</th>
                  <th className="px-4 py-3">{t("ranking.homeworkDone")}</th><th className="px-4 py-3">{t("director.subjectsMarked")}</th><th className="px-2 py-3" /></tr></thead>
                <tbody className="divide-y divide-line">
                  {shown.map((r) => (
                    <tr key={r.student_id} className="hover:bg-white/[0.02]">
                      <td className="px-4 py-2.5"><span className={cn("inline-grid size-7 place-items-center rounded-full text-xs font-bold", (r.rank_position ?? 9) <= 3 ? "bg-[#ef233c] text-white" : "bg-white/5")}>{r.rank_position ?? "—"}</span></td>
                      <td className="px-4 py-2.5"><Link href={`/portal/school/students/${r.student_id}`} className="flex items-center gap-2.5 font-medium hover:text-primary"><Avatar name={r.full_name} className="size-8" />{r.full_name}</Link></td>
                      <td className="px-4 py-2.5 font-semibold tabular-nums">{r.overall === null ? "—" : Number(r.overall).toFixed(2)}</td>
                      <td className="px-4 py-2.5 tabular-nums"><span className={cn(r.attendance_rate !== null && r.attendance_rate < 90 && "text-warning-ink")}>{r.attendance_rate === null ? "—" : `${Number(r.attendance_rate).toFixed(1)}%`}</span></td>
                      <td className="px-4 py-2.5"><Trend value={r.trend} /></td>
                      <td className="px-4 py-2.5 tabular-nums">{r.assignments_done}/{r.assignments_total}</td>
                      <td className="px-4 py-2.5 tabular-nums">{r.subjects}</td>
                      <td className="px-2 py-2.5"><Link href={`/portal/school/students/${r.student_id}`} aria-label={t("ranking.openProfile", { name: r.full_name })} className="grid size-8 place-items-center rounded-full text-muted hover:bg-white/5 hover:text-fg"><ArrowRight className="size-4" /></Link></td>
                    </tr>
                  ))}
                </tbody>
              </table></div>
            )}
          </Card>

          <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
            <Card>
              <CardHeader title={t("ranking.subjects")} icon={BarChart3} />
              {subjects.some((x) => x.average !== null)
                ? <SubjectBars data={subjects.filter((x) => x.average !== null).map((x) => ({ name: pick(x.name, locale), value: Number(x.average), color: x.color }))} label={t("dashboard.average")} />
                : <EmptyState icon={BarChart3} title={t("common.noData")} />}
            </Card>
            <Card>
              <CardHeader title={t("ranking.monthly")} icon={GraduationCap} />
              {months.length ? <TrendLine data={months.map((m) => ({ label: fmtDate(m.month, locale, { month: "short" }), value: Number(m.average) }))} label={t("dashboard.average")} />
                : <EmptyState icon={GraduationCap} title={t("common.noData")} />}
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}

function Trend({ value }: { value: number | null }) {
  if (value === null || Math.abs(Number(value)) < 0.05) return <span className="text-muted">—</span>;
  const up = Number(value) > 0;
  return (
    <span className={cn("inline-flex items-center gap-0.5 text-xs font-semibold tabular-nums", up ? "text-success-ink" : "text-danger-ink")}>
      {up ? <ArrowUpRight className="size-3.5" aria-hidden /> : <ArrowDownRight className="size-3.5" aria-hidden />}{up ? "+" : ""}{Number(value).toFixed(2)}
    </span>
  );
}
