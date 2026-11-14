"use server";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { LOCALE_COOKIE } from "@/i18n/config";
import { createClient } from "@/lib/supabase/server";

const prefsSchema = z.object({
  theme: z.enum(["light", "dark", "system"]),
  accent: z.enum(["spetion", "royal", "violet", "emerald", "teal", "rose"]),
  density: z.enum(["compact", "comfortable"]),
  font_scale: z.number().min(0.85).max(1.4),
  reduced_motion: z.boolean(),
  sidebar_collapsed: z.boolean(),
  ui_locale: z.enum(["en", "uz", "ru"]),
  content_locale: z.enum(["en", "uz", "ru"]),
  dashboard_layout: z.array(z.object({ id: z.string().max(40), visible: z.boolean() })).max(20),
  notification_prefs: z.record(z.string().max(30), z.boolean()),
  role_settings: z.record(z.string().max(40), z.string().max(100)),
});
export type PrefsInput = z.infer<typeof prefsSchema>;

export async function savePreferences(input: PrefsInput): Promise<{ ok: boolean }> {
  const parsed = prefsSchema.safeParse(input);
  if (!parsed.success) return { ok: false };
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false };
  const { error } = await supabase.from("user_preferences").upsert({ user_id: user.id, ...parsed.data });
  if (error) return { ok: false };
  (await cookies()).set(LOCALE_COOKIE, parsed.data.ui_locale, { path: "/", maxAge: 31536000, sameSite: "lax" });
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function saveProfile(input: { phone: string; bio: string }): Promise<{ ok: boolean }> {
  const parsed = z.object({ phone: z.string().max(30), bio: z.string().max(600) }).safeParse(input);
  if (!parsed.success) return { ok: false };
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false };
  const { error } = await supabase.from("profiles").update({ phone: parsed.data.phone || null, bio: parsed.data.bio || null }).eq("id", user.id);
  return { ok: !error };
}
