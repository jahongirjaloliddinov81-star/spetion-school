import { getLocale, getTranslations } from "next-intl/server";
import { ClipboardCheck } from "lucide-react";
import { Card, EmptyState, PageHeader } from "@/components/ui";
import { className, fmtDate, pick } from "@/lib/format";
import { getBells, getTimetable, todayInSchool } from "@/lib/queries";
import { requireSession } from "@/lib/session";
import type { AttendanceStatus } from "@/lib/types";
import { AttendanceSheet } from "./AttendanceSheet";

export const metadata = { title: "Attendance" };

export default async function TakeAttendancePage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const t = await getTranslations();
  const locale = await getLocale();
  const s = await requireSession(["teacher"]);
  const today = todayInSchool();
  const date = sp.date && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) && sp.date <= today.isoDate ? sp.date : today.isoDate;
  const weekday = new Date(`${date}T12:00:00Z`).getUTCDay() || 7;
  const [entries, bells] = await Promise.all([getTimetable(s.supabase, { teacherId: s.profile.id }, date), getBells(s.supabase)]);
  const dayEntries = entries.filter((e) => e.weekday === weekday).sort((a, b) => a.period - b.period);
  const entry = dayEntries.find((e) => e.id === sp.entry) ?? dayEntries[0];

  let roster: { id: string; full_name: string }[] = [];
  let initial: Record<string, AttendanceStatus> = {};
  if (entry) {
    const [{ data: st }, { data: session }] = await Promise.all([
      s.supabase.from("class_students").select("student:profiles(id, full_name)").eq("class_id", entry.class_id),
      s.supabase.from("attendance_sessions").select("id, attendance_records(student_id, status)").eq("timetable_entry_id", entry.id).eq("held_on", date).maybeSingle(),
    ]);
    roster = ((st ?? []) as unknown as { student: { id: string; full_name: string } }[]).map((r) => r.student).sort((a, b) => a.full_name.localeCompare(b.full_name));
    initial = Object.fromEntries(((session?.attendance_records ?? []) as { student_id: string; status: AttendanceStatus }[]).map((r) => [r.student_id, r.status]));
  }

  return (
    <div>
      <PageHeader title={t("nav.takeAttendance")} subtitle={fmtDate(date, locale, { weekday: "long", day: "numeric", month: "long" })} />
      <form className="mb-4 flex flex-wrap gap-2">
        <input type="date" name="date" defaultValue={date} max={today.isoDate} className="h-10 rounded-[10px] border border-line bg-surface px-3 text-sm" aria-label={t("gradebook.date")} />
        <button className="h-10 rounded-[10px] border border-line bg-surface px-4 text-sm font-medium">{t("common.open")}</button>
      </form>
      {dayEntries.length === 0 ? <EmptyState icon={ClipboardCheck} title={t("teacher.noLessonsDay")} /> : (
        <div className="grid gap-4 lg:grid-cols-[18rem_1fr]">
          <Card className="!p-2">
            <ul>
              {dayEntries.map((e) => {
                const b = bells.find((x) => x.period === e.period);
                return (
                  <li key={e.id}>
                    <a href={`?date=${date}&entry=${e.id}`} aria-current={e.id === entry?.id ? "true" : undefined}
                      className={`block rounded-lg px-3 py-2 text-sm ${e.id === entry?.id ? "bg-primary-soft text-primary" : "hover:bg-surface-2"}`}>
                      <span className="font-medium">{e.period}. {className(e.klass)} · {pick(e.subject.name, locale)}</span>
                      <span className="block text-xs text-muted">{b?.starts_at.slice(0, 5)}–{b?.ends_at.slice(0, 5)}</span>
                    </a>
                  </li>
                );
              })}
            </ul>
          </Card>
          {entry && <AttendanceSheet key={`${entry.id}:${date}`} entryId={entry.id} date={date} students={roster} initial={initial} />}
        </div>
      )}
    </div>
  );
}
