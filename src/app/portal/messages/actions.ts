"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

export type MsgState = { error?: string; conversationId?: string; messageId?: string };

const attachment = z.object({
  path: z.string().max(400), name: z.string().trim().min(1).max(200),
  type: z.enum(["application/pdf", "image/jpeg", "image/png", "image/webp", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "text/plain"]),
  size: z.number().int().min(1).max(10 * 1024 * 1024),
});
export type AttachmentInput = z.infer<typeof attachment>;

/**
 * Records files the browser has already uploaded to message-files/{conversation}/{me}/…
 * for one of my messages. The database checks membership, authorship and the folder.
 */
export async function attachFiles(conversationId: string, messageId: string, files: AttachmentInput[]): Promise<{ error?: string }> {
  const p = z.object({ c: z.guid(), m: z.guid(), f: z.array(attachment).min(1).max(3) }).safeParse({ c: conversationId, m: messageId, f: files });
  if (!p.success) return { error: "invalid" };
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "auth" };
  if (!p.data.f.every((f) => f.path.startsWith(`${p.data.c}/${user.id}/`))) return { error: "invalid" };
  const { error } = await supabase.from("message_attachments").insert(p.data.f.map((f) => ({
    message_id: p.data.m, conversation_id: p.data.c, storage_path: f.path, file_name: f.name, mime_type: f.type, size_bytes: f.size,
  })));
  revalidatePath(`/portal/messages/${p.data.c}`);
  return error ? { error: "attach" } : {};
}
export async function startConversation(_: MsgState, form: FormData): Promise<MsgState> {
  const p = z.object({ recipient: z.guid(), subject: z.string().trim().min(1).max(200), body: z.string().trim().min(1).max(5000) }).safeParse(Object.fromEntries(form));
  if (!p.success) return { error: "invalid" };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("start_conversation", { p_recipient: p.data.recipient, p_subject: p.data.subject, p_body: p.data.body });
  if (error) return { error: error.code === "42501" ? "notAllowed" : error.code === "P0429" ? "rate" : "generic" };
  if (form.get("hasFiles") === "1") {
    // the browser uploads the files next and then opens the conversation
    const { data: first } = await supabase.from("messages").select("id").eq("conversation_id", data as string).order("created_at").limit(1).single();
    return { conversationId: data as string, messageId: first?.id };
  }
  redirect(`/portal/messages/${data}`);
}
export async function sendMessage(_: MsgState, form: FormData): Promise<MsgState> {
  const p = z.object({ conversationId: z.guid(), body: z.string().trim().min(1).max(5000) }).safeParse(Object.fromEntries(form));
  if (!p.success) return { error: "invalid" };
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "auth" };
  const { data, error } = await supabase.from("messages").insert({ conversation_id: p.data.conversationId, author_id: user.id, body: p.data.body }).select("id").single();
  if (error || !data) return { error: error?.code === "P0429" ? "rate" : "generic" };
  revalidatePath(`/portal/messages/${p.data.conversationId}`);
  return { conversationId: p.data.conversationId, messageId: data.id };
}
