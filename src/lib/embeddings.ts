import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Meaning vectors ("embeddings") for semantic search, produced by the `embed`
 * Supabase Edge Function (built-in gte-small model, 384 numbers per text).
 *
 * Everything here is best-effort: if the function is not deployed, slow or
 * failing, the callers simply fall back to keyword search. Nothing breaks.
 */
export const EMBED_DIM = 384;
const BATCH = 16;

export function toVectorText(v: number[]): string {
  return `[${v.map((x) => (Number.isFinite(x) ? Number(x.toFixed(6)) : 0)).join(",")}]`;
}

function valid(v: unknown): v is number[] {
  return Array.isArray(v) && v.length === EMBED_DIM && v.every((x) => typeof x === "number" && Number.isFinite(x));
}

/** Returns one vector per text, or null when embeddings are unavailable. Uses the signed-in user's session. */
export async function embedTexts(supabase: SupabaseClient, texts: string[], timeoutMs = 8000): Promise<number[][] | null> {
  if (process.env.EMBEDDINGS === "off" || texts.length === 0) return null;
  const out: number[][] = [];
  const started = Date.now();
  for (let i = 0; i < texts.length; i += BATCH) {
    const left = timeoutMs - (Date.now() - started);
    if (left <= 0) return null;
    try {
      const res = await Promise.race([
        supabase.functions.invoke("embed", { body: { input: texts.slice(i, i + BATCH) } }),
        new Promise<null>((r) => setTimeout(() => r(null), left)),
      ]);
      const vectors = (res as { data?: { embeddings?: unknown[] } } | null)?.data?.embeddings;
      if (!Array.isArray(vectors) || !vectors.every(valid)) return null;
      out.push(...vectors);
    } catch {
      return null;
    }
  }
  return out;
}

/** Embeds a search question. */
export async function embedQuery(supabase: SupabaseClient, text: string): Promise<string | null> {
  const v = await embedTexts(supabase, [text.slice(0, 1000)], 4000);
  return v ? toVectorText(v[0]) : null;
}

/**
 * Embeds the chunks of a document that have no vector yet, within a time budget.
 * Returns how many chunks still need a vector afterwards.
 */
export async function indexDocument(supabase: SupabaseClient, documentId: string, budgetMs = 20000): Promise<number> {
  const started = Date.now();
  for (;;) {
    const { data } = await supabase.from("ai_document_chunks").select("idx, content").eq("document_id", documentId).is("embedding", null).order("idx").limit(BATCH);
    const chunks = (data ?? []) as { idx: number; content: string }[];
    if (chunks.length === 0) return 0;
    const left = budgetMs - (Date.now() - started);
    if (left < 1500) break;
    const vectors = await embedTexts(supabase, chunks.map((c) => c.content), Math.min(left, 8000));
    if (!vectors) break;
    const { error } = await supabase.rpc("store_chunk_embeddings", { p_document: documentId, p_idx: chunks.map((c) => c.idx), p_vectors: vectors.map(toVectorText) });
    if (error) break;
  }
  const { count } = await supabase.from("ai_document_chunks").select("idx", { count: "exact", head: true }).eq("document_id", documentId).is("embedding", null);
  return count ?? 0;
}

/** Embeds a study note (title + summary + start of the text). Best-effort. */
export async function indexNote(supabase: SupabaseClient, noteId: string): Promise<boolean> {
  const { data: text } = await supabase.rpc("note_embedding_text", { p_note: noteId });
  if (typeof text !== "string" || !text.trim()) return false;
  const v = await embedTexts(supabase, [text], 6000);
  if (!v) return false;
  const { error } = await supabase.rpc("store_note_embedding", { p_note: noteId, p_vector: toVectorText(v[0]) });
  return !error;
}
