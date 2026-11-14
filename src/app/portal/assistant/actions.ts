"use server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

export async function giveFeedback(messageId: string, helpful: boolean) {
  if (!z.guid().safeParse(messageId).success) return;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (user) await supabase.from("ai_feedback").upsert({ message_id: messageId, user_id: user.id, helpful });
}
export async function deleteConversation(id: string) {
  const supabase = await createClient();
  await supabase.from("ai_conversations").delete().eq("id", id);
}
