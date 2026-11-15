// Supabase Edge Function: turns text into 384-number "meaning vectors" for the AI assistant's search.
// Uses Supabase's built-in gte-small model, so no external AI key is needed.
// Only signed-in users of the school platform may call it.
import { createClient } from "jsr:@supabase/supabase-js@2";

// deno-lint-ignore no-explicit-any
const session = new (globalThis as any).Supabase.ai.Session("gte-small");

const MAX_ITEMS = 16;
const MAX_CHARS = 4000;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "method" }, 405);

  // The gateway has already checked that the token is valid; make sure it belongs to a real user.
  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
  });
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return json({ error: "auth" }, 401);

  let input: unknown;
  try {
    input = (await req.json())?.input;
  } catch {
    return json({ error: "body" }, 400);
  }
  if (!Array.isArray(input) || input.length === 0 || input.length > MAX_ITEMS || !input.every((s) => typeof s === "string")) {
    return json({ error: "input" }, 400);
  }

  const embeddings: number[][] = [];
  for (const text of input as string[]) {
    const out = await session.run(text.slice(0, MAX_CHARS), { mean_pool: true, normalize: true });
    embeddings.push(Array.from(out as ArrayLike<number>));
  }
  return json({ embeddings });
});
