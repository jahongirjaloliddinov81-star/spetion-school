"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { indexNote } from "@/lib/embeddings";
import { createClient } from "@/lib/supabase/server";

export type NoteState = { error?: string; ok?: boolean };
const schema = z.object({
  id: z.guid().optional().or(z.literal("")), subjectId: z.guid(), grade: z.coerce.number().int().min(1).max(11),
  locale: z.enum(["en", "uz", "ru"]), title: z.string().trim().min(2).max(200), summary: z.string().max(600), content: z.string().max(60000),
  aiAssisted: z.string().optional(), intent: z.enum(["draft", "in_review", "published", "archived"]),
});
export async function saveNote(_: NoteState, form: FormData): Promise<NoteState> {
  const p = schema.safeParse(Object.fromEntries(form));
  if (!p.success) return { error: "invalid" };
  const d = p.data;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "auth" };
  const row = { subject_id: d.subjectId, grade: d.grade, locale: d.locale, title: d.title, summary: d.summary, content_md: d.content, ai_assisted: d.aiAssisted === "on" };
  let id = d.id || "";
  if (!id) {
    const { data, error } = await supabase.from("study_notes").insert({ ...row, author_id: user.id, status: d.intent === "published" ? "in_review" : d.intent }).select("id").single();
    if (error || !data) return { error: error?.code === "42501" ? "notAllowed" : "generic" };
    id = data.id;
    await indexNote(supabase, id);
    if (d.intent !== "published") redirect(`/portal/study-notes/${id}/edit?saved=1`);
  }
  // publishing is checked by the database: only content reviewers can publish, and never their own unreviewed AI draft by accident
  const { error } = await supabase.from("study_notes").update({ ...row, status: d.intent }).eq("id", id);
  if (error) return { error: error.code === "42501" ? "notReviewer" : "generic" };
  await indexNote(supabase, id);   // keep the meaning vector in step with the text (best-effort)
  revalidatePath("/portal/study-notes");
  if (!d.id) redirect(`/portal/study-notes/${id}/edit?saved=1`);
  return { ok: true };
}
