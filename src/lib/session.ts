import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "./supabase/server";
import type { Preferences, Profile, Role } from "./types";

export const getSession = cache(async () => {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const [{ data: profile }, { data: prefs }] = await Promise.all([
    supabase.from("profiles").select("id, role, full_name, student_code, phone, avatar_path, bio, profile_completed").eq("id", user.id).single(),
    supabase.from("user_preferences").select("*").eq("user_id", user.id).maybeSingle(),
  ]);
  if (!profile) return null;
  return { supabase, user, profile: profile as Profile, prefs: (prefs ?? null) as Preferences | null };
});

export async function requireSession(roles?: Role[]) {
  const s = await getSession();
  if (!s) redirect("/login");
  if (roles && !roles.includes(s.profile.role)) redirect("/portal?denied=1");
  return s;
}

/**
 * The student whose records a page shows: the signed-in student, or, for a
 * parent, the selected linked child. RLS independently enforces the link.
 */
export async function resolveStudent(childParam?: string) {
  const s = await requireSession(["student", "parent"]);
  if (s.profile.role === "student") return { ...s, studentId: s.profile.id, children: [] as { id: string; full_name: string }[] };
  const { data } = await s.supabase
    .from("parent_student_links").select("student_id, profiles:student_id(id, full_name)").eq("parent_id", s.profile.id);
  const children = (data ?? []).map((r) => r.profiles as unknown as { id: string; full_name: string }).filter(Boolean);
  const preferred = s.prefs?.role_settings?.default_child;
  const chosen = children.find((c) => c.id === childParam) ?? children.find((c) => c.id === preferred) ?? children[0];
  if (!chosen) redirect("/portal?nochild=1");
  return { ...s, studentId: chosen.id, children };
}
