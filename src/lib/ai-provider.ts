import "server-only";

/**
 * Which AI model answers, and how we reach it. Two ways, checked in this order:
 *  1. ANTHROPIC_API_KEY set → Anthropic's API directly.
 *  2. Otherwise Vercel AI Gateway: on Vercel the deployment proves who it is with an
 *     automatic OIDC token (no key to manage); AI_GATEWAY_API_KEY also works (e.g. locally).
 * Spending happens on the chosen account (Anthropic credits or Vercel AI Gateway credits).
 * With neither available the assistant still works as a site guide.
 *
 * Models: students → AI_MODEL (default Claude Haiku 5.5: fast, very cheap);
 *         teacher workspace → AI_MODEL_TEACHER (default Claude Sonnet 5.5: better long drafts).
 */
export type AiPurpose = "learn" | "teacher";
export interface AiStatus { provider: "anthropic" | "gateway" | "none"; model: string; teacherModel: string }

const DEFAULT_LEARN = "claude-haiku-5-5";
const DEFAULT_TEACHER = "claude-sonnet-5-5";

/** "claude-haiku-5-5" → "anthropic/claude-haiku-5.5" (AI Gateway ids); gateway ids pass through. */
export function toGatewayModel(model: string): string {
  if (model.includes("/")) return model;
  return `anthropic/${model.replace(/-(\d+)-(\d+)$/, "-$1.$2")}`;
}
/** "anthropic/claude-haiku-5.5" → "claude-haiku-5-5" (Anthropic API ids). */
export function toAnthropicModel(model: string): string {
  return model.replace(/^anthropic\//, "").replace(/-(\d+)\.(\d+)$/, "-$1-$2");
}

function modelFor(purpose: AiPurpose) {
  return purpose === "teacher" ? (process.env.AI_MODEL_TEACHER || DEFAULT_TEACHER) : (process.env.AI_MODEL || DEFAULT_LEARN);
}

async function gatewayToken(): Promise<string | null> {
  if (process.env.AI_GATEWAY_API_KEY) return process.env.AI_GATEWAY_API_KEY;
  if (!process.env.VERCEL) return null;   // the automatic token only exists on Vercel
  try {
    const { getVercelOidcToken } = await import("@vercel/oidc");
    return await getVercelOidcToken();
  } catch {
    return null;
  }
}

export async function aiStatus(): Promise<AiStatus> {
  const learn = modelFor("learn"); const teacher = modelFor("teacher");
  if (process.env.ANTHROPIC_API_KEY) return { provider: "anthropic", model: toAnthropicModel(learn), teacherModel: toAnthropicModel(teacher) };
  if (await gatewayToken()) return { provider: "gateway", model: toGatewayModel(learn), teacherModel: toGatewayModel(teacher) };
  return { provider: "none", model: toAnthropicModel(learn), teacherModel: toAnthropicModel(teacher) };
}

/** Thrown when the provider answers with an error; `status` helps the admin page explain it. */
export class AiProviderError extends Error {
  constructor(public status: number, public detail: string) { super(`AI provider error ${status}`); }
  /** The provider's own explanation (error type + message), e.g. "customer_verification_required: …". */
  get reason(): string {
    try {
      const e = (JSON.parse(this.detail) as { error?: { type?: string; message?: string } }).error;
      if (e) return [e.type, e.message].filter(Boolean).join(": ").slice(0, 240);
    } catch { /* not JSON */ }
    return this.detail.replace(/\s+/g, " ").trim().slice(0, 240);
  }
}

/**
 * Sends one conversation to the model. Returns null when no provider is configured.
 * `user` is an opaque id (never a name) so the provider can spot abuse without personal data.
 */
export async function callModel(system: string, messages: { role: "user" | "assistant"; content: string }[],
  opts: { purpose?: AiPurpose; maxTokens?: number; user?: string } = {}): Promise<string | null> {
  const purpose = opts.purpose ?? "learn";
  const key = process.env.ANTHROPIC_API_KEY;
  const token = key ? null : await gatewayToken();
  if (!key && !token) return null;
  const url = key ? "https://api.anthropic.com/v1/messages" : "https://ai-gateway.vercel.sh/v1/messages";
  const headers: Record<string, string> = { "content-type": "application/json", "anthropic-version": "2023-06-01" };
  if (key) headers["x-api-key"] = key; else headers.authorization = `Bearer ${token}`;
  const model = key ? toAnthropicModel(modelFor(purpose)) : toGatewayModel(modelFor(purpose));
  const res = await fetch(url, {
    method: "POST", headers,
    body: JSON.stringify({
      model, max_tokens: opts.maxTokens ?? (purpose === "teacher" ? 3000 : 1500), system, messages,
      ...(opts.user ? { metadata: { user_id: opts.user } } : {}),
    }),
    signal: AbortSignal.timeout(60_000),
  });
  if (!res.ok) throw new AiProviderError(res.status, (await res.text().catch(() => "")).slice(0, 300));
  const json = (await res.json()) as { content?: { type: string; text?: string }[] };
  return (json.content ?? []).filter((c) => c.type === "text").map((c) => c.text).join("\n").trim();
}
