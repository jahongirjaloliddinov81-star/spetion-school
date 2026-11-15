"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { MAX_DOC_CHARS, chunkText } from "@/lib/doc-chunks";
import { indexDocument } from "@/lib/embeddings";

export type DocResult = { ok?: boolean; chunks?: number; pending?: number; error?: string };
const MAX_BYTES = 4 * 1024 * 1024;   // Vercel request limit is 4.5 MB

/** Reads the text out of an uploaded PDF, Word (.docx), Markdown or text file. */
async function extract(file: File): Promise<string | null> {
  const name = file.name.toLowerCase();
  const buf = new Uint8Array(await file.arrayBuffer());
  if (name.endsWith(".pdf") || file.type === "application/pdf") {
    const { extractText, getDocumentProxy } = await import("unpdf");
    const pdf = await getDocumentProxy(buf);
    const { text } = await extractText(pdf, { mergePages: false });
    return (Array.isArray(text) ? text : [text]).join("\n\n");
  }
  if (name.endsWith(".docx")) {
    const mammoth = await import("mammoth");
    const { value } = await mammoth.extractRawText({ buffer: Buffer.from(buf) });
    return value;
  }
  if (name.endsWith(".txt") || name.endsWith(".md") || file.type.startsWith("text/")) return new TextDecoder("utf-8").decode(buf);
  return null;
}

export async function uploadDocument(_: DocResult, form: FormData): Promise<DocResult> {
  const p = z.object({
    title: z.string().trim().min(2).max(200), subjectId: z.guid().or(z.literal("")), grade: z.string(),
    locale: z.enum(["uz", "ru", "en"]), text: z.string().max(MAX_DOC_CHARS).optional(),
  }).safeParse(Object.fromEntries([...form.entries()].filter(([, v]) => typeof v === "string")));
  if (!p.success) return { error: "invalid" };
  const file = form.get("file");
  let raw = p.data.text?.trim() ?? "";
  let sourceName = "";
  if (file instanceof File && file.size > 0) {
    if (file.size > MAX_BYTES) return { error: "tooBig" };
    try {
      const got = await extract(file);
      if (got === null) return { error: "type" };
      raw = got;
      sourceName = file.name.slice(0, 200);
    } catch {
      return { error: "unreadable" };
    }
  }
  const chunks = chunkText(raw.slice(0, MAX_DOC_CHARS));
  if (chunks.length === 0) return { error: "empty" };

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "auth" };
  const { data: doc, error } = await supabase.from("ai_documents").insert({
    title: p.data.title, subject_id: p.data.subjectId || null, grade: p.data.grade ? Number(p.data.grade) : null,
    locale: p.data.locale, source_name: sourceName, char_count: chunks.reduce((n, c) => n + c.length, 0), uploaded_by: user.id,
  }).select("id").single();
  if (error || !doc) return { error: "generic" };
  for (let i = 0; i < chunks.length; i += 200) {
    const { error: e } = await supabase.from("ai_document_chunks").insert(chunks.slice(i, i + 200).map((content, k) => ({ document_id: doc.id, idx: i + k, content })));
    if (e) { await supabase.from("ai_documents").delete().eq("id", doc.id); return { error: "generic" }; }
  }
  const pending = await indexDocument(supabase, doc.id);   // meaning vectors; keyword search works regardless
  revalidatePath("/portal/assistant/documents");
  return { ok: true, chunks: chunks.length, pending };
}

export async function setDocumentStatus(id: string, status: "approved" | "archived" | "in_review") {
  if (!z.guid().safeParse(id).success) return;
  const supabase = await createClient();
  await supabase.from("ai_documents").update({ status }).eq("id", id);
  if (status === "approved") await indexDocument(supabase, id);
  revalidatePath("/portal/assistant/documents");
}

/** Creates any missing meaning vectors for a document (button for reviewers). */
export async function reindexDocument(id: string) {
  if (!z.guid().safeParse(id).success) return;
  const supabase = await createClient();
  await indexDocument(supabase, id);
  revalidatePath("/portal/assistant/documents");
}

export async function deleteDocument(id: string) {
  if (!z.guid().safeParse(id).success) return;
  const supabase = await createClient();
  await supabase.from("ai_documents").delete().eq("id", id);
  revalidatePath("/portal/assistant/documents");
}
