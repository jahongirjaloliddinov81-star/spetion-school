"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

async function ctx() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("auth");
  return { supabase, uid: user.id };
}
export async function addGoal(form: FormData) {
  const p = z.object({ title: z.string().trim().min(1).max(200), subjectId: z.guid().or(z.literal("")), dueOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).or(z.literal("")) }).safeParse(Object.fromEntries(form));
  if (!p.success) return;
  const { supabase, uid } = await ctx();
  await supabase.from("study_goals").insert({ student_id: uid, title: p.data.title, subject_id: p.data.subjectId || null, due_on: p.data.dueOn || null });
  revalidatePath("/portal/planner");
}
export async function toggleGoal(id: string, done: boolean) {
  if (!z.guid().safeParse(id).success) return;
  const { supabase } = await ctx();
  await supabase.from("study_goals").update({ done_at: done ? new Date().toISOString() : null }).eq("id", id);
  revalidatePath("/portal/planner");
}
export async function deleteGoal(id: string) {
  if (!z.guid().safeParse(id).success) return;
  const { supabase } = await ctx();
  await supabase.from("study_goals").delete().eq("id", id);
  revalidatePath("/portal/planner");
}
