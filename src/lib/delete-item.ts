"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

/**
 * One delete action for everything the portal lets people remove.
 * Who may delete what is decided by the database (RLS policies), not here:
 * if the policy refuses, zero rows are deleted and we report "notAllowed".
 */
const KINDS = {
  year: { table: "academic_years", key: "id" },
  term: { table: "academic_terms", key: "id" },
  subject: { table: "subjects", key: "id" },
  bell: { table: "bell_periods", key: "period" },
  topic: { table: "subject_topics", key: "id" },
  ttChange: { table: "timetable_changes", key: "id" },
  announcement: { table: "announcements", key: "id" },
  event: { table: "calendar_events", key: "id" },
  assignment: { table: "assignments", key: "id" },
  exam: { table: "exams", key: "id" },
  assessment: { table: "assessments", key: "id" },
  slot: { table: "consultation_slots", key: "id" },
  lostFound: { table: "lost_found_items", key: "id" },
  project: { table: "school_projects", key: "id" },
  whiteboard: { table: "whiteboards", key: "id" },
  studyNote: { table: "study_notes", key: "id" },
  contact: { table: "contact_messages", key: "id" },
  news: { table: "public_news", key: "id" },
  supportCategory: { table: "support_categories", key: "id" },
  achievement: { table: "achievements", key: "id" },
  award: { table: "student_achievements", key: "id" },
  notification: { table: "notifications", key: "id" },
  aiDocument: { table: "ai_documents", key: "id" },
} as const;

export type DeleteKind = keyof typeof KINDS;
export type DeleteItemResult = { ok?: boolean; error?: "notAllowed" | "inUse" | "generic" };

export async function deleteItem(kind: DeleteKind, id: string | number): Promise<DeleteItemResult> {
  const cfg = KINDS[kind];
  if (!cfg) return { error: "generic" };
  const key = cfg.key === "period" ? z.coerce.number().int().min(1).max(12).safeParse(id) : z.guid().safeParse(id);
  if (!key.success) return { error: "generic" };
  const supabase = await createClient();

  // Files in storage that belong to the row (best effort; the row is what matters).
  const files: { bucket: string; paths: string[] }[] = [];
  if (kind === "assignment") {
    const [{ data: att }, { data: subs }] = await Promise.all([
      supabase.from("assignment_attachments").select("storage_path").eq("assignment_id", key.data),
      supabase.from("assignment_submissions").select("file_paths").eq("assignment_id", key.data),
    ]);
    files.push({ bucket: "teacher-resources", paths: (att ?? []).map((a) => a.storage_path as string) });
    files.push({ bucket: "student-uploads", paths: (subs ?? []).flatMap((s) => (s.file_paths ?? []) as string[]) });
  }
  if (kind === "exam") {
    const { data } = await supabase.from("exams").select("pdf_path").eq("id", key.data).maybeSingle();
    if (data?.pdf_path) files.push({ bucket: "examination-files", paths: [data.pdf_path as string] });
  }

  const { data, error } = await supabase.from(cfg.table).delete().eq(cfg.key, key.data).select(cfg.key);
  if (error) return { error: error.code === "23503" ? "inUse" : error.code === "42501" ? "notAllowed" : "generic" };
  if (!data || data.length === 0) return { error: "notAllowed" };

  for (const f of files) if (f.paths.length) await supabase.storage.from(f.bucket).remove(f.paths);
  revalidatePath("/portal", "layout");
  if (kind === "news" || kind === "announcement") revalidatePath("/", "layout");
  return { ok: true };
}
