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
