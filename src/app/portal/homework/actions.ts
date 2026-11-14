"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

export type SubmitState = { ok?: boolean; error?: string };
const schema = z.object({
  assignmentId: z.guid(),
  body: z.string().max(20000),
  files: z.array(z.string().max(400)).max(10),
});

export async function submitHomework(_: SubmitState, form: FormData): Promise<SubmitState> {
  const parsed = schema.safeParse({
    assignmentId: form.get("assignmentId"), body: String(form.get("body") ?? ""),
    files: JSON.parse(String(form.get("files") ?? "[]")),
  });
  if (!parsed.success) return { error: "invalid" };
  const { assignmentId, body, files } = parsed.data;
  if (!body.trim() && files.length === 0) return { error: "empty" };
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "auth" };
  // uploads must live in the student's own folder for this assignment (storage policy enforces it too)
  if (files.some((f) => !f.startsWith(`${user.id}/${assignmentId}/`))) return { error: "invalid" };

  const { data: existing } = await supabase.from("assignment_submissions").select("id").eq("assignment_id", assignmentId).eq("student_id", user.id).maybeSingle();
  const { error } = existing
    ? await supabase.from("assignment_submissions").update({ body, file_paths: files }).eq("id", existing.id)
    : await supabase.from("assignment_submissions").insert({ assignment_id: assignmentId, student_id: user.id, body, file_paths: files });
  if (error) return { error: error.code === "42501" ? "notAllowed" : "generic" };
  revalidatePath(`/portal/homework/${assignmentId}`);
  revalidatePath("/portal/homework");
  return { ok: true };
}
