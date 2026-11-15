/**
 * Splits extracted document text into search-sized chunks for the AI assistant.
 * Paragraph boundaries are kept where possible; very long paragraphs are split
 * at sentence ends, and as a last resort at the size limit.
 */
export const CHUNK_SIZE = 1500;
export const MAX_DOC_CHARS = 300_000;

export function normaliseText(raw: string): string {
  return raw
    .replace(/\r\n?/g, "\n")
    .replace(/\u0000/g, "")
    .replace(/[ \t\f\v]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function splitLong(p: string, size: number): string[] {
  const out: string[] = [];
  const sentences = p.match(/[^.!?…]+[.!?…]+["»”)]*\s*|[^.!?…]+$/g) ?? [p];
  let cur = "";
  for (const s of sentences) {
    if ((cur + s).length > size && cur) { out.push(cur.trim()); cur = ""; }
    if (s.length > size) {
      for (let i = 0; i < s.length; i += size) out.push(s.slice(i, i + size).trim());
      continue;
    }
    cur += s;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

export function chunkText(text: string, size = CHUNK_SIZE): string[] {
  const paras = normaliseText(text).split(/\n\n/).map((p) => p.trim()).filter(Boolean);
  const chunks: string[] = [];
  let cur = "";
  for (const p of paras) {
    const pieces = p.length > size ? splitLong(p, size) : [p];
    for (const piece of pieces) {
      if (cur && (cur.length + piece.length + 2) > size) { chunks.push(cur); cur = ""; }
      cur = cur ? `${cur}\n\n${piece}` : piece;
    }
  }
  if (cur) chunks.push(cur);
  return chunks.filter((c) => c.length > 0);
}
