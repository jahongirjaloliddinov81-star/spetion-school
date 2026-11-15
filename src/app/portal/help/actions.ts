"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

export type HelpState = { ok?: boolean; error?: string };
const uuid = z.guid();

export async function createTicket(_: HelpState, form: FormData): Promise<HelpState> {
  const parsed = z.object({
    categoryId: uuid, subjectId: z.union([uuid, z.literal("")]).optional(),
    title: z.string().trim().min(3).max(200), body: z.string().trim().min(3).max(5000),
    confidential: z.string().optional(), anonymous: z.string().optional(),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "invalid" };
  const p = parsed.data;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "auth" };
  const { data: cat } = await supabase.from("support_categories").select("is_safeguarding, allows_anonymous").eq("id", p.categoryId).single();
  const { data: cls } = await supabase.from("class_students").select("class_id, classes!inner(academic_years!inner(is_current))")
    .eq("student_id", user.id).eq("classes.academic_years.is_current", true).limit(1).maybeSingle();
  const { data, error } = await supabase.from("support_tickets").insert({
    requester_id: user.id, category_id: p.categoryId, subject_id: p.subjectId || null, title: p.title, body: p.body,
    is_confidential: Boolean(cat?.is_safeguarding) || p.confidential === "on",
    is_anonymous: Boolean(cat?.allows_anonymous) && p.anonymous === "on",
    class_id: cls?.class_id ?? null,
  }).select("id").single();
  if (error?.code === "P0429") return { error: "rate" };
  if (error || !data) return { error: "generic" };
  redirect(`/portal/help/${data.id}?created=1`);
}

export async function replyTicket(_: HelpState, form: FormData): Promise<HelpState> {
  const parsed = z.object({ ticketId: uuid, body: z.string().trim().min(1).max(5000), internal: z.string().optional() }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "invalid" };
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "auth" };
  const { error } = await supabase.from("support_messages").insert({
    ticket_id: parsed.data.ticketId, author_id: user.id, body: parsed.data.body, is_internal: parsed.data.internal === "on",
  });
  if (error) return { error: "generic" };
  revalidatePath(`/portal/help/${parsed.data.ticketId}`);
  return { ok: true };
}

const statuses = ["submitted", "under_review", "assigned", "in_progress", "waiting_for_student", "resolved", "closed"] as const;
export async function updateTicket(_: HelpState, form: FormData): Promise<HelpState> {
  const parsed = z.object({ ticketId: uuid, status: z.enum(statuses), assignToMe: z.string().optional() }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "invalid" };
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "auth" };
  const patch: Record<string, unknown> = { status: parsed.data.status };
  if (parsed.data.assignToMe === "on") patch.assigned_to = user.id;
  const { error } = await supabase.from("support_tickets").update(patch).eq("id", parsed.data.ticketId);
  if (error) return { error: error.code === "42501" ? "notAllowed" : "generic" };
  revalidatePath(`/portal/help/${parsed.data.ticketId}`);
  return { ok: true };
}
