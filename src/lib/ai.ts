/**
 * AI educational assistant: prompt building, site guide and provider call.
 * The assistant receives only: the user's role, grade, interface language,
 * chosen subject and APPROVED school content (published study notes, FAQ and approved documents).
 * It never receives marks, attendance or any other person's data.
 */
export interface Source { kind: "note" | "faq" | "doc"; id: string; title: string; excerpt: string; grade: number | null }
export interface AiContext { role: "student" | "teacher" | "parent" | "director" | "admin"; grade: number | null; locale: "en" | "uz" | "ru"; subject?: string; mode: "learn" | "teacher" }

const LANG = { en: "English", uz: "Uzbek (Latin script)", ru: "Russian" };

export function buildSystemPrompt(ctx: AiContext, sources: Source[]) {
  const level = ctx.grade
    ? `The student is in Grade ${ctx.grade} (age about ${ctx.grade + 6}). Explain at that level: short sentences, concrete examples${ctx.grade <= 4 ? ", very simple words" : ""}${ctx.grade >= 9 ? "; you may use formal notation and proofs" : ""}.`
    : "Adapt the level to the question.";
  const role = ctx.mode === "teacher"
    ? "You are the teaching assistant of Spetion Private School (Uchkurgan, Uzbekistan). You help teachers draft practice questions, worksheets, lesson plans, revision materials and assessment rubrics, and explain topics. Every draft must be reviewed by the teacher before use — say so briefly at the end of long drafts."
    : `You are the educational assistant of Spetion Private School (Uchkurgan, Uzbekistan) for Grades 1–11. ${level} Help the student understand: explain step by step, ask a guiding question when useful, generate practice questions, explain mistakes, and suggest revision plans. For homework, help the student reach the answer themselves instead of only giving the final answer.`;
  const src = sources.length
    ? `\n\nApproved school materials that may be relevant (cite them as [1], [2] … when you use them):\n${sources.map((s, i) => `[${i + 1}] ${s.kind === "note" ? "Study note" : s.kind === "doc" ? "School document" : "FAQ"}: ${s.title}${s.grade ? ` (Grade ${s.grade})` : ""}\n${s.excerpt}`).join("\n\n")}`
    : "\n\nNo approved school material matched this question; answer from general knowledge and do not cite school materials.";
  return `${role}

Rules:
- Stay on school learning (Mathematics, Physics, Chemistry, Biology, languages, History, Geography, Literature, Informatics and other school subjects) and on how to use the school platform. Politely redirect anything else (games, gossip, entertainment) back to learning, in one or two sentences.
- Never invent textbooks, page numbers or school materials. Only cite the numbered materials given below.
- You have no access to marks, attendance, other students or staff information. If asked, say you cannot see that and point to the Academic journal or the teacher.
- You cannot change marks, attendance or anything else in the school system.
- If a student mentions bullying, feeling unsafe, self-harm or abuse, respond kindly, encourage them to talk to a trusted adult now, and point them to Help Centre → "Feel unsafe?" (it goes to trained staff). Do not try to handle it yourself.
- Use Markdown. Write formulas in LaTeX between $…$ or $$…$$.
- Reply in ${LANG[ctx.locale]} unless the user writes in another language; then use their language.${src}`;
}

/** Answers "where is…" questions without AI — works even when no AI provider is configured. */
const GUIDE: { words: string[]; href: string; key: string }[] = [
  { words: ["mark", "grade", "baho", "оценк", "journal", "kundalik", "дневник"], href: "/portal/journal", key: "journal" },
  { words: ["timetable", "schedule", "jadval", "расписан", "lesson", "dars", "урок"], href: "/portal/timetable", key: "timetable" },
  { words: ["homework", "vazifa", "домашн", "submit", "topshir", "сдать"], href: "/portal/homework", key: "homework" },
  { words: ["exam", "test", "imtihon", "экзамен", "quiz"], href: "/portal/exams", key: "exams" },
  { words: ["teacher", "o‘qituvchi", "oqituvchi", "учител", "message", "xabar", "сообщ", "contact"], href: "/portal/messages", key: "messages" },
  { words: ["consult", "extra help", "maslahat", "консультац", "book"], href: "/portal/consultations", key: "consultations" },
  { words: ["note", "konspekt", "shpargal", "конспект", "material", "library", "kutubxona", "библиотек"], href: "/portal/study-notes", key: "studyNotes" },
  { words: ["lost", "found", "yo‘qot", "yoqot", "потерял", "находк"], href: "/portal/lost-found", key: "lostFound" },
  { words: ["bully", "unsafe", "bezori", "xavf", "травл", "опасн", "problem", "muammo", "проблем", "help"], href: "/portal/help", key: "help" },
  { words: ["calendar", "event", "taqvim", "календар", "событ", "meeting", "uchrashuv", "собрание"], href: "/portal/calendar", key: "calendar" },
  { words: ["attendance", "davomat", "посещаем", "absent"], href: "/portal/attendance", key: "attendance" },
  { words: ["setting", "theme", "dark", "language", "sozlama", "настройк", "тема"], href: "/portal/settings", key: "settings" },
];
export function siteGuide(question: string) {
  const q = question.toLowerCase();
  return GUIDE.filter((g) => g.words.some((w) => q.includes(w))).slice(0, 3);
}

export const AI_HOURLY_LIMIT = 40;

export async function callModel(system: string, messages: { role: "user" | "assistant"; content: string }[]) {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return null;
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
    body: JSON.stringify({ model: process.env.AI_MODEL || "claude-sonnet-5-5", max_tokens: 1500, system, messages }),
    signal: AbortSignal.timeout(60_000),
  });
  if (!res.ok) throw new Error(`AI provider error ${res.status}`);
  const json = (await res.json()) as { content?: { type: string; text?: string }[] };
  return (json.content ?? []).filter((c) => c.type === "text").map((c) => c.text).join("\n").trim();
}
