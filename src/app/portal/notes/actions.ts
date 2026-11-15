"use server";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

export type MyNoteState = { ok?: boolean; error?: string };
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

async function ctx() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("auth");
  return { supabase, uid: user.id };
}

/** Creates or updates one of the signed-in user's private notes. */
export async function saveMyNote(_: MyNoteState, form: FormData): Promise<MyNoteState> {
  const p = z.object({
    id: z.guid().or(z.literal("")), title: z.string().trim().min(1).max(200), body: z.string().max(50000),
    folder: z.string().trim().max(60), subjectId: z.guid().or(z.literal("")),
  }).safeParse(Object.fromEntries(form));
  if (!p.success) return { error: "invalid" };
  const { supabase, uid } = await ctx();
  const row = { title: p.data.title, body: p.data.body, folder: p.data.folder || null, subject_id: p.data.subjectId || null, updated_at: new Date().toISOString() };
  if (!p.data.id) {
    const { data, error } = await supabase.from("student_notes").insert({ ...row, owner_id: uid }).select("id").single();
    if (error || !data) return { error: "generic" };
    revalidatePath("/portal/notes");
    redirect(`/portal/notes/${data.id}?saved=1`);
  }
  const { error } = await supabase.from("student_notes").update(row).eq("id", p.data.id).eq("owner_id", uid);
  revalidatePath("/portal/notes");
  return error ? { error: "generic" } : { ok: true };
}

export async function toggleFavourite(id: string, value: boolean) {
  if (!z.guid().safeParse(id).success) return;
  const { supabase, uid } = await ctx();
  await supabase.from("student_notes").update({ is_favourite: value }).eq("id", id).eq("owner_id", uid);
  revalidatePath("/portal/notes");
  revalidatePath(`/portal/notes/${id}`);
}

export async function deleteMyNote(id: string) {
  if (!z.guid().safeParse(id).success) return;
  const { supabase, uid } = await ctx();
  const { data: n } = await supabase.from("student_notes").select("body").eq("id", id).eq("owner_id", uid).maybeSingle();
  // remove the note's own images too
  const paths = [...(n?.body ?? "").matchAll(/personal:([\w/.-]+)/g)].map((m) => m[1]).filter((x) => x.startsWith(`${uid}/`));
  if (paths.length) await supabase.storage.from("personal-files").remove(paths);
  await supabase.from("student_notes").delete().eq("id", id).eq("owner_id", uid);
  revalidatePath("/portal/notes");
  redirect("/portal/notes");
}

/** Stores an image in the user's private folder; returns the reference to put in the note and a short-lived link. */
export async function uploadNoteImage(form: FormData): Promise<{ ref?: string; url?: string; error?: string }> {
  const file = form.get("image");
  if (!(file instanceof File) || file.size === 0) return { error: "invalid" };
  if (!IMAGE_TYPES.includes(file.type)) return { error: "type" };
  if (file.size > 5 * 1024 * 1024) return { error: "tooBig" };
  const { supabase, uid } = await ctx();
  const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
  const path = `${uid}/${randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from("personal-files").upload(path, file, { contentType: file.type });
  if (error) return { error: "generic" };
  const { data } = await supabase.storage.from("personal-files").createSignedUrl(path, 3600);
  return { ref: `personal:${path}`, url: data?.signedUrl };
}
