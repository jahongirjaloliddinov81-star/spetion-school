import { getLocale, getTranslations } from "next-intl/server";
import { GraduationCap, MessageSquareText, Trophy } from "lucide-react";
import { Badge, Card, CardHeader, EmptyState, MarkChip, PageHeader, StatCard } from "@/components/ui";
import { ChildSwitcher } from "@/components/portal/ChildSwitcher";
import { SubjectBars, TrendLine } from "@/components/portal/Charts";
import { fmtDate, markTone, pick } from "@/lib/format";
import { getMarks, getSubjects } from "@/lib/queries";
import { resolveStudent } from "@/lib/session";
import { cn } from "@/lib/cn";

export const metadata = { title: "Academic journal" };

export default async function JournalPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const t = await getTranslations();
  const locale = await getLocale();
  const ctx = await resolveStudent(sp.child);
  const [marks, subjects, averages, standing] = await Promise.all([
    getMarks(ctx.supabase, ctx.studentId),
    getSubjects(ctx.supabase),
    ctx.supabase.rpc("subject_averages", { p_student: ctx.studentId }),
    ctx.supabase.rpc("student_standing", { p_student: ctx.studentId }),
  ]);
  const subjectBy = new Map(subjects.map((s) => [s.id, s]));
  const filter = sp.subject;
  const shown = filter ? marks.filter((m) => m.assessment.subject_id === filter) : marks;
  const avgRows = ((averages.data ?? []) as { subject_id: string; average: number; marks: number }[])
    .sort((a, b) => pick(subjectBy.get(a.subject_id)?.name, locale).localeCompare(pick(subjectBy.get(b.subject_id)?.name, locale)));
  const overall = avgRows.length ? avgRows.reduce((s, r) => s + Number(r.average), 0) / avgRows.length : null;
  const st = (standing.data?.[0] ?? null) as { rank_position: number | null; class_size: number; visibility: string } | null;

  // weekly trend (last 6 weeks), on the 5-point scale
  const byWeek = new Map<string, number[]>();
  for (const m of marks) {
    const d = new Date(`${m.assessment.held_on}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
    const k = d.toISOString().slice(0, 10);
    byWeek.set(k, [...(byWeek.get(k) ?? []), (Number(m.score) / Number(m.assessment.max_score)) * 5]);
  }
  const trend = [...byWeek.entries()].sort(([a], [b]) => a.localeCompare(b)).slice(-6)
    .map(([k, v]) => ({ label: fmtDate(k, locale), value: v.reduce((s, x) => s + x, 0) / v.length }));
  const highlighted = sp.mark;

  return (
    <div>
      <ChildSwitcher items={ctx.children} current={ctx.studentId} />
      <PageHeader title={t("nav.journal")} subtitle={t("journal.subtitle")} actions={<a href={`/portal/reports/student${ctx.children.length ? `?child=${ctx.studentId}` : ""}`} className="inline-flex h-10 items-center rounded-[10px] border border-line bg-surface px-4 text-sm font-medium hover:bg-surface-2">{t("reports.open")}</a>} />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard icon={GraduationCap} label={t("dashboard.average")} value={overall ? overall.toFixed(2) : "—"} hint={t("dashboard.outOf5")} />
        <StatCard icon={Trophy} label={t("dashboard.position")} tone="success" value={st?.rank_position ? `${st.rank_position}/${st.class_size}` : "—"}
          hint={st?.visibility === "hidden" ? t("dashboard.rankHidden") : t("journal.rankFormula")} />
        <StatCard icon={GraduationCap} label={t("journal.totalMarks")} value={marks.length} tone="neutral" />
        <StatCard icon={MessageSquareText} label={t("journal.comments")} value={marks.filter((m) => m.comment).length} tone="warning" />
      </div>
      <div className="mb-6 grid gap-4 lg:grid-cols-2">
        <Card><CardHeader title={t("journal.bySubject")} />{avgRows.length ? <SubjectBars label={t("dashboard.average")}
          data={avgRows.map((r) => ({ name: pick(subjectBy.get(r.subject_id)?.name, locale), value: Number(r.average), color: subjectBy.get(r.subject_id)?.color ?? "var(--c-primary)" }))} /> : <EmptyState icon={GraduationCap} title={t("journal.empty")} />}</Card>
        <Card><CardHeader title={t("journal.trend")} />{trend.length > 1 ? <TrendLine data={trend} label={t("dashboard.average")} /> : <p className="py-10 text-center text-sm text-muted">{t("common.noData")}</p>}</Card>
      </div>
      <Card className="!p-0">
        <div className="flex flex-wrap gap-2 border-b border-line p-4">
          <a href="?" className={cn("rounded-full border px-3 py-1 text-xs font-medium", !filter ? "border-primary bg-primary-soft text-primary" : "border-line")}>{t("common.all")}</a>
          {avgRows.map((r) => (
            <a key={r.subject_id} href={`?subject=${r.subject_id}${ctx.children.length ? `&child=${ctx.studentId}` : ""}`}
              className={cn("rounded-full border px-3 py-1 text-xs font-medium", filter === r.subject_id ? "border-primary bg-primary-soft text-primary" : "border-line")}>
              {pick(subjectBy.get(r.subject_id)?.name, locale)} · {Number(r.average).toFixed(1)}
            </a>
          ))}
        </div>
        {shown.length === 0 ? <div className="p-6"><EmptyState icon={GraduationCap} title={t("journal.empty")} /></div> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-surface-2 text-left text-xs uppercase tracking-wide text-muted">
                <tr><th className="px-4 py-2.5">{t("journal.mark")}</th><th className="px-4 py-2.5">{t("journal.subject")}</th><th className="px-4 py-2.5">{t("journal.type")}</th>
                  <th className="hidden px-4 py-2.5 md:table-cell">{t("journal.teacher")}</th><th className="px-4 py-2.5">{t("journal.date")}</th></tr>
              </thead>
              <tbody className="divide-y divide-line">
                {shown.map((m) => (
                  <tr key={m.id} id={`mark-${m.id}`} className={cn(highlighted === m.id && "bg-primary-soft")}>
                    <td className="px-4 py-2.5"><MarkChip score={m.score} max={m.assessment.max_score} tone={markTone(m.score, m.assessment.max_score)} /></td>
                    <td className="px-4 py-2.5"><p className="font-medium">{pick(subjectBy.get(m.assessment.subject_id)?.name, locale)}</p>
                      {m.comment && <p className="mt-0.5 max-w-sm text-xs text-muted">“{m.comment}”</p>}</td>
                    <td className="px-4 py-2.5"><Badge>{t(`assessmentKind.${m.assessment.kind}`)}</Badge></td>
                    <td className="hidden px-4 py-2.5 text-muted md:table-cell">{m.assessment.teacher?.full_name}</td>
                    <td className="px-4 py-2.5 whitespace-nowrap text-muted">{fmtDate(m.assessment.held_on, locale)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
