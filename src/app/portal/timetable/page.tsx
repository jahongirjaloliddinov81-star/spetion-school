import { getLocale, getTranslations } from "next-intl/server";
import { CalendarX2 } from "lucide-react";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui";
import { ChildSwitcher } from "@/components/portal/ChildSwitcher";
import { className, fmtDate, pick } from "@/lib/format";
import { getBells, getChanges, getStudentClass, getTimetable, todayInSchool, weekDates } from "@/lib/queries";
import { requireSession, resolveStudent } from "@/lib/session";
import { cn } from "@/lib/cn";

export const metadata = { title: "Timetable" };

export default async function TimetablePage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const t = await getTranslations();
  const locale = await getLocale();
  const base = await requireSession(["student", "parent", "teacher"]);
  const today = todayInSchool();
  const week = weekDates(today.isoDate);
  const isTeacher = base.profile.role === "teacher";
  const ctx = isTeacher ? null : await resolveStudent(sp.child);
  const klass = ctx ? await getStudentClass(base.supabase, ctx.studentId) : null;
  const [bells, entries] = await Promise.all([
    getBells(base.supabase),
    isTeacher ? getTimetable(base.supabase, { teacherId: base.profile.id }, today.isoDate)
      : klass ? getTimetable(base.supabase, { classId: klass.id }, today.isoDate) : Promise.resolve([]),
  ]);
  const changes = await getChanges(base.supabase, entries.map((e) => e.id), week[0], week[5]);
  const changeFor = (entryId: string, date: string) => changes.find((c) => c.entry_id === entryId && c.on_date === date);

  return (
    <div>
      {ctx && <ChildSwitcher items={ctx.children} current={ctx.studentId} />}
      <PageHeader title={t("nav.timetable")} subtitle={isTeacher ? t("timetable.teacherSubtitle") : klass ? t("dashboard.classLine", { klass: className(klass) }) : t("dashboard.noClass")} />
      {entries.length === 0 ? <EmptyState icon={CalendarX2} title={t("timetable.empty")} /> : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {week.map((date, i) => {
            const weekday = i + 1;
            const isToday = date === today.isoDate;
            const day = entries.filter((e) => e.weekday === weekday).sort((a, b) => a.period - b.period);
            return (
              <Card key={date} className={cn(isToday && "ring-2 ring-primary")}>
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="font-semibold capitalize">{fmtDate(date, locale, { weekday: "long", day: "numeric", month: "short" })}</h2>
                  {isToday && <Badge tone="primary">{t("timetable.today")}</Badge>}
                </div>
                {day.length === 0 ? <p className="text-sm text-muted">{t("clock.noLessons")}</p> : (
                  <ol className="space-y-1.5">
                    {day.map((e) => {
                      const bell = bells.find((b) => b.period === e.period);
                      const ch = changeFor(e.id, date);
                      return (
                        <li key={e.id} className={cn("flex items-stretch gap-3 rounded-lg border border-line p-2", ch?.kind === "cancelled" && "opacity-60")}>
                          <span className="w-1 shrink-0 rounded-full" style={{ background: e.subject.color }} />
                          <div className="min-w-0 flex-1">
                            <p className={cn("truncate text-sm font-medium", ch?.kind === "cancelled" && "line-through")}>
                              {pick(e.subject.name, locale)}{isTeacher && ` · ${className(e.klass)}`}
                            </p>
                            <p className="truncate text-xs text-muted">
                              {bell?.starts_at.slice(0, 5)}–{bell?.ends_at.slice(0, 5)} · {ch?.room ?? e.room ?? "—"}{!isTeacher && e.teacher ? ` · ${e.teacher.full_name}` : ""}
                            </p>
                            {ch && <p className="mt-1 text-xs"><Badge tone={ch.kind === "cancelled" ? "danger" : "warning"}>{t(`timetable.change.${ch.kind}`)}</Badge> {ch.note}</p>}
                          </div>
                          <span className="self-center text-xs font-semibold text-muted">{e.period}</span>
                        </li>
                      );
                    })}
                  </ol>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
