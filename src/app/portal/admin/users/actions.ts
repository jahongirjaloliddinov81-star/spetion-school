"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { LOGIN_DOMAIN, LOGIN_RE, generatePassword } from "@/lib/login";

export type UserState = { ok?: boolean; error?: string; tempPassword?: string; login?: string; fullName?: string };

async function assertAdmin() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data } = await supabase.from("profiles").select("role, is_active").eq("id", user.id).single();
  return data?.role === "admin" && data.is_active ? supabase : null;
}

export async function createUser(_: UserState, form: FormData): Promise<UserState> {
  const supabase = await assertAdmin();
  if (!supabase) return { error: "notAllowed" };
  const p = z.object({
    method: z.enum(["login", "email"]), login: z.string().trim().toLowerCase().max(32).optional(),
    email: z.string().trim().toLowerCase().max(200).optional(), fullName: z.string().trim().min(2).max(120),
    password: z.string().max(72).optional(),
    role: z.enum(["student", "teacher", "parent", "director", "admin"]), studentCode: z.string().trim().max(40).optional(),
    classId: z.guid().or(z.literal("")).optional(), childId: z.guid().or(z.literal("")).optional(),
    homeroomClassId: z.guid().or(z.literal("")).optional(), locale: z.enum(["uz", "en", "ru"]),
  }).safeParse(Object.fromEntries(form));
  if (!p.success) return { error: "invalid" };
  const d = p.data;
  // the administrator always signs in with a real e-mail; everyone else may use a login
  const method = d.role === "admin" ? "email" : d.method;
  let email: string;
  if (method === "login") {
    if (!d.login || !LOGIN_RE.test(d.login)) return { error: "login" };
    email = `${d.login}@${LOGIN_DOMAIN}`;
  } else {
    if (!d.email || !z.string().email().safeParse(d.email).success || d.email.endsWith(`@${LOGIN_DOMAIN}`)) return { error: "email" };
    email = d.email;
  }
  const password = d.password?.trim() || generatePassword();
  if (password.length < 8) return { error: "password" };
  const admin = createAdminClient();
  const { data: created, error } = await admin.auth.admin.createUser({
    email, password, email_confirm: true,
    app_metadata: { role: d.role, full_name: d.fullName, student_code: d.role === "student" ? d.studentCode || null : null, locale: d.locale, login: method === "login" ? d.login : null },
  });
  if (error || !created.user) return { error: error?.message.includes("already") ? (method === "login" ? "loginTaken" : "exists") : "generic" };
  // memberships are written with the admin's own session so RLS + audit apply
  if (d.role === "student" && d.classId) await supabase.from("class_students").insert({ class_id: d.classId, student_id: created.user.id });
  if (d.role === "parent" && d.childId) await supabase.from("parent_student_links").insert({ parent_id: created.user.id, student_id: d.childId });
  if (d.role === "teacher" && d.homeroomClassId) await supabase.from("class_supervisors").upsert({ class_id: d.homeroomClassId, teacher_id: created.user.id }, { onConflict: "class_id" });
  // encrypted copy so the administrator can look the password up later (see Student logins)
  if (method === "login") await supabase.rpc("admin_store_credential", { p_user: created.user.id, p_login: d.login, p_password: password });
  revalidatePath("/portal/admin/users");
  return { ok: true, tempPassword: password, login: method === "login" ? d.login : email, fullName: d.fullName };
}

export async function setActive(userId: string, active: boolean) {
  const supabase = await assertAdmin();
  if (!supabase || !z.guid().safeParse(userId).success) return;
  await supabase.from("profiles").update({ is_active: active }).eq("id", userId);
  if (!active) await createAdminClient().auth.admin.updateUserById(userId, { ban_duration: "876000h" });
  else await createAdminClient().auth.admin.updateUserById(userId, { ban_duration: "none" });
  revalidatePath("/portal/admin/users");
}

/** Gives a user a new password (people who sign in with a login have no e-mail for a reset link). */
export async function resetUserPassword(userId: string): Promise<{ password?: string; error?: string }> {
  const supabase = await assertAdmin();
  if (!supabase || !z.guid().safeParse(userId).success) return { error: "notAllowed" };
  const password = generatePassword();
  const { error } = await createAdminClient().auth.admin.updateUserById(userId, { password });
  if (error) return { error: "generic" };
  const { data: p } = await supabase.from("profiles").select("login").eq("id", userId).single();
  if (p?.login) await supabase.rpc("admin_store_credential", { p_user: userId, p_login: p.login, p_password: password });
  return { password };   // Supabase Auth records the change in its own audit log
}
