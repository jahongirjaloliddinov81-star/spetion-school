import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { zonedNow } from "./lesson-clock";
import type { ClassRow, L10n } from "./types";

type DB = SupabaseClient;

export async function getStudentClass(db: DB, studentId: string) {
  const { data } = await db
    .from("class_students")
    .select("class_id, classes!inner(id, grade, letter, home_room, academic_years!inner(is_current))")
    .eq("student_id", studentId)
    .eq("classes.academic_years.is_current", true)
    .limit(1)
    .maybeSingle();
  return (data?.classes ?? null) as unknown as ClassRow | null;
}

export interface TimetableRow {
  id: string; weekday: number; period: number; room: string | null; class_id: string;
  subject: { id: string; name: L10n; color: string };
  teacher: { id: string; full_name: string } | null;
  klass: { grade: number; letter: string } | null;
}

/** Timetable entries valid on `isoDate`, for a class or a teacher. */
export async function getTimetable(db: DB, by: { classId?: string; teacherId?: string }, isoDate: string) {
  let q = db.from("timetable_entries")
    .select("id, weekday, period, room, class_id, subject:subjects(id, name, color), teacher:profiles!timetable_entries_teacher_id_fkey(id, full_name), klass:classes(grade, letter)")
    .lte("valid_from", isoDate)
    .or(`valid_to.is.null,valid_to.gte.${isoDate}`)
    .order("weekday").order("period");
  if (by.classId) q = q.eq("class_id", by.classId);
  if (by.teacherId) q = q.eq("teacher_id", by.teacherId);
  const { data } = await q;
  return (data ?? []) as unknown as TimetableRow[];
}

export async function getBells(db: DB) {
  const { data } = await db.from("bell_periods").select("period, starts_at, ends_at").order("period");
  return (data ?? []) as { period: number; starts_at: string; ends_at: string }[];
}

export async function getChanges(db: DB, entryIds: string[], from: string, to: string) {
  if (entryIds.length === 0) return [];
  const { data } = await db.from("timetable_changes").select("entry_id, on_date, kind, room, note")
    .in("entry_id", entryIds).gte("on_date", from).lte("on_date", to);
  return (data ?? []) as { entry_id: string; on_date: string; kind: string; room: string | null; note: string | null }[];
}

export function todayInSchool() {
  return zonedNow(new Date());
}

/** ISO dates (Mon..Sat) of the school week containing isoDate. */
export function weekDates(isoDate: string) {
  const d = new Date(`${isoDate}T12:00:00Z`);
  const dow = (d.getUTCDay() + 6) % 7; // 0 = Monday
  return Array.from({ length: 6 }, (_, i) => {
    const x = new Date(d);
    x.setUTCDate(d.getUTCDate() - dow + i);
    return x.toISOString().slice(0, 10);
  });
}

export interface MarkRow {
  id: string; score: number; comment: string | null; created_at: string;
  assessment: { id: string; title: string; kind: string; held_on: string; max_score: number; subject_id: string; teacher: { full_name: string } | null };
}
export async function getMarks(db: DB, studentId: string, limit?: number) {
  let q = db.from("grade_records")
    .select("id, score, comment, created_at, assessment:assessments!inner(id, title, kind, held_on, max_score, subject_id, teacher:profiles!assessments_teacher_id_fkey(full_name))")
    .eq("student_id", studentId)
    .order("created_at", { ascending: false });
  if (limit) q = q.limit(limit);
  const { data } = await q;
  return (data ?? []) as unknown as MarkRow[];
}

export async function getSubjects(db: DB) {
  const { data } = await db.from("subjects").select("id, code, name, color").order("code");
  return (data ?? []) as { id: string; code: string; name: L10n; color: string }[];
}
