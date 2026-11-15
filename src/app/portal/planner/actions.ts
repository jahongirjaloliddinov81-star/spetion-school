"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getLocale, getTranslations } from "next-intl/server";
import { callModel } from "@/lib/ai-provider";
import { pick, schoolToday } from "@/lib/format";
import { getMarks, getSubjects } from "@/lib/queries";
import { acceptAiPlan, buildStudyPlan, subjectAverages, type PlanSuggestion } from "@/lib/study-plan";
import { createClient } from "@/lib/supabase/server";

async function ctx() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("auth");
  return { supabase, uid: user.id };
}
export async function addGoal(form: FormData) {
  const p = z.object({ title: z.string().trim().min(1).max(200), subjectId: z.guid().or(z.literal("")), dueOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).or(z.literal("")) }).safeParse(Object.fromEntries(form));
  if (!p.success) return;
  const { supabase, uid } = await ctx();
  await supabase.from("study_goals").insert({ student_id: uid, title: p.data.title, subject_id: p.data.subjectId || null, due_on: p.data.dueOn || null });
  revalidatePath("/portal/planner");
}
export async function toggleGoal(id: string, done: boolean) {
  if (!z.guid().safeParse(id).success) return;
  const { supabase } = await ctx();
  await supabase.from("study_goals").update({ done_at: done ? new Date().toISOString() : null }).eq("id", id);
  revalidatePath("/portal/planner");
}
export async function deleteGoal(id: string) {
  if (!z.guid().safeParse(id).success) return;
  const { supabase } = await ctx();
  await supabase.from("study_goals").delete().eq("id", id);
  revalidatePath("/portal/planner");
}

export type PlanResult = { suggestions?: PlanSuggestion[]; usedAi?: boolean; error?: string };

/**
 * Optional study-plan suggestions from the student's own upcoming exams and subject averages.
 * Nothing is saved: the student adds the suggestions they want.
 */
export async function suggestPlan(): Promise<PlanResult> {
  const { supabase, uid } = await ctx();
  const [t, locale] = [await getTranslations("planner"), await getLocale()];
  const today = schoolToday();
  const until = new Date(Date.now() + 31 * 864e5).toISOString();
  const day = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tashkent" }).format(new Date(iso));
  const [subjects, marks, { data: online }, { data: events }] = await Promise.all([
    getSubjects(supabase),
    getMarks(supabase, uid, 200),
    supabase.from("exams").select("title, subject_id, opens_at").neq("status", "draft").gte("closes_at", new Date().toISOString()).lte("opens_at", until).limit(20),
    supabase.from("calendar_events").select("title, starts_at").eq("kind", "exam").gte("starts_at", new Date().toISOString()).lte("starts_at", until).limit(20),
  ]);
  const name = (id: string) => pick(subjects.find((x) => x.id === id)?.name, locale) || "—";
  const exams = [
    ...((online ?? []) as { title: string; subject_id: string; opens_at: string }[]).map((e) => ({ title: e.title, subjectId: e.subject_id, date: day(e.opens_at) })),
    ...((events ?? []) as { title: string; starts_at: string }[]).map((e) => ({ title: e.title, subjectId: null, date: day(e.starts_at) })),
  ];
  const averages = subjectAverages(marks.map((m) => ({ score: Number(m.score), max: Number(m.assessment.max_score), subjectId: m.assessment.subject_id })));
  const base = buildStudyPlan({
    today, exams, averages, subjectName: name,
    texts: {
      examReview: (exam) => t("ai.examReview", { exam }), examPractice: (exam) => t("ai.examPractice", { exam }),
      weakSubject: (subject) => t("ai.weakSubject", { subject }), keepUp: (subject) => t("ai.keepUp", { subject }),
    },
  });
  if (base.length === 0) return { suggestions: [] };

  // Optional: let the AI make the goals more concrete. Only the student's own plan is sent (no names, no other students).
  try {
    const lang = locale === "ru" ? "Russian" : locale === "en" ? "English" : "Uzbek (Latin script)";
    const reply = await callModel(
      `You improve a school student's study plan. Today is ${today}. Reply with ONLY a JSON array of at most 6 objects {"title","subjectId","dueOn","reason"}. Keep every subjectId exactly as given (use null where given). Make each title a concrete, short task (max 12 words) in ${lang}. Keep dates on or before the related exam. Never add new subjects.`,
      [{ role: "user", content: JSON.stringify(base.map((b) => ({ ...b, subject: b.subjectId ? name(b.subjectId) : null }))) }],
      { purpose: "learn", maxTokens: 800, user: uid },
    );
    if (reply) {
      const json = reply.slice(reply.indexOf("["), reply.lastIndexOf("]") + 1);
      const improved = acceptAiPlan(JSON.parse(json), base, today);
      if (improved) return { suggestions: improved, usedAi: true };
    }
  } catch {
    // fall back to the plan built from the rules
  }
  return { suggestions: base };
}
