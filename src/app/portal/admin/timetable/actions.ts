"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { schoolToday } from "@/lib/format";

const cell = z.object({ weekday: z.number().int().min(1).max(6), period: z.number().int().min(1).max(12), subjectId: z.guid().or(z.literal("")), teacherId: z.guid().or(z.literal("")), room: z.string().max(20) });
export type TTResult = { ok?: boolean; error?: string; conflicts?: string[]; changed?: number };

/**
 * Saves a class timetable without losing history: changed lessons are closed
 * (valid_to = yesterday) and new ones start today, so past attendance stays linked.
 */
export async function saveTimetable(classId: string, cells: unknown): Promise<TTResult> {
  const parsed = z.array(cell).max(72).safeParse(cells);
  if (!z.guid().safeParse(classId).success || !parsed.success) return { error: "invalid" };
  const supabase = await createClient();
  const today = schoolToday();
  const y = new Date(`${today}T12:00:00Z`); y.setUTCDate(y.getUTCDate() - 1);
  const yesterday = y.toISOString().slice(0, 10);
  const { data: current } = await supabase.from("timetable_entries").select("id, weekday, period, subject_id, teacher_id, room, valid_from, class_id")
    .lte("valid_from", today).or(`valid_to.is.null,valid_to.gte.${today}`);
  const all = (current ?? []) as { id: string; weekday: number; period: number; subject_id: string; teacher_id: string; room: string | null; valid_from: string; class_id: string }[];
  const mine = all.filter((e) => e.class_id === classId);

  // teacher double-booking check against other classes
  const conflicts: string[] = [];
  for (const c of parsed.data) {
    if (!c.teacherId) continue;
    const clash = all.find((e) => e.class_id !== classId && e.teacher_id === c.teacherId && e.weekday === c.weekday && e.period === c.period);
    if (clash) conflicts.push(`${c.weekday}:${c.period}`);
  }
  if (conflicts.length) return { error: "conflict", conflicts };

  let changed = 0;
  for (const c of parsed.data) {
    const old = mine.find((e) => e.weekday === c.weekday && e.period === c.period);
    const wanted = c.subjectId && c.teacherId;
    if (old && wanted && old.subject_id === c.subjectId && old.teacher_id === c.teacherId && (old.room ?? "") === c.room) continue;
    if (old && wanted && old.subject_id === c.subjectId && old.teacher_id === c.teacherId) { await supabase.from("timetable_entries").update({ room: c.room || null }).eq("id", old.id); changed++; continue; }
    if (old) {
      if (old.valid_from >= today) await supabase.from("timetable_entries").delete().eq("id", old.id);
      else await supabase.from("timetable_entries").update({ valid_to: yesterday }).eq("id", old.id);
      changed++;
    }
    if (wanted) {
      const { error } = await supabase.from("timetable_entries").insert({ class_id: classId, weekday: c.weekday, period: c.period, subject_id: c.subjectId, teacher_id: c.teacherId, room: c.room || null, valid_from: today });
      if (error) return { error: "generic" };
      await supabase.from("teacher_assignments").upsert({ teacher_id: c.teacherId, class_id: classId, subject_id: c.subjectId }, { onConflict: "teacher_id,class_id,subject_id", ignoreDuplicates: true });
      if (!old) changed++;
    }
  }
  revalidatePath("/portal/admin/timetable");
  return { ok: true, changed };
}

export async function addAssignment(classId: string, form: FormData) {
  const p = z.object({ teacherId: z.guid(), subjectId: z.guid() }).safeParse(Object.fromEntries(form));
  if (!p.success) return;
  const supabase = await createClient();
  await supabase.from("teacher_assignments").upsert({ teacher_id: p.data.teacherId, subject_id: p.data.subjectId, class_id: classId }, { onConflict: "teacher_id,class_id,subject_id", ignoreDuplicates: true });
  revalidatePath("/portal/admin/timetable");
}
export async function removeAssignment(id: string) {
  const supabase = await createClient();
  await supabase.from("teacher_assignments").delete().eq("id", id);
  revalidatePath("/portal/admin/timetable");
}
