"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

export type MsgState = { error?: string };
export async function startConversation(_: MsgState, form: FormData): Promise<MsgState> {
  const p = z.object({ recipient: z.guid(), subject: z.string().trim().min(1).max(200), body: z.string().trim().min(1).max(5000) }).safeParse(Object.fromEntries(form));
  if (!p.success) return { error: "invalid" };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("start_conversation", { p_recipient: p.data.recipient, p_subject: p.data.subject, p_body: p.data.body });
  if (error) return { error: error.code === "42501" ? "notAllowed" : "generic" };
  redirect(`/portal/messages/${data}`);
}
export async function sendMessage(_: MsgState, form: FormData): Promise<MsgState> {
  const p = z.object({ conversationId: z.guid(), body: z.string().trim().min(1).max(5000) }).safeParse(Object.fromEntries(form));
  if (!p.success) return { error: "invalid" };
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "auth" };
  const { error } = await supabase.from("messages").insert({ conversation_id: p.data.conversationId, author_id: user.id, body: p.data.body });
  if (error) return { error: "generic" };
  revalidatePath(`/portal/messages/${p.data.conversationId}`);
  return {};
}
