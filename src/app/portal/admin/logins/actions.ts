"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

export type Cred = { login: string; password: string | null; fullName?: string; className?: string };
export type PoolState = { error?: "notAllowed" | "invalid" | "noFree" | "generic"; created?: Cred[]; taken?: Cred };

async function adminClient() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data } = await supabase.from("profiles").select("role, is_active").eq("id", user.id).single();
  return data?.role === "admin" && data.is_active ? supabase : null;
}

/** Creates ready-made student accounts for a class (the database generates logins and passwords). */
export async function createLogins(_: PoolState, form: FormData): Promise<PoolState> {
  const supabase = await adminClient();
  if (!supabase) return { error: "notAllowed" };
  const p = z.object({ classId: z.guid(), count: z.coerce.number().int().min(1).max(60) }).safeParse(Object.fromEntries(form));
  if (!p.success) return { error: "invalid" };
  const { data, error } = await supabase.rpc("create_student_logins", { p_class: p.data.classId, p_count: p.data.count });
  if (error) return { error: "generic" };
  revalidatePath("/portal/admin/logins");
  return { created: ((data ?? []) as { login: string; password: string }[]).map((r) => ({ login: r.login, password: r.password })) };
}

/** Hands out one unused account of the class (chosen at random) and marks it as given. */
export async function takeFreeLogin(_: PoolState, form: FormData): Promise<PoolState> {
  const supabase = await adminClient();
  if (!supabase) return { error: "notAllowed" };
  const p = z.guid().safeParse(form.get("classId"));
  if (!p.success) return { error: "invalid" };
  const { data, error } = await supabase.rpc("take_free_login", { p_class: p.data });
  if (error) return { error: error.code === "P0002" ? "noFree" : "generic" };
  const r = (data ?? [])[0] as { login: string; password: string; class_name: string } | undefined;
  if (!r) return { error: "noFree" };
  revalidatePath("/portal/admin/logins");
  return { taken: { login: r.login, password: r.password, className: r.class_name } };
}

/** Password of one account (every lookup is written to the audit log by the database). */
export async function revealPassword(userId: string): Promise<{ password?: string | null; error?: string }> {
  const supabase = await adminClient();
  if (!supabase || !z.guid().safeParse(userId).success) return { error: "notAllowed" };
  const { data, error } = await supabase.rpc("find_logins", { p_user: userId });
  if (error) return { error: "generic" };
  return { password: ((data ?? [])[0] as { password: string | null } | undefined)?.password ?? null };
}

/** All logins and passwords of a class, for a printable sheet. */
export async function classSheet(classId: string): Promise<{ rows?: Cred[]; error?: string }> {
  const supabase = await adminClient();
  if (!supabase || !z.guid().safeParse(classId).success) return { error: "notAllowed" };
  const { data, error } = await supabase.rpc("find_logins", { p_class: classId });
  if (error) return { error: "generic" };
  return { rows: ((data ?? []) as { login: string; password: string | null; full_name: string; class_name: string }[])
    .map((r) => ({ login: r.login, password: r.password, fullName: r.full_name, className: r.class_name })) };
}
