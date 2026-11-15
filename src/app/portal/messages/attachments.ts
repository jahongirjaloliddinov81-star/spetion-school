"use client";
import { getBrowserClient } from "@/lib/supabase/client";
import type { AttachmentInput } from "./actions";

export const MAX_FILES = 3;
export const MAX_FILE_BYTES = 10 * 1024 * 1024;
export const ACCEPT = "application/pdf,image/jpeg,image/png,image/webp,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain";

/** Returns an error key, or null when the selection is fine. */
export function checkFiles(files: File[]): string | null {
  if (files.length > MAX_FILES) return "tooMany";
  if (files.some((f) => f.size > MAX_FILE_BYTES)) return "tooBig";
  if (files.some((f) => !ACCEPT.split(",").includes(f.type))) return "type";
  return null;
}

/** Uploads straight from the browser into message-files/{conversation}/{me}/… (protected by storage rules). */
export async function uploadAttachments(conversationId: string, files: File[]): Promise<AttachmentInput[] | null> {
  const sb = getBrowserClient();
  // the signed-in user's id names the folder; the storage rules check it again on upload
  const { data: { session } } = await sb.auth.getSession();
  const user = session?.user;
  if (!user) return null;
  const out: AttachmentInput[] = [];
  for (const f of files) {
    const safe = f.name.replace(/[^\w.\-]+/g, "_").slice(-80) || "file";
    const path = `${conversationId}/${user.id}/${crypto.randomUUID()}-${safe}`;
    const { error } = await sb.storage.from("message-files").upload(path, f, { contentType: f.type });
    if (error) return null;
    out.push({ path, name: f.name.slice(0, 200), type: f.type as AttachmentInput["type"], size: f.size });
  }
  return out;
}
