"use server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

export type ContactState = { ok?: boolean; error?: boolean };
const schema = z.object({
  name: z.string().trim().min(2).max(120),
  contact: z.string().trim().min(5).max(160),
  message: z.string().trim().min(5).max(3000),
});

export async function sendContactMessage(_: ContactState, form: FormData): Promise<ContactState> {
  if (form.get("website")) return { ok: true }; // honeypot: silently drop bots
  const parsed = schema.safeParse({ name: form.get("name"), contact: form.get("contact"), message: form.get("message") });
  if (!parsed.success) return { error: true };
  const supabase = await createClient();
  const { error } = await supabase.from("contact_messages").insert(parsed.data);
  return error ? { error: true } : { ok: true };
}
