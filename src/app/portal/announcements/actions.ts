"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

export type AnnState = { error?: string };
export async function createAnnouncement(_: AnnState, form: FormData): Promise<AnnState> {
  const parsed = z.object({
    title: z.string().trim().min(3).max(200), body: z.string().trim().min(3).max(10000),
    audience: z.enum(["everyone", "students", "teachers", "parents", "classes"]),
    emergency: z.string().optional(), isPublic: z.string().optional(),
  }).safeParse(Object.fromEntries(form));
  const classIds = form.getAll("classIds").map(String).filter((x) => /^[0-9a-f-]{36}$/.test(x));
  if (!parsed.success || (parsed.data.audience === "classes" && classIds.length === 0)) return { error: "invalid" };
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "auth" };
  const { data, error } = await supabase.from("announcements").insert({
    author_id: user.id, title: parsed.data.title, body: parsed.data.body, audience: parsed.data.audience,
    class_ids: parsed.data.audience === "classes" ? classIds : [], is_emergency: parsed.data.emergency === "on", is_public: parsed.data.isPublic === "on",
  }).select("id").single();
  if (error || !data) return { error: error?.code === "42501" ? "notAllowed" : "generic" };
  redirect(`/portal/announcements/${data.id}`);
}
