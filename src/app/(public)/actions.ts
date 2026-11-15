"use server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { visitorKey } from "@/lib/rate-limit";

export type ContactState = { ok?: boolean; error?: boolean; rate?: boolean };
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
  // At most 5 messages per visitor per hour (plus a global limit enforced by the database).
  // The per-visitor check runs with the server-only key; visitors cannot call it directly.
  const { data: allowed } = await createAdminClient().rpc("check_rate_limit", { p_key: await visitorKey(), p_max: 5, p_window: 3600 });
  if (allowed === false) return { error: true, rate: true };
  const { error } = await supabase.from("contact_messages").insert(parsed.data);
  if (error?.code === "P0429") return { error: true, rate: true };
  return error ? { error: true } : { ok: true };
}
