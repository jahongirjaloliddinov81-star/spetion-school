"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

export async function createEvent(_: { error?: string }, form: FormData): Promise<{ error?: string }> {
  const p = z.object({
    title: z.string().trim().min(2).max(200), description: z.string().max(3000), kind: z.enum(["event", "exam", "holiday", "meeting", "competition", "deadline"]),
    start: z.string().min(10), end: z.string().min(10), classId: z.guid().or(z.literal("")), isPublic: z.string().optional(), inviteParents: z.string().optional(),
  }).safeParse(Object.fromEntries(form));
  if (!p.success) return { error: "invalid" };
  const d = p.data;
  const s = new Date(`${d.start}:00+05:00`), e = new Date(`${d.end}:00+05:00`);
  if (!(e >= s)) return { error: "dates" };
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "auth" };
  const { data, error } = await supabase.from("calendar_events").insert({ title: d.title, description: d.description || null, kind: d.kind, starts_at: s.toISOString(), ends_at: e.toISOString(),
    class_id: d.classId || null, is_public: d.isPublic === "on", created_by: user.id }).select("id").single();
  if (error || !data) return { error: error?.code === "42501" ? "notAllowed" : "generic" };
  if (d.inviteParents === "on") {
    const { data: parents } = await supabase.from("parent_student_links").select("parent_id, student_id");
    const { data: inClass } = d.classId ? await supabase.from("class_students").select("student_id").eq("class_id", d.classId) : { data: null };
    const allowed = inClass ? new Set((inClass as { student_id: string }[]).map((x) => x.student_id)) : null;
    const ids = [...new Set(((parents ?? []) as { parent_id: string; student_id: string }[]).filter((x) => !allowed || allowed.has(x.student_id)).map((x) => x.parent_id))];
    if (ids.length) await supabase.from("event_participants").insert(ids.map((uid) => ({ event_id: data.id, user_id: uid })));
  }
  redirect(`/portal/calendar/${data.id}`);
}
export async function respond(eventId: string, form: FormData) {
  const response = String(form.get("response"));
  if (!["yes", "no", "alternative"].includes(response)) return;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;
  await supabase.from("event_participants").update({ response, note: String(form.get("note") ?? "").slice(0, 500) || null, updated_at: new Date().toISOString() }).eq("event_id", eventId).eq("user_id", user.id);
  revalidatePath(`/portal/calendar/${eventId}`);
}
export async function deleteEvent(eventId: string) {
  const supabase = await createClient();
  await supabase.from("calendar_events").delete().eq("id", eventId);
  redirect("/portal/calendar");
}
