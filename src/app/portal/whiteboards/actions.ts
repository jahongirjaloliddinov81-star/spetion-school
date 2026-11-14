"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

async function db() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("auth");
  return { supabase, uid: user.id };
}
export async function createBoard(_: { error?: string }, form: FormData): Promise<{ error?: string }> {
  const p = z.object({ title: z.string().trim().min(1).max(200), classSubject: z.string().regex(/^[0-9a-f-]{36}:[0-9a-f-]{36}$/), topic: z.string().max(200) }).safeParse(Object.fromEntries(form));
  if (!p.success) return { error: "invalid" };
  const [classId, subjectId] = p.data.classSubject.split(":");
  const { supabase, uid } = await db();
  const { data, error } = await supabase.from("whiteboards").insert({ owner_id: uid, class_id: classId, subject_id: subjectId, title: p.data.title, topic: p.data.topic || null }).select("id").single();
  if (error || !data) return { error: "generic" };
  await supabase.from("whiteboard_versions").insert({ board_id: data.id, version: 1, data: { pages: [{ bg: "grid", items: [] }] }, created_by: uid });
  redirect(`/portal/whiteboards/${data.id}`);
}
export async function saveBoard(boardId: string, data: unknown): Promise<boolean> {
  if (!z.guid().safeParse(boardId).success) return false;
  const json = JSON.stringify(data);
  if (json.length > 8_000_000 || !z.object({ pages: z.array(z.object({ bg: z.string(), items: z.array(z.record(z.string(), z.unknown())) })).min(1).max(50) }).safeParse(data).success) return false;
  const { supabase, uid } = await db();
  const { data: last } = await supabase.from("whiteboard_versions").select("version").eq("board_id", boardId).order("version", { ascending: false }).limit(1).maybeSingle();
  const { error } = await supabase.from("whiteboard_versions").insert({ board_id: boardId, version: (last?.version ?? 0) + 1, data, created_by: uid });
  if (!error) await supabase.from("whiteboards").update({ updated_at: new Date().toISOString() }).eq("id", boardId);
  return !error;
}
export async function setShared(boardId: string, shared: boolean) {
  const { supabase } = await db();
  await supabase.from("whiteboards").update({ is_shared: shared }).eq("id", boardId);
  revalidatePath(`/portal/whiteboards/${boardId}`);
}
export async function restoreVersion(boardId: string, version: number) {
  const { supabase } = await db();
  const { data } = await supabase.from("whiteboard_versions").select("data").eq("board_id", boardId).eq("version", version).single();
  if (data) await saveBoard(boardId, data.data);
  revalidatePath(`/portal/whiteboards/${boardId}`);
}
export async function saveNote(boardId: string, body: string): Promise<boolean> {
  const { supabase, uid } = await db();
  const { error } = await supabase.from("whiteboard_notes").upsert({ board_id: boardId, user_id: uid, body: body.slice(0, 10000), updated_at: new Date().toISOString() });
  return !error;
}
