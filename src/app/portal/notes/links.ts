import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

/** Short-lived links for the `personal:` images referenced in a note body (only the owner's own files can be signed). */
export async function personalLinks(supabase: SupabaseClient, uid: string, body: string): Promise<Record<string, string>> {
  const paths = [...new Set([...body.matchAll(/personal:([\w/.-]+)/g)].map((m) => m[1]).filter((p) => p.startsWith(`${uid}/`)))];
  if (paths.length === 0) return {};
  const { data } = await supabase.storage.from("personal-files").createSignedUrls(paths, 3600);
  return Object.fromEntries((data ?? []).flatMap((d) => (d.signedUrl && d.path ? [[d.path, d.signedUrl] as const] : [])));
}
