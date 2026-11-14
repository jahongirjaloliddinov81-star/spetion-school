import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { BookOpenCheck, CalendarClock, ClipboardCheck, ClipboardList, Megaphone, School, Users } from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Badge, Card, CardHeader, EmptyState, LinkButton, StatCard } from "@/components/ui";
import { LiveClock } from "@/components/portal/LiveClock";
import { className, fmtDate, fmtDateTime, pick } from "@/lib/format";
import { getBells, getChanges, getTimetable, todayInSchool } from "@/lib/queries";
import type { Preferences, Profile } from "@/lib/types";
import { WidgetLayout } from "@/components/portal/WidgetLayout";
import { DEFAULT_WIDGETS } from "@/lib/widgets";

export async function TeacherDashboard({ supabase, profile, prefs }: { supabase: SupabaseClient; profile: Profile; prefs: Preferences | null }) {
  const t = await getTranslations();
  const locale = await getLocale();
  const today = todayInSchool();
  const [bells, entries, assignments, slots, supervised, news] = await Promise.all([
    getBells(supabase),
    getTimetable(supabase, { teacherId: profile.id }, today.isoDate),
    supabase.from("teacher_assignments").select("class_id").eq("teacher_id", profile.id),
    supabase.from("consultation_slots").select("id, starts_at, capacity, location, consultation_bookings(count)").eq("teacher_id", profile.id).gte("starts_at", new Date().toISOString()).order("starts_at").limit(4),
    supabase.from("class_supervisors").select("class_id, classes(grade, letter)").eq("teacher_id", profile.id),
    supabase.from("announcements").select("id, title, published_at").order("published_at", { ascending: false }).limit(3),
  ]);
  const classIds = [...new Set(((assignments.data ?? []) as { class_id: string }[]).map((a) => a.class_id))];
  const [{ count: studentCount }, reviews, sessionsToday] = await Promise.all([
    supabase.from("class_students").select("student_id", { count: "exact", head: true }).in("class_id", classIds.length ? classIds : ["00000000-0000-0000-0000-000000000000"]),
    supabase.from("assignment_submissions").select("id, submitted_at, assignment:assignments!inner(id, title, teacher_id), student:profiles!assignment_submissions_student_id_fkey(full_name)")
      .eq("status", "submitted").eq("assignment.teacher_id", profile.id).order("submitted_at", { ascending: false }).limit(6),
    supabase.from("attendance_sessions").select("timetable_entry_id").eq("held_on", today.isoDate).eq("recorded_by", profile.id),
  ]);
  const todays = entries.filter((e) => e.weekday === today.weekday).sort((a, b) => a.period - b.period);
  const changes = await getChanges(supabase, todays.map((e) => e.id), today.isoDate, today.isoDate);
  const cancelled = new Set(changes.filter((c) => c.kind === "cancelled").map((c) => c.entry_id));
  const recorded = new Set(((sessionsToday.data ?? []) as { timetable_entry_id: string }[]).map((s) => s.timetable_entry_id));
  const lessons = todays.map((e) => ({ period: e.period, subject: `${pick(e.subject.name, locale)} · ${className(e.klass)}`, room: e.room, cancelled: cancelled.has(e.id) }));
  const reviewRows = (reviews.data ?? []) as unknown as { id: string; submitted_at: string; assignment: { id: string; title: string }; student: { full_name: string } }[];
  const sup = ((supervised.data ?? []) as unknown as { classes: { grade: number; letter: string } }[]).map((s) => className(s.classes));

  return (
    <div className="space-y-6">
      <div className="animate-rise flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold sm:text-3xl">{t("dashboard.greeting", { name: profile.full_name.split(" ")[0] })}</h1>
          <p className="mt-1 text-sm text-muted">{sup.length ? t("teacher.supervisorOf", { classes: sup.join(", ") }) : t("teacher.subtitle")}</p>
        </div>
        <div className="flex gap-2">
          <LinkButton href="/portal/teaching/gradebook" variant="secondary"><BookOpenCheck className="size-4" />{t("nav.gradebook")}</LinkButton>
          <LinkButton href="/portal/teaching/homework/new"><ClipboardList className="size-4" />{t("teacher.newHomework")}</LinkButton>
        </div>
      </div>
      <WidgetLayout saved={prefs?.dashboard_layout} defaults={DEFAULT_WIDGETS.teacher} full={["today", "stats"]} items={{
        today: (
      <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
        <LiveClock bells={bells} lessons={lessons} isoDate={today.isoDate} />
        <Card>
          <CardHeader title={t("teacher.todayLessons")} icon={School} />
          {todays.length === 0 ? <p className="py-6 text-center text-sm text-muted">{t("clock.noLessons")}</p> : (
            <ul className="divide-y divide-line">
              {todays.map((e) => (
                <li key={e.id} className="row-y flex items-center gap-3 text-sm">
                  <span className="w-5 text-xs font-semibold text-muted">{e.period}</span>
                  <span className="min-w-0 flex-1 truncate"><span className="font-medium">{className(e.klass)}</span> · {pick(e.subject.name, locale)}</span>
                  {cancelled.has(e.id) ? <Badge tone="danger">{t("timetable.cancelled")}</Badge>
                    : recorded.has(e.id) ? <Badge tone="success">{t("teacher.recorded")}</Badge>
                    : <Link href={`/portal/teaching/attendance?entry=${e.id}`} className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"><ClipboardCheck className="size-3.5" />{t("teacher.takeAttendance")}</Link>}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
        ),
        stats: (
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard icon={School} label={t("teacher.classes")} value={classIds.length} />
        <StatCard icon={Users} label={t("teacher.students")} value={studentCount ?? 0} tone="success" />
        <StatCard icon={ClipboardList} label={t("teacher.toReview")} value={reviewRows.length} tone="warning" />
        <StatCard icon={CalendarClock} label={t("nav.consultations")} value={(slots.data ?? []).length} tone="neutral" />
      </div>
        ),
        reviews: (
        <Card>
          <CardHeader title={t("teacher.toReview")} icon={ClipboardList} action={<Link href="/portal/teaching/homework" className="text-xs font-medium text-primary hover:underline">{t("common.viewAll")}</Link>} />
          {reviewRows.length === 0 ? <EmptyState icon={ClipboardList} title={t("teacher.allReviewed")} /> : (
            <ul className="divide-y divide-line">
              {reviewRows.map((r) => (
                <li key={r.id}><Link href={`/portal/teaching/homework/${r.assignment.id}`} className="row-y block hover:text-primary">
                  <p className="truncate text-sm font-medium">{r.student.full_name}</p>
                  <p className="truncate text-xs text-muted">{r.assignment.title} · {fmtDateTime(r.submitted_at, locale)}</p>
                </Link></li>
              ))}
            </ul>
          )}
        </Card>
        ),
        consultations: (
        <Card>
          <CardHeader title={t("nav.consultations")} icon={CalendarClock} action={<Link href="/portal/consultations" className="text-xs font-medium text-primary hover:underline">{t("common.manage")}</Link>} />
          {(slots.data ?? []).length === 0 ? <p className="py-4 text-sm text-muted">{t("consultations.noneTeacher")}</p> : (
            <ul className="space-y-2">
              {((slots.data ?? []) as unknown as { id: string; starts_at: string; capacity: number; location: string | null; consultation_bookings: { count: number }[] }[]).map((s) => (
                <li key={s.id} className="flex items-center justify-between gap-2 text-sm">
                  <span>{fmtDateTime(s.starts_at, locale)}{s.location ? ` · ${s.location}` : ""}</span>
                  <Badge tone="primary">{s.consultation_bookings[0]?.count ?? 0}/{s.capacity}</Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>
        ),
        announcements: (
        <Card>
          <CardHeader title={t("nav.announcements")} icon={Megaphone} action={<Link href="/portal/announcements" className="text-xs font-medium text-primary hover:underline">{t("common.viewAll")}</Link>} />
          <ul className="space-y-2">
            {((news.data ?? []) as { id: string; title: string; published_at: string }[]).map((a) => (
              <li key={a.id}><Link href={`/portal/announcements/${a.id}`} className="block rounded-lg p-2 hover:bg-surface-2">
                <p className="text-sm font-medium">{a.title}</p><p className="text-xs text-muted">{fmtDate(a.published_at, locale)}</p>
              </Link></li>
            ))}
          </ul>
        </Card>
        ),
      }} />
    </div>
  );
}
