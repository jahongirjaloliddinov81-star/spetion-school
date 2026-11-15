import { getLocale, getTranslations } from "next-intl/server";
import { BookOpen, CalendarClock, ClipboardList, Download, GraduationCap, Users } from "lucide-react";
import { Avatar, Badge, Card, EmptyState, PageHeader } from "@/components/ui";
import { fmtDateTime, pick } from "@/lib/format";
import { getSubjects } from "@/lib/queries";
import { requireSession } from "@/lib/session";

export const metadata = { title: "Teachers" };
type Row = { teacher_id: string; full_name: string; subjects: string[]; classes: number; lessons_per_week: number; marks_30d: number; homework_30d: number; last_activity: string | null };

/** Teacher workload for leadership (lessons from the timetable, activity from the journal). */
export default async function TeachersPage() {
  const t = await getTranslations();
  const locale = await getLocale();
  const s = await requireSession(["director", "admin"]);
  const [{ data }, subjects] = await Promise.all([s.supabase.rpc("teacher_workload"), getSubjects(s.supabase)]);
  const rows = (data ?? []) as Row[];
  const byCode = new Map(subjects.map((x) => [x.code, x]));
  const maxLessons = Math.max(1, ...rows.map((r) => r.lessons_per_week));
  return (
    <div>
      <PageHeader title={t("teachersPage.title")} subtitle={t("teachersPage.subtitle")}
        actions={rows.length > 0 && <a href="/portal/export/teachers" download className="inline-flex items-center gap-1.5 rounded-full border border-line px-4 py-2 text-sm hover:border-primary"><Download className="size-4" />{t("teachersPage.export")}</a>} />
      {rows.length === 0 ? <EmptyState icon={Users} title={t("teachersPage.empty")} /> : (
        <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {rows.map((r) => (
            <li key={r.teacher_id}><Card className="card-hover h-full !p-5">
              <div className="flex items-center gap-3"><Avatar name={r.full_name} className="size-11" />
                <div className="min-w-0"><p className="truncate font-semibold">{r.full_name}</p>
                  <p className="text-xs text-muted">{r.last_activity ? t("teachersPage.lastActivity", { when: fmtDateTime(r.last_activity, locale) }) : t("teachersPage.noActivity")}</p></div></div>
              <div className="mt-3 flex flex-wrap gap-1.5">{r.subjects.length ? r.subjects.map((c) => (
                <Badge key={c}><span className="size-1.5 rounded-full" style={{ background: byCode.get(c)?.color }} />{pick(byCode.get(c)?.name, locale) || c}</Badge>
              )) : <span className="text-xs text-muted">{t("teachersPage.noSubjects")}</span>}</div>
              <div className="mt-4">
                <div className="mb-1 flex items-center justify-between text-xs"><span className="flex items-center gap-1.5 text-muted"><CalendarClock className="size-3.5" />{t("teachersPage.lessons")}</span><span className="font-semibold tabular-nums">{r.lessons_per_week}</span></div>
                <span className="block h-1.5 overflow-hidden rounded-full bg-white/10"><span className="block h-full rounded-full bg-[#ef233c]" style={{ width: `${(100 * r.lessons_per_week) / maxLessons}%` }} /></span>
              </div>
              <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
                <Metric icon={GraduationCap} label={t("teachersPage.classes")} value={r.classes} />
                <Metric icon={BookOpen} label={t("teachersPage.marks")} value={r.marks_30d} />
                <Metric icon={ClipboardList} label={t("teachersPage.homework")} value={r.homework_30d} />
              </dl>
            </Card></li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Metric({ icon: Icon, label, value }: { icon: typeof Users; label: string; value: number }) {
  return (
    <div className="rounded-xl border border-line bg-white/[0.02] p-2">
      <dt className="flex items-center justify-center gap-1 text-[0.68rem] text-muted"><Icon className="size-3" />{label}</dt>
      <dd className="font-display text-lg font-bold tabular-nums">{value}</dd>
    </div>
  );
}
