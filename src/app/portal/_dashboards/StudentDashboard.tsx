import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import {
  Bell, BookMarked, CalendarClock, CalendarDays, ClipboardList, GraduationCap, LifeBuoy, Megaphone,
  Target, Trophy, UserCheck,
} from "lucide-react";
import { Badge, Card, CardHeader, EmptyState, MarkChip, Progress, StatCard } from "@/components/ui";
import { LiveClock } from "@/components/portal/LiveClock";
import { ChildSwitcher } from "@/components/portal/ChildSwitcher";
import { className, fmtDate, fmtDateTime, markTone, pick } from "@/lib/format";
import { getBells, getChanges, getMarks, getStudentClass, getSubjects, getTimetable, todayInSchool } from "@/lib/queries";
import { DEFAULT_WIDGETS, orderWidgets } from "@/lib/widgets";
import type { Preferences, Profile } from "@/lib/types";
import type { SupabaseClient } from "@supabase/supabase-js";

interface Props {
  supabase: SupabaseClient; profile: Profile; prefs: Preferences | null;
  studentId: string; linkedChildren: { id: string; full_name: string }[];
}

export async function StudentDashboard({ supabase, profile, prefs, studentId, linkedChildren: children }: Props) {
  const t = await getTranslations();
  const locale = await getLocale();
  const isParent = profile.role === "parent";
  const today = todayInSchool();
  const klass = await getStudentClass(supabase, studentId);
  const nowIso = new Date().toISOString();

  const [subjects, bells, entries, marks, averages, standing, attendance, homework, submissions, exams, notifications, goals, news] = await Promise.all([
    getSubjects(supabase),
    getBells(supabase),
    klass ? getTimetable(supabase, { classId: klass.id }, today.isoDate) : Promise.resolve([]),
    getMarks(supabase, studentId, 6),
    supabase.rpc("subject_averages", { p_student: studentId }),
    supabase.rpc("student_standing", { p_student: studentId }),
    supabase.from("attendance_records").select("status").eq("student_id", studentId),
    klass ? supabase.from("assignments").select("id, title, due_at, subject_id").eq("class_id", klass.id).gte("due_at", nowIso).order("due_at").limit(6) : Promise.resolve({ data: [] }),
    supabase.from("assignment_submissions").select("assignment_id, status").eq("student_id", studentId),
    supabase.from("calendar_events").select("id, title, starts_at, kind").eq("kind", "exam").gte("starts_at", nowIso).order("starts_at").limit(4),
    supabase.from("notifications").select("id, title, body, link, created_at, read_at").order("created_at", { ascending: false }).limit(5),
    isParent ? Promise.resolve({ data: [] }) : supabase.from("study_goals").select("id, title, due_on, done_at").eq("student_id", studentId).order("done_at", { nullsFirst: true }).order("due_on").limit(5),
    supabase.from("announcements").select("id, title, published_at, is_emergency").order("published_at", { ascending: false }).limit(3),
  ]);

  const subjectBy = new Map(subjects.map((s) => [s.id, s]));
  const todays = entries.filter((e) => e.weekday === today.weekday);
  const changes = await getChanges(supabase, todays.map((e) => e.id), today.isoDate, today.isoDate);
  const cancelled = new Set(changes.filter((c) => c.kind === "cancelled").map((c) => c.entry_id));
  const lessons = todays.map((e) => ({
    period: e.period, subject: pick(e.subject.name, locale), teacher: e.teacher?.full_name, room: e.room, cancelled: cancelled.has(e.id),
  }));

  const avgRows = (averages.data ?? []) as { subject_id: string; average: number; marks: number }[];
  const overall = avgRows.length ? avgRows.reduce((s, r) => s + Number(r.average), 0) / avgRows.length : null;
  const st = (standing.data?.[0] ?? null) as { rank_position: number | null; class_size: number; visibility: string } | null;
  const att = (attendance.data ?? []) as { status: string }[];
  const attRate = att.length ? (100 * att.filter((a) => a.status === "present" || a.status === "late").length) / att.length : null;
  const submitted = new Map(((submissions.data ?? []) as { assignment_id: string; status: string }[]).map((s) => [s.assignment_id, s.status]));
  const pending = ((homework.data ?? []) as { id: string; title: string; due_at: string; subject_id: string }[]);
  const childQ = isParent ? `?child=${studentId}` : "";
  const studentName = isParent ? children.find((c) => c.id === studentId)?.full_name ?? "" : profile.full_name;

  const widgets: Record<string, React.ReactNode> = {
    clock: (
      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <LiveClock bells={bells} lessons={lessons} isoDate={today.isoDate} />
        <Card>
          <CardHeader title={t("dashboard.todayTimetable")} icon={CalendarDays} action={<Link href={`/portal/timetable${childQ}`} className="text-xs font-medium text-primary hover:underline">{t("common.viewAll")}</Link>} />
          {lessons.length === 0 ? <p className="py-6 text-center text-sm text-muted">{t("clock.noLessons")}</p> : (
            <ol className="space-y-1">
              {lessons.sort((a, b) => a.period - b.period).map((l) => {
                const bell = bells.find((b) => b.period === l.period);
                return (
                  <li key={l.period} className={`flex items-center gap-3 rounded-lg px-2 py-1.5 text-sm ${l.cancelled ? "text-muted line-through" : ""}`}>
                    <span className="w-6 text-center text-xs font-semibold text-muted">{l.period}</span>
                    <span className="w-24 text-xs tabular-nums text-muted">{bell?.starts_at.slice(0, 5)}–{bell?.ends_at.slice(0, 5)}</span>
                    <span className="truncate font-medium">{l.subject}</span>
                    {l.cancelled && <Badge tone="danger" className="ml-auto no-underline">{t("timetable.cancelled")}</Badge>}
                  </li>
                );
              })}
            </ol>
          )}
        </Card>
      </div>
    ),
    stats: (
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard icon={GraduationCap} label={t("dashboard.average")} value={overall ? overall.toFixed(2) : "—"} hint={t("dashboard.outOf5")} />
        <StatCard icon={Trophy} label={t("dashboard.position")} tone="success"
          value={st?.rank_position ? `${st.rank_position}/${st.class_size}` : "—"}
          hint={st?.visibility === "hidden" ? t("dashboard.rankHidden") : klass ? className(klass) : undefined} />
        <StatCard icon={UserCheck} label={t("dashboard.attendance")} tone="warning" value={attRate !== null ? `${attRate.toFixed(0)}%` : "—"} />
        <StatCard icon={ClipboardList} label={t("dashboard.pendingHomework")} tone="danger" value={pending.filter((h) => !submitted.has(h.id)).length} />
      </div>
    ),
    marks: (
      <Card>
        <CardHeader title={t("dashboard.recentMarks")} icon={GraduationCap} action={<Link href={`/portal/journal${childQ}`} className="text-xs font-medium text-primary hover:underline">{t("common.viewAll")}</Link>} />
        {marks.length === 0 ? <EmptyState icon={GraduationCap} title={t("journal.empty")} /> : (
          <ul className="divide-y divide-line">
            {marks.map((m) => (
              <li key={m.id} className="row-y flex items-center gap-3">
                <MarkChip score={m.score} max={m.assessment.max_score} tone={markTone(m.score, m.assessment.max_score)} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{pick(subjectBy.get(m.assessment.subject_id)?.name, locale)}</p>
                  <p className="truncate text-xs text-muted">{t(`assessmentKind.${m.assessment.kind}`)} · {fmtDate(m.assessment.held_on, locale)}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    ),
    homework: (
      <Card>
        <CardHeader title={t("dashboard.upcomingHomework")} icon={ClipboardList} action={<Link href={`/portal/homework${childQ}`} className="text-xs font-medium text-primary hover:underline">{t("common.viewAll")}</Link>} />
        {pending.length === 0 ? <EmptyState icon={ClipboardList} title={t("homework.noneDue")} /> : (
          <ul className="divide-y divide-line">
            {pending.map((h) => {
              const status = submitted.get(h.id);
              return (
                <li key={h.id}>
                  <Link href={`/portal/homework/${h.id}${childQ}`} className="row-y flex items-center gap-3 hover:text-primary">
                    <span className="size-2 shrink-0 rounded-full" style={{ background: subjectBy.get(h.subject_id)?.color }} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{h.title}</p>
                      <p className="text-xs text-muted">{pick(subjectBy.get(h.subject_id)?.name, locale)} · {t("homework.due")} {fmtDateTime(h.due_at, locale)}</p>
                    </div>
                    <Badge tone={status ? "success" : "warning"}>{status ? t(`submissionStatus.${status}`) : t("homework.notSubmitted")}</Badge>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    ),
    exams: (
      <Card>
        <CardHeader title={t("dashboard.upcomingExams")} icon={CalendarClock} />
        {(exams.data ?? []).length === 0 ? <p className="py-4 text-sm text-muted">{t("dashboard.noExams")}</p> : (
          <ul className="space-y-2">
            {((exams.data ?? []) as { id: string; title: string; starts_at: string }[]).map((e) => (
              <li key={e.id} className="flex items-center gap-3">
                <span className="grid w-12 shrink-0 place-items-center rounded-lg bg-primary-soft py-1 text-primary">
                  <span className="text-lg font-bold leading-none">{fmtDate(e.starts_at, locale, { day: "numeric" })}</span>
                  <span className="text-[0.65rem] uppercase">{fmtDate(e.starts_at, locale, { month: "short" })}</span>
                </span>
                <span className="text-sm font-medium">{e.title}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    ),
    goals: isParent ? null : (
      <Card>
        <CardHeader title={t("dashboard.goals")} icon={Target} action={<Link href="/portal/planner" className="text-xs font-medium text-primary hover:underline">{t("common.viewAll")}</Link>} />
        {(() => {
          const g = (goals.data ?? []) as { id: string; title: string; done_at: string | null }[];
          if (g.length === 0) return <p className="py-4 text-sm text-muted">{t("planner.empty")}</p>;
          const done = g.filter((x) => x.done_at).length;
          return (
            <>
              <Progress value={(100 * done) / g.length} tone="success" label={t("dashboard.goals")} />
              <ul className="mt-3 space-y-1.5 text-sm">
                {g.map((x) => <li key={x.id} className={x.done_at ? "text-muted line-through" : ""}>{x.title}</li>)}
              </ul>
            </>
          );
        })()}
      </Card>
    ),
    announcements: (
      <Card>
        <CardHeader title={t("nav.announcements")} icon={Megaphone} action={<Link href="/portal/announcements" className="text-xs font-medium text-primary hover:underline">{t("common.viewAll")}</Link>} />
        <ul className="space-y-2">
          {((news.data ?? []) as { id: string; title: string; published_at: string; is_emergency: boolean }[]).map((a) => (
            <li key={a.id}><Link href={`/portal/announcements/${a.id}`} className="block rounded-lg p-2 hover:bg-surface-2">
              <p className="text-sm font-medium">{a.is_emergency && <Badge tone="danger" className="mr-1">!</Badge>}{a.title}</p>
              <p className="text-xs text-muted">{fmtDate(a.published_at, locale)}</p>
            </Link></li>
          ))}
        </ul>
      </Card>
    ),
    notifications: (
      <Card>
        <CardHeader title={t("nav.notifications")} icon={Bell} action={<Link href="/portal/notifications" className="text-xs font-medium text-primary hover:underline">{t("common.viewAll")}</Link>} />
        <ul className="space-y-1">
          {((notifications.data ?? []) as { id: string; title: string; link: string | null; read_at: string | null; created_at: string }[]).map((n) => (
            <li key={n.id}><Link href={`/portal/notifications/open/${n.id}`} prefetch={false} className="flex items-start gap-2 rounded-lg p-2 hover:bg-surface-2">
              <span className={`mt-1.5 size-2 shrink-0 rounded-full ${n.read_at ? "bg-line-strong" : "bg-primary"}`} />
              <span className="min-w-0"><span className="block truncate text-sm">{n.title}</span><span className="text-xs text-muted">{fmtDateTime(n.created_at, locale)}</span></span>
            </Link></li>
          ))}
        </ul>
      </Card>
    ),
    quick: (
      <Card>
        <CardHeader title={t("dashboard.quickActions")} />
        <div className="grid grid-cols-2 gap-2">
          {[
            { href: `/portal/homework${childQ}`, icon: ClipboardList, label: t("nav.homework") },
            { href: "/portal/study-notes", icon: BookMarked, label: t("nav.studyNotes") },
            { href: "/portal/help/new", icon: LifeBuoy, label: t("help.new") },
            { href: isParent ? "/portal/calendar" : "/portal/consultations", icon: CalendarClock, label: isParent ? t("nav.calendar") : t("nav.consultations") },
          ].map((q) => (
            <Link key={q.href} href={q.href} className="flex flex-col items-start gap-2 rounded-xl border border-line p-3 text-sm font-medium transition-colors hover:border-primary hover:bg-primary-soft">
              <q.icon className="size-5 text-primary" />{q.label}
            </Link>
          ))}
        </div>
      </Card>
    ),
  };

  const order = orderWidgets(prefs?.dashboard_layout, DEFAULT_WIDGETS.student);
  const full = new Set(["clock", "stats"]);
  const visible = order.filter((w) => w.visible && widgets[w.id]);

  return (
    <div className="space-y-6">
      {isParent && <ChildSwitcher items={children} current={studentId} />}
      <div className="animate-rise">
        <h1 className="text-2xl font-bold sm:text-3xl">
          {isParent ? t("parent.overview", { name: studentName.split(" ")[0] }) : t("dashboard.greeting", { name: profile.full_name.split(" ")[0] })}
        </h1>
        <p className="mt-1 text-sm text-muted">{klass ? t("dashboard.classLine", { klass: className(klass) }) : t("dashboard.noClass")}</p>
      </div>
      {visible.filter((w) => full.has(w.id)).map((w) => <section key={w.id}>{widgets[w.id]}</section>)}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {visible.filter((w) => !full.has(w.id)).map((w) => <section key={w.id}>{widgets[w.id]}</section>)}
      </div>
    </div>
  );
}
