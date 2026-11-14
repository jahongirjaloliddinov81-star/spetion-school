"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const uuid = z.guid();
const kinds = ["daily", "homework", "classwork", "quiz", "monthly", "midterm", "final"] as const;

async function me() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Not signed in");
  return { supabase, uid: user.id };
}

export type ActionResult = { ok?: boolean; error?: string; count?: number };

export async function createAssessment(_: ActionResult, form: FormData): Promise<ActionResult> {
  const parsed = z.object({
    classId: uuid, subjectId: uuid, kind: z.enum(kinds), title: z.string().trim().min(1).max(120),
    heldOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), maxScore: z.coerce.number().min(1).max(100),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "invalid" };
  const { supabase, uid } = await me();
  const p = parsed.data;
  const { error } = await supabase.from("assessments").insert({
    class_id: p.classId, subject_id: p.subjectId, teacher_id: uid, kind: p.kind, title: p.title, held_on: p.heldOn, max_score: p.maxScore,
  });
  if (error) return { error: error.code === "42501" ? "notAllowed" : "generic" };
  revalidatePath("/portal/teaching/gradebook");
  return { ok: true };
}

const gradeRows = z.array(z.object({ student_id: uuid, score: z.number().min(0).max(100).nullable(), comment: z.string().max(500).optional() })).max(60);

export async function saveGrades(assessmentId: string, rows: unknown): Promise<ActionResult> {
  const parsedId = uuid.safeParse(assessmentId);
  const parsed = gradeRows.safeParse(rows);
  if (!parsedId.success || !parsed.success) return { error: "invalid" };
  const { supabase } = await me();
  const { data, error } = await supabase.rpc("save_grades", { p_assessment: parsedId.data, p_rows: parsed.data });
  if (error) return { error: error.code === "22003" ? "range" : error.code === "42501" ? "notAllowed" : "generic" };
  revalidatePath("/portal/teaching/gradebook");
  return { ok: true, count: Number(data ?? 0) };
}

const statuses = ["present", "absent", "late", "excused", "sick"] as const;
export async function saveAttendance(entryId: string, date: string, rows: unknown): Promise<ActionResult> {
  const parsed = z.object({
    entryId: uuid, date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    rows: z.array(z.object({ student_id: uuid, status: z.enum(statuses), note: z.string().max(200).optional() })).min(1).max(60),
  }).safeParse({ entryId, date, rows });
  if (!parsed.success) return { error: "invalid" };
  const { supabase } = await me();
  const { error } = await supabase.rpc("save_attendance", { p_entry: parsed.data.entryId, p_date: parsed.data.date, p_records: parsed.data.rows });
  if (error) return { error: error.code === "42501" ? "notAllowed" : "generic" };
  revalidatePath("/portal/teaching/attendance");
  return { ok: true, count: parsed.data.rows.length };
}

export async function createHomework(_: ActionResult, form: FormData): Promise<ActionResult> {
  const parsed = z.object({
    classSubject: z.string().regex(/^[0-9a-f-]{36}:[0-9a-f-]{36}$/), title: z.string().trim().min(2).max(200),
    instructions: z.string().max(10000), dueAt: z.string().min(10), maxScore: z.coerce.number().min(1).max(100),
    allowResubmit: z.string().optional(), attachments: z.string().optional(),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "invalid" };
  const p = parsed.data;
  const [classId, subjectId] = p.classSubject.split(":");
  const due = new Date(`${p.dueAt}:00+05:00`); // datetime-local is entered in school time (Asia/Tashkent, UTC+5)
  if (Number.isNaN(due.getTime())) return { error: "invalid" };
  const { supabase, uid } = await me();
  const { data, error } = await supabase.from("assignments").insert({
    class_id: classId, subject_id: subjectId, teacher_id: uid, title: p.title, instructions: p.instructions,
    due_at: due.toISOString(), max_score: p.maxScore, allow_resubmit: p.allowResubmit === "on",
  }).select("id").single();
  if (error || !data) return { error: error?.code === "42501" ? "notAllowed" : "generic" };
  const files = z.array(z.object({ path: z.string().startsWith(`${classId}/`), name: z.string().max(200) })).max(10)
    .safeParse(JSON.parse(p.attachments || "[]"));
  if (files.success && files.data.length) {
    await supabase.from("assignment_attachments").insert(files.data.map((f) => ({ assignment_id: data.id, storage_path: f.path, file_name: f.name })));
  }
  redirect(`/portal/teaching/homework/${data.id}`);
}

export async function gradeSubmission(_: ActionResult, form: FormData): Promise<ActionResult> {
  const parsed = z.object({
    submissionId: uuid, decision: z.enum(["graded", "needs_correction"]),
    score: z.string().optional(), feedback: z.string().max(5000).optional(), maxScore: z.coerce.number(),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "invalid" };
  const p = parsed.data;
  const score = p.score === "" || p.score === undefined ? null : Number(p.score);
  if (p.decision === "graded" && (score === null || Number.isNaN(score) || score < 0 || score > p.maxScore)) return { error: "range" };
  const { supabase } = await me();
  const { error } = await supabase.from("assignment_submissions")
    .update({ status: p.decision, score: p.decision === "graded" ? score : null, feedback: p.feedback || null })
    .eq("id", p.submissionId);
  if (error) return { error: "generic" };
  revalidatePath("/portal/teaching/homework", "layout");
  return { ok: true };
}
