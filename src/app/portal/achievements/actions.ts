"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

export async function awardAchievement(_: { ok?: boolean; error?: string }, form: FormData): Promise<{ ok?: boolean; error?: string }> {
  const p = z.object({ studentId: z.guid(), achievementId: z.guid(), note: z.string().max(300) }).safeParse(Object.fromEntries(form));
  if (!p.success) return { error: "invalid" };
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "auth" };
  const { error } = await supabase.from("student_achievements").insert({ student_id: p.data.studentId, achievement_id: p.data.achievementId, note: p.data.note || null, awarded_by: user.id });
  revalidatePath("/portal/achievements");
  return error ? { error: "generic" } : { ok: true };
}
