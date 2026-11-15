import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { ArrowLeft, Award, CalendarX, ClipboardList, GraduationCap, Phone, Trophy, UserCheck, Users } from "lucide-react";
import { z } from "zod";
import { Avatar, Badge, Card, CardHeader, EmptyState, MarkChip, StatCard } from "@/components/ui";
import { SubjectBars } from "@/components/portal/Charts";
import { className, fmtDate, pick } from "@/lib/format";
import { getSubjects } from "@/lib/queries";
import { requireSession } from "@/lib/session";
import type { L10n } from "@/lib/types";

export const metadata = { title: "Student profile" };

/** Leadership view of one student: details, marks, attendance history, homework and achievements. */
export default async function StudentProfile({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.guid().safeParse(id).success) notFound();
  const t = await getTranslations();
  const locale = await getLocale();
  const s = await requireSession(["director", "admin"]);
  const [{ data: p }, subjects, { data: cls }, { data: parents }, { data: avgs }, { data: standing }, { data: att }, { data: marks }, { data: subs }, { data: ach }] = await Promise.all([
    s.supabase.from("profiles").select("id, full_name, student_code, login, gender, birth_date, phone, role, profile_completed").eq("id", id).single(),
    getSubjects(s.supabase),
    s.supabase.from("class_students").select("class:classes!inner(id, grade, letter, academic_years!inner(is_current))").eq("student_id", id).eq("class.academic_years.is_current", true).limit(1).maybeSingle(),
    s.supabase.from("parent_student_links").select("relationship, parent:profiles!parent_student_links_parent_id_fkey(full_name, phone)").eq("student_id", id),
    s.supabase.rpc("subject_averages", { p_student: id }),
    s.supabase.rpc("student_standing", { p_student: id }),
    s.supabase.from("attendance_records").select("status, note, session:attendance_sessions!inner(held_on, entry:timetable_entries!inner(period, subject:subjects(name)))").eq("student_id", id).order("held_on", { referencedTable: "attendance_sessions", ascending: false }).limit(500),
    s.supabase.from("grade_records").select("score, comment, created_at, assessment:assessments!inner(title, kind, held_on, max_score, subject_id)").eq("student_id", id).order("created_at", { ascending: false }).limit(12),
    s.supabase.from("assignment_submissions").select("status, score").eq("student_id", id),
    s.supabase.from("student_achievements").select("id, awarded_on, note, achievement:achievements(name)").eq("student_id", id).order("awarded_on", { ascending: false }),
  ]);
  if (!p || p.role !== "student") notFound();
  const klass = (cls as unknown as { class: { id: string; grade: number; letter: string } } | null)?.class;
  const subjectBy = new Map(subjects.map((x) => [x.id, x]));
  const averages = ((avgs ?? []) as { subject_id: string; average: number; marks: number }[]).map((a) => ({ ...a, subject: subjectBy.get(a.subject_id) }));
  const overall = averages.length ? averages.reduce((a, r) => a + Number(r.average), 0) / averages.length : null;
  const st = ((standing ?? []) as { rank_position: number | null; class_size: number }[])[0];
  const records = (att ?? []) as unknown as { status: string; note: string | null; session: { held_on: string; entry: { period: number; subject: { name: L10n } } } }[];
  const count = (k: string[]) => records.filter((r) => k.includes(r.status)).length;
  const rate = records.length ? (100 * count(["present", "late"])) / records.length : null;
  const missed = records.filter((r) => r.status !== "present").sort((a, b) => b.session.held_on.localeCompare(a.session.held_on) || a.session.entry.period - b.session.entry.period);
  const sub = (subs ?? []) as { status: string; score: number | null }[];
  const tone = (n: number) => (n >= 4.5 ? "success" : n >= 3.5 ? "primary" : n >= 2.5 ? "warning" : "danger") as "success" | "primary" | "warning" | "danger";
  const statusTone: Record<string, "danger" | "warning" | "neutral"> = { absent: "danger", late: "warning", excused: "neutral", sick: "neutral" };

  return (
    <div className="space-y-6">
      <Link href={klass ? `/portal/school/classes?class=${klass.id}` : "/portal/school/classes"} className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-fg"><ArrowLeft className="size-4" />{t("ranking.title")}</Link>
      <Card className="flex flex-wrap items-center gap-5 !p-6">
        <Avatar name={p.full_name} className="size-16 text-xl" />
        <div className="min-w-0 flex-1">
          <h1 className="font-display text-3xl font-semibold tracking-tight">{p.full_name}</h1>
          <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
            {klass && <span>{t("logins.class")}: <b className="text-fg">{className(klass)}</b></span>}
            {p.student_code && <span>{p.student_code}</span>}
            {p.login && <span className="font-mono">{p.login}</span>}
            {p.gender && <span>{t(`welcome.genders.${p.gender}`)}</span>}
            {p.birth_date && <span>{t("welcome.birthDate")}: {fmtDate(p.birth_date, locale)}</span>}
            {p.phone && <span className="inline-flex items-center gap-1"><Phone className="size-3.5" />{p.phone}</span>}
          </p>
          {p.profile_completed === false && <Badge tone="warning" className="mt-2">{t("logins.state.given")}</Badge>}
        </div>
      </Card>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard icon={GraduationCap} label={t("dashboard.average")} value={overall === null ? "—" : overall.toFixed(2)} hint={t("ranking.outOf5")} />
        <StatCard icon={Trophy} label={t("ranking.position")} value={st?.rank_position ? `${st.rank_position}/${st.class_size}` : "—"} tone="success" />
        <StatCard icon={UserCheck} label={t("ranking.attendance")} value={rate === null ? "—" : `${rate.toFixed(1)}%`} hint={t("ranking.absences", { n: count(["absent"]), late: count(["late"]) })} tone="warning" />
        <StatCard icon={ClipboardList} label={t("ranking.homeworkDone")} value={sub.filter((x) => x.status !== "needs_correction").length} hint={t("ranking.toCorrect", { n: sub.filter((x) => x.status === "needs_correction").length })} tone="neutral" />
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
        <Card>
          <CardHeader title={t("ranking.subjects")} icon={GraduationCap} />
          {averages.length ? <SubjectBars data={averages.map((a) => ({ name: pick(a.subject?.name, locale), value: Number(a.average), color: a.subject?.color ?? "var(--c-primary)" }))} label={t("dashboard.average")} />
            : <EmptyState icon={GraduationCap} title={t("common.noData")} />}
        </Card>
        <Card>
          <CardHeader title={t("ranking.recentMarks")} icon={Award} />
          {(marks ?? []).length === 0 ? <p className="py-4 text-sm text-muted">{t("common.noData")}</p> : (
            <ul className="divide-y divide-line">
              {((marks ?? []) as unknown as { score: number; comment: string | null; assessment: { title: string; kind: string; held_on: string; max_score: number; subject_id: string } }[]).map((m, i) => (
                <li key={i} className="flex items-center gap-3 py-2">
                  <MarkChip score={m.score} max={m.assessment.max_score} tone={tone((m.score / m.assessment.max_score) * 5)} />
                  <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{pick(subjectBy.get(m.assessment.subject_id)?.name, locale)}</p>
                    <p className="truncate text-xs text-muted">{t(`assessmentKind.${m.assessment.kind}`)} · {fmtDate(m.assessment.held_on, locale)}{m.comment ? ` · ${m.comment}` : ""}</p></div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
        <Card>
          <CardHeader title={t("ranking.attendanceHistory")} icon={CalendarX} />
          {missed.length === 0 ? <p className="py-4 text-sm text-muted">{records.length ? t("ranking.perfectAttendance") : t("common.noData")}</p> : (
            <ul className="max-h-80 divide-y divide-line overflow-y-auto">
              {missed.map((r, i) => (
                <li key={i} className="flex items-center gap-3 py-2 text-sm">
                  <span className="w-24 shrink-0 tabular-nums text-muted">{fmtDate(r.session.held_on, locale)}</span>
                  <span className="min-w-0 flex-1 truncate">{r.session.entry.period}. {pick(r.session.entry.subject.name, locale)}{r.note ? ` · ${r.note}` : ""}</span>
                  <Badge tone={statusTone[r.status] ?? "neutral"}>{t(`attendanceStatus.${r.status}`)}</Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <div className="space-y-4">
          <Card>
            <CardHeader title={t("ranking.parents")} icon={Users} />
            {(parents ?? []).length === 0 ? <p className="text-sm text-muted">{t("common.noData")}</p> : (
              <ul className="space-y-2 text-sm">{((parents ?? []) as unknown as { relationship: string | null; parent: { full_name: string; phone: string | null } }[]).map((x, i) => (
                <li key={i} className="flex flex-wrap items-center gap-2"><span className="font-medium">{x.parent.full_name}</span>{x.parent.phone && <a href={`tel:${x.parent.phone.replace(/\s/g, "")}`} className="text-primary hover:underline">{x.parent.phone}</a>}</li>
              ))}</ul>
            )}
          </Card>
          <Card>
            <CardHeader title={t("nav.achievements")} icon={Trophy} />
            {(ach ?? []).length === 0 ? <p className="text-sm text-muted">{t("common.noData")}</p> : (
              <ul className="space-y-2 text-sm">{((ach ?? []) as unknown as { id: string; awarded_on: string; note: string | null; achievement: { name: L10n } }[]).map((a) => (
                <li key={a.id}><p className="font-medium">{pick(a.achievement.name, locale)}</p><p className="text-xs text-muted">{fmtDate(a.awarded_on, locale)}{a.note ? ` · ${a.note}` : ""}</p></li>
              ))}</ul>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
