"use client";
import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Alert, Button, Input, Textarea } from "@/components/ui";
import { gradeSubmission, type ActionResult } from "../../actions";

export function GradeForm({ submissionId, maxScore, score, feedback }: { submissionId: string; maxScore: number; score: number | null; feedback: string | null }) {
  const t = useTranslations();
  const [state, action, pending] = useActionState<ActionResult, FormData>(gradeSubmission, {});
  return (
    <form action={action} className="mt-3 space-y-2 border-t border-line pt-3">
      <input type="hidden" name="submissionId" value={submissionId} /><input type="hidden" name="maxScore" value={maxScore} />
      <div className="flex items-center gap-2">
        <Input name="score" type="number" step="0.5" min={0} max={maxScore} defaultValue={score ?? ""} className="w-24" aria-label={t("journal.mark")} />
        <span className="text-sm text-muted">/ {maxScore}</span>
      </div>
      <Textarea name="feedback" defaultValue={feedback ?? ""} placeholder={t("homework.feedbackPlaceholder")} className="min-h-20" maxLength={5000} />
      {state.error && <Alert tone="danger">{t(`gradebook.error.${state.error}`)}</Alert>}
      {state.ok && <Alert tone="success">{t("homework.feedbackSaved")}</Alert>}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" name="decision" value="graded" disabled={pending}>{t("homework.saveGrade")}</Button>
        <Button size="sm" variant="secondary" name="decision" value="needs_correction" disabled={pending}>{t("homework.requestCorrection")}</Button>
      </div>
    </form>
  );
}
