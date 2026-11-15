"use server";
import { AiProviderError, callModel } from "@/lib/ai-provider";
import { requireSession } from "@/lib/session";

export type AiTest = { ok?: boolean; ms?: number; reply?: string; error?: string; status?: number };

/** Sends one tiny question to the configured model so the administrator can see that AI works. */
export async function testAi(purpose: "learn" | "teacher"): Promise<AiTest> {
  await requireSession(["admin"]);
  const started = Date.now();
  try {
    const reply = await callModel("You are a connection test. Reply with exactly: OK", [{ role: "user", content: "Test" }], { purpose, maxTokens: 10 });
    if (reply === null) return { error: "notConfigured" };
    return { ok: true, ms: Date.now() - started, reply: reply.slice(0, 40) };
  } catch (e) {
    if (e instanceof AiProviderError) return { error: e.status === 401 || e.status === 403 ? "auth" : e.status === 402 ? "credits" : e.status === 429 ? "rate" : "provider", status: e.status };
    return { error: "network" };
  }
}
