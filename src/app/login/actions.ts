"use server";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { LOCALE_COOKIE } from "@/i18n/config";
import { isLoginEmail, toAuthEmail } from "@/lib/login";
import { createClient } from "@/lib/supabase/server";

export type AuthState = { error?: "invalid" | "rate" | "generic" | "email"; sent?: boolean; askAdmin?: boolean };

/** Sign in with a login (students, teachers, parents, director) or an e-mail (administrator). */
export async function signIn(_: AuthState, form: FormData): Promise<AuthState> {
  const email = toAuthEmail(String(form.get("identifier") ?? ""));
  const password = z.string().min(6).max(200).safeParse(form.get("password"));
  if (!email || !password.success) return { error: "invalid" };
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password: password.data });
  if (error) return { error: error.status === 429 ? "rate" : "invalid" };

  const { data: prefs } = await supabase.from("user_preferences").select("ui_locale").eq("user_id", data.user.id).maybeSingle();
  if (prefs?.ui_locale) (await cookies()).set(LOCALE_COOKIE, prefs.ui_locale, { path: "/", maxAge: 31536000, sameSite: "lax" });

  const next = String(form.get("next") ?? "");
  redirect(next.startsWith("/portal") ? next : "/portal");
}

export async function requestPasswordReset(_: AuthState, form: FormData): Promise<AuthState> {
  const value = toAuthEmail(String(form.get("email") ?? ""));
  // accounts with a login have no mailbox: only the administrator can give them a new password
  if (value && isLoginEmail(value)) return { askAdmin: true };
  const email = z.string().trim().email().safeParse(value);
  if (!email.success) return { error: "email" };
  const supabase = await createClient();
  const origin = process.env.NEXT_PUBLIC_SITE_URL ?? (await headers()).get("origin") ?? "";
  const { error } = await supabase.auth.resetPasswordForEmail(email.data, { redirectTo: `${origin}/auth/confirm?next=/auth/update-password` });
  if (error?.status === 429) return { error: "rate" };
  // Always report success so the form cannot be used to discover which emails have accounts.
  return { sent: true };
}

export async function updatePassword(_: AuthState, form: FormData): Promise<AuthState> {
  const pw = z.string().min(10).max(200).safeParse(form.get("password"));
  if (!pw.success || form.get("password") !== form.get("confirm")) return { error: "invalid" };
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: pw.data });
  if (error) return { error: "generic" };
  await supabase.rpc("mark_my_password_changed");   // the password the school issued is no longer valid
  redirect("/portal");
}
