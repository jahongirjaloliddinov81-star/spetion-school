"use client";
import { useTranslations } from "next-intl";
import { Card } from "@/components/ui";
import { Prompt, QuestionInput, type QuestionData } from "@/components/exam/Question";
import { cn } from "@/lib/cn";

export function ReviewList({ questions, answers }: { questions: QuestionData[]; answers: { question_id: string; response: unknown; auto_score: number | null; teacher_score: number | null; feedback: string | null }[] }) {
  const t = useTranslations("exams");
  const by = new Map(answers.map((a) => [a.question_id, a]));
  return (
    <ol className="space-y-3">
      {questions.map((q, i) => {
        const a = by.get(q.id);
        const got = Number(a?.teacher_score ?? a?.auto_score ?? 0);
        const full = got >= Number(q.points);
        return (
          <li key={q.id}><Card className={cn("border-l-4", full ? "border-l-success" : got > 0 ? "border-l-warning" : "border-l-danger")}>
            <p className="text-xs font-semibold text-muted">{t("questionN", { n: i + 1 })} · {t("scored", { got, max: Number(q.points) })}</p>
            <div className="mb-3 mt-1 font-medium"><Prompt text={q.prompt} /></div>
            <QuestionInput q={q} value={a?.response} onChange={() => undefined} disabled />
            {a?.feedback && <p className="mt-3 rounded-lg bg-primary-soft px-3 py-2 text-sm">{a.feedback}</p>}
          </Card></li>
        );
      })}
    </ol>
  );
}
