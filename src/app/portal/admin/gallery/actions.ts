"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

export type GalleryState = { ok?: boolean; error?: string };
const text = z.string().trim().max(300);

/** Saves a gallery entry for a photo the browser has already uploaded, or for a video link. */
export async function addGalleryItem(_: GalleryState, form: FormData): Promise<GalleryState> {
  const p = z.object({
    kind: z.enum(["photo", "video"]), storagePath: z.string().regex(/^[0-9a-f-]{36}\.(jpg|jpeg|png|webp)$/).or(z.literal("")),
    videoUrl: z.string().url().startsWith("https://").or(z.literal("")), captionUz: text, captionRu: text, captionEn: text,
    takenOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).or(z.literal("")),
    showsStudents: z.enum(["on"]).optional(), consentConfirmed: z.enum(["on"]).optional(), publish: z.enum(["on"]).optional(),
  }).safeParse(Object.fromEntries(form));
  const supabase = await createClient();
  const uploaded = typeof form.get("storagePath") === "string" ? String(form.get("storagePath")) : "";
  // never leave an uploaded photo behind when the entry is not saved
  const fail = async (error: string) => { if (/^[0-9a-f-]{36}\.(jpg|jpeg|png|webp)$/.test(uploaded)) await supabase.storage.from("gallery").remove([uploaded]); return { error }; };
  if (!p.success) return fail("invalid");
  const d = p.data;
  if (d.kind === "photo" && !d.storagePath) return fail("noPhoto");
  if (d.kind === "video" && !d.videoUrl) return fail("noVideo");
  const shows = !!d.showsStudents;
  if (d.publish && shows && !d.consentConfirmed) return fail("consent");
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return fail("auth");
  const { error } = await supabase.from("gallery_items").insert({
    kind: d.kind, storage_path: d.kind === "photo" ? d.storagePath : null, video_url: d.kind === "video" ? d.videoUrl : null,
    caption: { uz: d.captionUz, ru: d.captionRu, en: d.captionEn }, taken_on: d.takenOn || null,
    shows_students: shows, consent_confirmed: !!d.consentConfirmed, is_published: !!d.publish, created_by: user.id,
  });
  if (error) return fail(error.code === "23514" ? "consent" : "generic");
  revalidatePath("/portal/admin/gallery");
  revalidatePath("/");
  return { ok: true };
}

export async function setPublished(id: string, value: boolean) {
  if (!z.guid().safeParse(id).success) return;
  const supabase = await createClient();
  await supabase.from("gallery_items").update({ is_published: value }).eq("id", id);
  revalidatePath("/portal/admin/gallery");
  revalidatePath("/");
}

export async function confirmConsent(id: string) {
  if (!z.guid().safeParse(id).success) return;
  const supabase = await createClient();
  await supabase.from("gallery_items").update({ consent_confirmed: true }).eq("id", id);
  revalidatePath("/portal/admin/gallery");
}

export async function deleteGalleryItem(id: string) {
  if (!z.guid().safeParse(id).success) return;
  const supabase = await createClient();
  const { data } = await supabase.from("gallery_items").select("storage_path").eq("id", id).maybeSingle();
  await supabase.from("gallery_items").delete().eq("id", id);
  if (data?.storage_path) await supabase.storage.from("gallery").remove([data.storage_path]);
  revalidatePath("/portal/admin/gallery");
  revalidatePath("/");
}
