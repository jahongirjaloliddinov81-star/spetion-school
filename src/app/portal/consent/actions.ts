"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { PURPOSES, type Purpose } from "@/lib/consent";
import { createClient } from "@/lib/supabase/server";

/** Records a parent's decision for one child and one purpose under the current privacy notice version. */
export async function recordConsent(studentId: string, purpose: Purpose, granted: boolean) {
  if (!z.guid().safeParse(studentId).success || !PURPOSES.includes(purpose)) return;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;
  const { data: s } = await supabase.from("school_settings").select("privacy_version").eq("id", 1).single();
  await supabase.from("consents").upsert(
    { parent_id: user.id, student_id: studentId, purpose, granted, policy_version: s?.privacy_version ?? "2026-11", recorded_at: new Date().toISOString() },
    { onConflict: "parent_id,student_id,purpose,policy_version" },
  );
  revalidatePath("/portal/consent");
}
