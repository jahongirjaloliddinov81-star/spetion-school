"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export type UserState = { ok?: boolean; error?: string; tempPassword?: string };

async function assertAdmin() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data } = await supabase.from("profiles").select("role, is_active").eq("id", user.id).single();
  return data?.role === "admin" && data.is_active ? supabase : null;
}

function tempPassword() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(14));
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("") + "#7";
}

export async function createUser(_: UserState, form: FormData): Promise<UserState> {
  const supabase = await assertAdmin();
  if (!supabase) return { error: "notAllowed" };
  const p = z.object({
    email: z.string().trim().toLowerCase().email().max(200), fullName: z.string().trim().min(2).max(120),
    role: z.enum(["student", "teacher", "parent", "director", "admin"]), studentCode: z.string().trim().max(40).optional(),
    classId: z.guid().or(z.literal("")).optional(), childId: z.guid().or(z.literal("")).optional(),
    locale: z.enum(["uz", "en", "ru"]),
  }).safeParse(Object.fromEntries(form));
  if (!p.success) return { error: "invalid" };
  const d = p.data;
  const admin = createAdminClient();
  const password = tempPassword();
  const { data: created, error } = await admin.auth.admin.createUser({
    email: d.email, password, email_confirm: true,
    app_metadata: { role: d.role, full_name: d.fullName, student_code: d.role === "student" ? d.studentCode || null : null, locale: d.locale },
  });
  if (error || !created.user) return { error: error?.message.includes("already") ? "exists" : "generic" };
  // memberships are written with the admin's own session so RLS + audit apply
  if (d.role === "student" && d.classId) await supabase.from("class_students").insert({ class_id: d.classId, student_id: created.user.id });
  if (d.role === "parent" && d.childId) await supabase.from("parent_student_links").insert({ parent_id: created.user.id, student_id: d.childId });
  revalidatePath("/portal/admin/users");
  return { ok: true, tempPassword: password };
}

export async function setActive(userId: string, active: boolean) {
  const supabase = await assertAdmin();
  if (!supabase || !z.guid().safeParse(userId).success) return;
  await supabase.from("profiles").update({ is_active: active }).eq("id", userId);
  if (!active) await createAdminClient().auth.admin.updateUserById(userId, { ban_duration: "876000h" });
  else await createAdminClient().auth.admin.updateUserById(userId, { ban_duration: "none" });
  revalidatePath("/portal/admin/users");
}
