"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

export async function addResource(_: { ok?: boolean; error?: string }, form: FormData): Promise<{ ok?: boolean; error?: string }> {
  const p = z.object({
    title: z.string().trim().min(2).max(200), author: z.string().max(120), description: z.string().max(1000),
    kind: z.enum(["book", "textbook", "workbook", "reference", "article", "worksheet", "presentation", "video", "mock_exam", "other"]),
    subjectId: z.guid().or(z.literal("")), grade: z.string(), classId: z.guid().or(z.literal("")), locale: z.enum(["", "en", "uz", "ru"]),
    url: z.string().url().startsWith("https://").or(z.literal("")), storagePath: z.string().max(400).optional(),
  }).safeParse(Object.fromEntries(form));
  if (!p.success) return { error: "invalid" };
  const d = p.data;
  if (!d.url && !d.storagePath) return { error: "noFile" };
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "auth" };
  const { error } = await supabase.from("library_items").insert({
    title: d.title, author: d.author || null, description: d.description, kind: d.kind, subject_id: d.subjectId || null,
    grade: d.grade ? Number(d.grade) : null, class_id: d.classId || null, locale: d.locale || null, url: d.url || null,
    storage_path: d.storagePath || null, is_published: true, created_by: user.id,
  });
  revalidatePath("/portal/library");
  return error ? { error: "generic" } : { ok: true };
}
export async function removeResource(id: string) {
  const supabase = await createClient();
  await supabase.from("library_items").delete().eq("id", id);
  revalidatePath("/portal/library");
}

/** Adds or removes a library item or study note on the signed-in user's shelf. */
export async function toggleBookmark(kind: "item" | "note", id: string) {
  if (!z.guid().safeParse(id).success) return;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;
  const col = kind === "item" ? "library_item_id" : "study_note_id";
  const { data: existing } = await supabase.from("bookmarks").select("id").eq(col, id).eq("user_id", user.id).maybeSingle();
  if (existing) await supabase.from("bookmarks").delete().eq("id", existing.id);
  else await supabase.from("bookmarks").insert({ user_id: user.id, [col]: id });
  revalidatePath("/portal/library");
  revalidatePath(`/portal/study-notes/${id}`);
}

/** Saves how far the user has got with a book (0–100 %). */
export async function setProgress(itemId: string, percent: number) {
  if (!z.guid().safeParse(itemId).success || ![0, 25, 50, 75, 100].includes(percent)) return { error: "invalid" };
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "auth" };
  const { error } = await supabase.from("reading_progress").upsert({ user_id: user.id, library_item_id: itemId, percent }, { onConflict: "user_id,library_item_id" });
  revalidatePath("/portal/library");
  return error ? { error: "generic" } : { ok: true };
}
