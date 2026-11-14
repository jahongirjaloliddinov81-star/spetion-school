"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

export type ConsultState = { ok?: boolean; error?: string };
async function ctx() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("auth");
  return { supabase, uid: user.id };
}

export async function book(slotId: string): Promise<ConsultState> {
  if (!z.guid().safeParse(slotId).success) return { error: "invalid" };
  const { supabase, uid } = await ctx();
  const { error } = await supabase.from("consultation_bookings").insert({ slot_id: slotId, student_id: uid });
  revalidatePath("/portal/consultations");
  if (!error) return { ok: true };
  if (error.code === "23505") return { error: "already" };
  if (/full/i.test(error.message)) return { error: "full" };
  if (/grade/i.test(error.message)) return { error: "grade" };
  if (/already have/i.test(error.message)) return { error: "overlap" };
  return { error: "generic" };
}

export async function cancelBooking(slotId: string): Promise<ConsultState> {
  if (!z.guid().safeParse(slotId).success) return { error: "invalid" };
  const { supabase, uid } = await ctx();
  const { data, error } = await supabase.from("consultation_bookings").delete().eq("slot_id", slotId).eq("student_id", uid).select("slot_id");
  revalidatePath("/portal/consultations");
  return error || !data?.length ? { error: "tooLate" } : { ok: true };
}

export async function createSlot(_: ConsultState, form: FormData): Promise<ConsultState> {
  const p = z.object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), start: z.string().regex(/^\d{2}:\d{2}$/), end: z.string().regex(/^\d{2}:\d{2}$/),
    capacity: z.coerce.number().int().min(1).max(40), subjectId: z.guid().or(z.literal("")),
    location: z.string().max(120), description: z.string().max(500), grades: z.string().max(40),
  }).safeParse(Object.fromEntries(form));
  if (!p.success || p.data.end <= p.data.start) return { error: "invalid" };
  const startsAt = new Date(`${p.data.date}T${p.data.start}:00+05:00`);
  if (startsAt.getTime() < Date.now()) return { error: "past" };
  const grades = p.data.grades.split(/[,\s]+/).map(Number).filter((g) => g >= 1 && g <= 11);
  const { supabase, uid } = await ctx();
  const { error } = await supabase.from("consultation_slots").insert({
    teacher_id: uid, subject_id: p.data.subjectId || null, starts_at: startsAt.toISOString(),
    ends_at: new Date(`${p.data.date}T${p.data.end}:00+05:00`).toISOString(), capacity: p.data.capacity,
    location: p.data.location || null, description: p.data.description || null, for_grades: grades,
  });
  revalidatePath("/portal/consultations");
  return error ? { error: "generic" } : { ok: true };
}

export async function cancelSlot(slotId: string) {
  if (!z.guid().safeParse(slotId).success) return;
  const { supabase } = await ctx();
  await supabase.from("consultation_slots").update({ is_cancelled: true }).eq("id", slotId);
  revalidatePath("/portal/consultations");
}
