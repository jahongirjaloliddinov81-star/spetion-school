import { NextResponse, type NextRequest } from "next/server";
import { getTranslations, getLocale } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { className, pick } from "@/lib/format";
import { workbook, xlsxResponse } from "@/lib/xlsx";
import type { L10n } from "@/lib/types";

/** Excel exports. Every query runs as the signed-in user, so RLS limits what can be exported. */
export async function GET(req: NextRequest, { params }: { params: Promise<{ kind: string }> }) {
  const { kind } = await params;
  const sp = req.nextUrl.searchParams;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.redirect(new URL("/login", req.url));
  const t = await getTranslations();
  const locale = await getLocale();
  const uuid = /^[0-9a-f-]{36}$/;

  if (kind === "gradebook") {
    const [classId, subjectId] = (sp.get("cs") ?? "").split(":");
    if (!uuid.test(classId ?? "") || !uuid.test(subjectId ?? "")) return NextResponse.json({ error: "invalid" }, { status: 400 });
    const [{ data: cls }, { data: subj }, { data: students }, { data: assessments }] = await Promise.all([
      supabase.from("classes").select("grade, letter").eq("id", classId).single(),
      supabase.from("subjects").select("name").eq("id", subjectId).single(),
      supabase.from("class_students").select("student:profiles(id, full_name)").eq("class_id", classId),
      supabase.from("assessments").select("id, title, kind, held_on, max_score").eq("class_id", classId).eq("subject_id", subjectId).order("held_on"),
    ]);
    const as = (assessments ?? []) as { id: string; title: string; kind: string; held_on: string; max_score: number }[];
    const { data: grades } = as.length ? await supabase.from("grade_records").select("assessment_id, student_id, score").in("assessment_id", as.map((a) => a.id)) : { data: [] };
    const g = new Map(((grades ?? []) as { assessment_id: string; student_id: string; score: number }[]).map((x) => [`${x.assessment_id}:${x.student_id}`, Number(x.score)]));
    const list = ((students ?? []) as unknown as { student: { id: string; full_name: string } }[]).map((r) => r.student).sort((a, b) => a.full_name.localeCompare(b.full_name));
    const header = [t("gradebook.student"), ...as.map((a) => `${a.held_on} ${t(`assessmentKind.${a.kind}`)} /${Number(a.max_score)}`), t("dashboard.average")];
    const rows = list.map((st) => {
      const vals = as.map((a) => g.get(`${a.id}:${st.id}`) ?? null);
      const norm = as.map((a, i) => (vals[i] === null ? null : (vals[i]! / Number(a.max_score)) * 5)).filter((x): x is number => x !== null);
      return [st.full_name, ...vals, norm.length ? Math.round((norm.reduce((s, x) => s + x, 0) / norm.length) * 100) / 100 : null];
    });
    const title = `${cls ? className(cls) : ""} · ${pick((subj?.name ?? {}) as L10n, locale)}`;
    return xlsxResponse(await workbook(t("nav.gradebook"), header, rows, title), `gradebook-${title}`);
  }

  if (kind === "attendance") {
    const classId = sp.get("class") ?? "";
    const from = sp.get("from") ?? "2000-01-01", to = sp.get("to") ?? "2100-01-01";
    if (!uuid.test(classId)) return NextResponse.json({ error: "invalid" }, { status: 400 });
    const { data } = await supabase.from("attendance_records").select("status, note, student:profiles(full_name), session:attendance_sessions!inner(held_on, entry:timetable_entries!inner(period, class_id, subject:subjects(name)))")
      .eq("session.entry.class_id", classId).gte("session.held_on", from).lte("session.held_on", to);
    const rows = ((data ?? []) as unknown as { status: string; note: string | null; student: { full_name: string }; session: { held_on: string; entry: { period: number; subject: { name: L10n } } } }[])
      .sort((a, b) => a.session.held_on.localeCompare(b.session.held_on) || a.session.entry.period - b.session.entry.period || a.student.full_name.localeCompare(b.student.full_name))
      .map((r) => [r.session.held_on, r.session.entry.period, pick(r.session.entry.subject.name, locale), r.student.full_name, t(`attendanceStatus.${r.status}`), r.note]);
    return xlsxResponse(await workbook(t("nav.attendance"), [t("journal.date"), t("ttEditor.period"), t("journal.subject"), t("gradebook.student"), t("admin.status"), t("reports.note")], rows), "attendance");
  }

  if (kind === "ranking") {
    const classId = sp.get("class") ?? "";
    if (!uuid.test(classId)) return NextResponse.json({ error: "invalid" }, { status: 400 });
    const [{ data }, { data: cls }] = await Promise.all([supabase.rpc("class_ranking", { p_class: classId }), supabase.from("classes").select("grade, letter").eq("id", classId).single()]);
    const rows = ((data ?? []) as { full_name: string; rank_position: number; overall: number | null; subjects: number }[]).map((r) => [r.overall === null ? null : r.rank_position, r.full_name, r.overall === null ? null : Number(r.overall), r.subjects]);
    const title = `${t("director.rankingOf", { klass: cls ? className(cls) : "" })}`;
    return xlsxResponse(await workbook(t("nav.classes"), ["#", t("gradebook.student"), t("dashboard.average"), t("director.subjectsMarked")], rows, title), title);
  }
  if (kind === "class") {
    // the same figures as the ranking page (class_analytics is the single source)
    const classId = sp.get("class") ?? "";
    if (!uuid.test(classId)) return NextResponse.json({ error: "invalid" }, { status: 400 });
    const [{ data, error }, { data: cls }] = await Promise.all([supabase.rpc("class_analytics", { p_class: classId }), supabase.from("classes").select("grade, letter").eq("id", classId).single()]);
    if (error) return NextResponse.json({ error: "not allowed" }, { status: 403 });
    const rows = ((data ?? []) as { rank_position: number | null; full_name: string; student_code: string | null; overall: number | null; attendance_rate: number | null; present: number; absent: number; late: number; excused: number; assignments_done: number; assignments_total: number; trend: number | null; subjects: number }[])
      .map((r) => [r.rank_position, r.full_name, r.student_code, r.overall === null ? null : Number(r.overall), r.attendance_rate === null ? null : Number(r.attendance_rate),
        r.present, r.absent, r.late, r.excused, r.assignments_done, r.assignments_total, r.trend === null ? null : Number(r.trend), r.subjects]);
    const title = t("director.rankingOf", { klass: cls ? className(cls) : "" });
    return xlsxResponse(await workbook(t("ranking.title"), ["#", t("gradebook.student"), t("ranking.code"), t("dashboard.average"), `${t("ranking.attendance")} %`,
      t("attendanceStatus.present"), t("attendanceStatus.absent"), t("attendanceStatus.late"), t("attendanceStatus.excused"), t("ranking.homeworkDone"), t("ranking.homeworkGiven"), t("ranking.trend"), t("director.subjectsMarked")], rows, title), title);
  }

  if (kind === "teachers") {
    const { data, error } = await supabase.rpc("teacher_workload");
    if (error) return NextResponse.json({ error: "not allowed" }, { status: 403 });
    const rows = ((data ?? []) as { full_name: string; subjects: string[]; classes: number; lessons_per_week: number; marks_30d: number; homework_30d: number; last_activity: string | null }[])
      .map((r) => [r.full_name, r.subjects.join(", "), r.classes, r.lessons_per_week, r.marks_30d, r.homework_30d, r.last_activity ? r.last_activity.slice(0, 10) : null]);
    return xlsxResponse(await workbook(t("teachersPage.title"), [t("admin.fullName"), t("journal.subject"), t("teachersPage.classes"), t("teachersPage.lessons"),
      t("teachersPage.marks"), t("teachersPage.homework"), t("teachersPage.lastActivityShort")], rows, t("teachersPage.title")), "teacher-workload");
  }
  return NextResponse.json({ error: "unknown export" }, { status: 404 });
}
