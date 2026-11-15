/**
 * Study-plan suggestions for the student planner.
 *
 * The plan is built from the student's OWN data only: upcoming exams and
 * per-subject averages (percent). It works without any AI provider; when one is
 * configured, the AI may reword/reorder the plan, but its output is validated
 * against this structure and dropped if it is invalid. Suggestions are never
 * saved automatically: the student chooses which ones to add.
 */
export interface PlanExam { title: string; subjectId: string | null; date: string }   // date = YYYY-MM-DD (school timezone)
export interface PlanAverage { subjectId: string; percent: number; count: number }
export interface PlanSuggestion { title: string; subjectId: string | null; dueOn: string | null; reason: "exam" | "weak" | "keepUp" }
export interface PlanTexts {
  examReview: (exam: string) => string;   // "Review topics for {exam}"
  examPractice: (exam: string) => string; // "Practice test for {exam}"
  weakSubject: (subject: string) => string; // "Extra practice: {subject}"
  keepUp: (subject: string) => string;    // "Revise notes: {subject}"
}

const DAY = 864e5;
function addDays(iso: string, n: number) {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
function daysBetween(a: string, b: string) {
  return Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / DAY);
}

/** Below this average (percent) a subject gets extra practice. */
export const WEAK_PERCENT = 70;

export function buildStudyPlan(input: {
  today: string; exams: PlanExam[]; averages: PlanAverage[]; subjectName: (id: string) => string; texts: PlanTexts; max?: number;
}): PlanSuggestion[] {
  const { today, texts } = input;
  const max = input.max ?? 6;
  const out: PlanSuggestion[] = [];
  const seen = new Set<string>();
  const push = (s: PlanSuggestion) => {
    const key = s.title.toLowerCase();
    if (seen.has(key) || out.length >= max) return;
    seen.add(key);
    out.push(s);
  };

  // 1. upcoming exams (next 30 days), soonest first: review a few days before, practice the day before
  const exams = input.exams
    .filter((e) => e.date >= today && daysBetween(today, e.date) <= 30)
    .sort((a, b) => a.date.localeCompare(b.date));
  for (const e of exams) {
    const gap = daysBetween(today, e.date);
    if (gap >= 2) push({ title: texts.examReview(e.title), subjectId: e.subjectId, dueOn: addDays(e.date, -Math.min(3, gap - 1)), reason: "exam" });
    push({ title: texts.examPractice(e.title), subjectId: e.subjectId, dueOn: gap >= 1 ? addDays(e.date, -1) : e.date, reason: "exam" });
  }

  // 2. weakest subjects (with enough marks to judge), weakest first
  const weak = input.averages.filter((a) => a.count >= 2 && a.percent < WEAK_PERCENT).sort((a, b) => a.percent - b.percent);
  weak.forEach((a, i) => push({ title: texts.weakSubject(input.subjectName(a.subjectId)), subjectId: a.subjectId, dueOn: addDays(today, 3 + 2 * i), reason: "weak" }));

  // 3. if there is still room, keep up the subjects closest to the threshold
  const near = input.averages.filter((a) => a.count >= 2 && a.percent >= WEAK_PERCENT && a.percent < 85).sort((a, b) => a.percent - b.percent);
  near.forEach((a, i) => push({ title: texts.keepUp(input.subjectName(a.subjectId)), subjectId: a.subjectId, dueOn: addDays(today, 7 + i), reason: "keepUp" }));

  return out;
}

/** Per-subject averages in percent from marks (score / max). */
export function subjectAverages(marks: { score: number; max: number; subjectId: string }[]): PlanAverage[] {
  const by = new Map<string, { sum: number; count: number }>();
  for (const m of marks) {
    if (!(m.max > 0)) continue;
    const cur = by.get(m.subjectId) ?? { sum: 0, count: 0 };
    cur.sum += (100 * m.score) / m.max;
    cur.count += 1;
    by.set(m.subjectId, cur);
  }
  return [...by].map(([subjectId, v]) => ({ subjectId, percent: Math.round(v.sum / v.count), count: v.count }));
}

/**
 * Validates an AI-rewritten plan. Only titles/order/dates may change; subjects must
 * come from the original plan and dates must be within the next 60 days.
 */
export function acceptAiPlan(raw: unknown, base: PlanSuggestion[], today: string): PlanSuggestion[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > 8) return null;
  const subjects = new Set(base.map((b) => b.subjectId));
  const last = addDays(today, 60);
  const out: PlanSuggestion[] = [];
  for (const r of raw) {
    if (!r || typeof r !== "object") return null;
    const o = r as Record<string, unknown>;
    const title = typeof o.title === "string" ? o.title.trim().slice(0, 200) : "";
    const subjectId = typeof o.subjectId === "string" ? o.subjectId : null;
    const dueOn = typeof o.dueOn === "string" && /^\d{4}-\d{2}-\d{2}$/.test(o.dueOn) && o.dueOn >= today && o.dueOn <= last ? o.dueOn : null;
    const reason = o.reason === "exam" || o.reason === "weak" || o.reason === "keepUp" ? o.reason : "keepUp";
    if (!title || !subjects.has(subjectId)) return null;
    out.push({ title, subjectId, dueOn, reason });
  }
  return out;
}
