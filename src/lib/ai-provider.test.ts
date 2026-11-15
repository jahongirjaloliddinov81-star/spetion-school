import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
const { aiStatus, callModel, toAnthropicModel, toGatewayModel } = await import("./ai-provider");

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("AI provider", () => {
  it("converts model names between Anthropic and AI Gateway forms", () => {
    expect(toGatewayModel("claude-haiku-5-5")).toBe("anthropic/claude-haiku-5.5");
    expect(toGatewayModel("anthropic/claude-sonnet-5.5")).toBe("anthropic/claude-sonnet-5.5");
    expect(toAnthropicModel("anthropic/claude-sonnet-5.5")).toBe("claude-sonnet-5-5");
    expect(toAnthropicModel("claude-haiku-5-5")).toBe("claude-haiku-5-5");
  });

  it("is not connected without a key outside Vercel (assistant falls back to the site guide)", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", ""); vi.stubEnv("AI_GATEWAY_API_KEY", ""); vi.stubEnv("VERCEL", "");
    expect((await aiStatus()).provider).toBe("none");
    expect(await callModel("s", [{ role: "user", content: "hi" }])).toBeNull();
  });

  it("uses AI Gateway with the students' model by default and the teachers' model for teachers", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", ""); vi.stubEnv("AI_GATEWAY_API_KEY", "gw-test"); vi.stubEnv("AI_MODEL", ""); vi.stubEnv("AI_MODEL_TEACHER", "");
    const fetchMock = vi.fn().mockImplementation(async () => new Response(JSON.stringify({ content: [{ type: "text", text: "Salom" }] })));
    vi.stubGlobal("fetch", fetchMock);
    expect(await callModel("s", [{ role: "user", content: "hi" }], { user: "u1" })).toBe("Salom");
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://ai-gateway.vercel.sh/v1/messages");
    expect((init.headers as Record<string, string>).authorization).toBe("Bearer gw-test");
    const body = JSON.parse(init.body as string);
    expect(body.model).toBe("anthropic/claude-haiku-5.5");
    expect(body.metadata).toEqual({ user_id: "u1" });
    await callModel("s", [{ role: "user", content: "hi" }], { purpose: "teacher" });
    expect(JSON.parse(fetchMock.mock.calls[1][1].body as string).model).toBe("anthropic/claude-sonnet-5.5");
  });

  it("prefers a direct Anthropic key and reports provider errors with their status", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "sk-test"); vi.stubEnv("AI_MODEL", "anthropic/claude-haiku-5.5");
    const fetchMock = vi.fn().mockResolvedValue(new Response("no credit", { status: 402 }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(callModel("s", [{ role: "user", content: "hi" }])).rejects.toMatchObject({ status: 402 });
    expect(fetchMock.mock.calls[0][0]).toBe("https://api.anthropic.com/v1/messages");
    expect(JSON.parse(fetchMock.mock.calls[0][1].body as string).model).toBe("claude-haiku-5-5");
  });
});
