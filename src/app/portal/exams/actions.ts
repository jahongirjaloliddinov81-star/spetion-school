"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const uuid = z.guid();
async function db() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("auth");
  return { supabase, uid: user.id };
}
export type Res = { ok?: boolean; error?: string; id?: string };
const err = (e: { code?: string; message?: string } | null) => (e ? { error: e.code === "42501" ? "notAllowed" : /opened|closed|available|marking/.test(e.message ?? "") ? (e.message ?? "generic") : "generic" } : { ok: true });

// ---- student ----
export async function startExam(examId: string): Promise<Res> {
  if (!uuid.safeParse(examId).success) return { error: "invalid" };
  const { supabase } = await db();
  const { data, error } = await supabase.rpc("start_exam", { p_exam: examId });
  if (error) return err(error);
  revalidatePath(`/portal/exams/${examId}`);
  return { ok: true, id: data as string };
}
export async function saveAnswer(attemptId: string, questionId: string, response: unknown): Promise<Res> {
  if (!uuid.safeParse(attemptId).success || !uuid.safeParse(questionId).success) return { error: "invalid" };
  if (JSON.stringify(response ?? null).length > 20000) return { error: "invalid" };
  const { supabase } = await db();
  const { error } = await supabase.rpc("save_exam_answer", { p_attempt: attemptId, p_question: questionId, p_response: response ?? null });
  return error ? { error: "closed" } : { ok: true };
}
export async function submitExam(attemptId: string, examId: string): Promise<Res> {
  if (!uuid.safeParse(attemptId).success) return { error: "invalid" };
  const { supabase } = await db();
  const { error } = await supabase.rpc("submit_exam", { p_attempt: attemptId });
  revalidatePath(`/portal/exams/${examId}`);
  return err(error);
}

// ---- teacher ----
export async function createExam(_: Res, form: FormData): Promise<Res> {
  const p = z.object({
    classSubject: z.string().regex(/^[0-9a-f-]{36}:[0-9a-f-]{36}$/), title: z.string().trim().min(2).max(200),
    instructions: z.string().max(5000), mode: z.enum(["online", "pdf"]), journalKind: z.enum(["quiz", "monthly", "midterm", "final", "classwork"]),
    opensAt: z.string().min(10), closesAt: z.string().min(10), duration: z.coerce.number().int().min(1).max(300),
    practice: z.string().optional(), pdfPath: z.string().max(400).optional(),
  }).safeParse(Object.fromEntries(form));
  if (!p.success) return { error: "invalid" };
  const d = p.data;
  const [classId, subjectId] = d.classSubject.split(":");
  const opens = new Date(`${d.opensAt}:00+05:00`), closes = new Date(`${d.closesAt}:00+05:00`);
  if (!(closes > opens)) return { error: "dates" };
  if (d.pdfPath && !d.pdfPath.startsWith(`${classId}/`)) return { error: "invalid" };
  const { supabase, uid } = await db();
  const { data, error } = await supabase.from("exams").insert({
    class_id: classId, subject_id: subjectId, teacher_id: uid, title: d.title, instructions: d.instructions, mode: d.mode,
    journal_kind: d.journalKind, opens_at: opens.toISOString(), closes_at: closes.toISOString(), duration_minutes: d.duration,
    is_practice: d.practice === "on", pdf_path: d.pdfPath || null,
  }).select("id").single();
  if (error || !data) return err(error);
  redirect(`/portal/teaching/exams/${data.id}`);
}

const choice = z.object({ id: z.string().max(10), text: z.string().max(500) });
const questionSchema = z.object({
  type: z.enum(["single", "multiple", "true_false", "short", "long", "numeric", "matching", "fill_blank"]),
  prompt: z.string().trim().min(1).max(5000), points: z.number().min(0.5).max(100),
  options: z.union([z.array(choice).max(10), z.object({ left: z.array(choice).max(10), right: z.array(choice).max(10) })]),
  answer: z.record(z.string(), z.unknown()),
});
export async function saveQuestions(examId: string, questions: unknown): Promise<Res> {
  const parsed = z.array(questionSchema).max(100).safeParse(questions);
  if (!uuid.safeParse(examId).success || !parsed.success) return { error: "invalid" };
  const { supabase } = await db();
  const { data: exam } = await supabase.from("exams").select("status").eq("id", examId).single();
  if (!exam) return { error: "notAllowed" };
  if (exam.status !== "draft") return { error: "locked" };
  const del = await supabase.from("exam_questions").delete().eq("exam_id", examId);
  if (del.error) return err(del.error);
  for (const [i, q] of parsed.data.entries()) {
    const { data, error } = await supabase.from("exam_questions").insert({ exam_id: examId, position: i + 1, type: q.type, prompt: q.prompt, points: q.points, options: q.options }).select("id").single();
    if (error || !data) return err(error);
    const k = await supabase.from("exam_answer_keys").insert({ question_id: data.id, answer: q.answer });
    if (k.error) return err(k.error);
  }
  revalidatePath(`/portal/teaching/exams/${examId}`);
  return { ok: true };
}
export async function publishExam(examId: string): Promise<Res> {
  const { supabase } = await db();
  const { error } = await supabase.from("exams").update({ status: "published" }).eq("id", examId).eq("status", "draft");
  revalidatePath(`/portal/teaching/exams/${examId}`);
  return err(error);
}
export async function markAnswer(attemptId: string, questionId: string, score: number, feedback: string, examId: string): Promise<Res> {
  if (!uuid.safeParse(attemptId).success || !uuid.safeParse(questionId).success || !(score >= 0 && score <= 100)) return { error: "invalid" };
  const { supabase } = await db();
  const { data: q } = await supabase.from("exam_questions").select("points").eq("id", questionId).single();
  if (!q || score > Number(q.points)) return { error: "range" };
  const { error } = await supabase.from("exam_answers").update({ teacher_score: score, feedback: feedback.slice(0, 2000) || null }).eq("attempt_id", attemptId).eq("question_id", questionId);
  revalidatePath(`/portal/teaching/exams/${examId}`);
  return err(error);
}
export async function closeExpired(examId: string): Promise<Res> {
  const { supabase } = await db();
  const { error } = await supabase.rpc("close_expired_attempts", { p_exam: examId });
  revalidatePath(`/portal/teaching/exams/${examId}`);
  return err(error);
}
export async function publishResults(examId: string): Promise<Res> {
  const { supabase } = await db();
  const { error } = await supabase.rpc("publish_exam_results", { p_exam: examId });
  revalidatePath(`/portal/teaching/exams/${examId}`);
  return err(error);
}
