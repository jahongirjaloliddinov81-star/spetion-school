import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { AI_HOURLY_LIMIT, buildSystemPrompt, siteGuide, type Source } from "@/lib/ai";
import { AiProviderError, callModel } from "@/lib/ai-provider";
import { embedQuery } from "@/lib/embeddings";
import { getStudentClass } from "@/lib/queries";

const body = z.object({ conversationId: z.guid().optional(), message: z.string().trim().min(1).max(4000), mode: z.enum(["learn", "teacher"]).default("learn"), subject: z.string().max(60).optional() });

export async function POST(req: NextRequest) {
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid" }, { status: 400 });
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "auth" }, { status: 401 });
  const [{ data: profile }, { data: prefs }] = await Promise.all([
    supabase.from("profiles").select("role").eq("id", user.id).single(),
    supabase.from("user_preferences").select("ui_locale").eq("user_id", user.id).maybeSingle(),
  ]);
  if (!profile) return NextResponse.json({ error: "auth" }, { status: 401 });
  const mode = profile.role === "teacher" || profile.role === "director" || profile.role === "admin" ? parsed.data.mode : "learn";

  const { data: used } = await supabase.rpc("ai_usage_last_hour");
  if (Number(used ?? 0) >= AI_HOURLY_LIMIT) return NextResponse.json({ error: "limit" }, { status: 429 });

  let conversationId = parsed.data.conversationId;
  if (!conversationId) {
    const { data, error } = await supabase.from("ai_conversations").insert({ user_id: user.id, mode, title: parsed.data.message.slice(0, 80) }).select("id").single();
    if (error || !data) return NextResponse.json({ error: "generic" }, { status: 500 });
    conversationId = data.id;
  }
  const { data: history } = await supabase.from("ai_messages").select("role, content").eq("conversation_id", conversationId).order("created_at", { ascending: false }).limit(10);
  const { error: insErr } = await supabase.rpc("add_ai_message", { p_conversation: conversationId, p_role: "user", p_content: parsed.data.message });
  if (insErr) return NextResponse.json({ error: "notAllowed" }, { status: 403 });

  const grade = profile.role === "student" ? (await getStudentClass(supabase, user.id))?.grade ?? null : null;
  // keyword + meaning search over approved material (meaning part is skipped if embeddings are unavailable)
  const embedding = await embedQuery(supabase, parsed.data.message);
  const { data: found } = await supabase.rpc("search_learning_content", { p_query: parsed.data.message.slice(0, 300), p_grade: grade, p_limit: 4, p_embedding: embedding });
  const sources = ((found ?? []) as Source[]).map((s) => ({ ...s, excerpt: s.excerpt.slice(0, 1800) }));
  const locale = (prefs?.ui_locale ?? "uz") as "en" | "uz" | "ru";
  const system = buildSystemPrompt({ role: profile.role, grade, locale, mode, subject: parsed.data.subject }, sources);
  const msgs = [...((history ?? []) as { role: "user" | "assistant"; content: string }[]).reverse(), { role: "user" as const, content: parsed.data.message }];

  let answer: string | null = null;
  let configured = true;
  try {
    answer = await callModel(system, msgs, { purpose: mode, user: user.id });
    if (answer === null) configured = false;
  } catch (e) {
    // record it for the administrator (e.g. 402 = AI credits used up, 401 = connection not set up)
    const status = e instanceof AiProviderError ? e.status : 0;
    const reason = e instanceof AiProviderError ? e.reason : "";
    await supabase.from("error_events").insert({ source: "server", message: `AI provider error ${status || "timeout/network"}${reason ? ` — ${reason}` : ""}`.slice(0, 500), path: "/api/assistant", user_id: user.id });
    return NextResponse.json({ error: "provider", conversationId }, { status: 502 });
  }
  const guide = siteGuide(parsed.data.message);
  if (!configured) {
    // No AI provider configured: still help with navigation and approved materials.
    answer = "";
  }
  const cited = sources.map((s) => ({ kind: s.kind, id: s.id, title: s.title }));
  if (answer) await supabase.rpc("add_ai_message", { p_conversation: conversationId, p_role: "assistant", p_content: answer, p_sources: cited });
  return NextResponse.json({ conversationId, answer, configured, sources: cited, guide: guide.map((g) => ({ href: g.href, key: g.key })) });
}
