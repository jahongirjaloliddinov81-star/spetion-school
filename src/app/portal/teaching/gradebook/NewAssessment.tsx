"use client";
import { useActionState, useState } from "react";
import { useTranslations } from "next-intl";
import { Plus } from "lucide-react";
import { Alert, Button, Field, Input, Select } from "@/components/ui";
import { createAssessment, type ActionResult } from "../actions";

export function NewAssessment({ classId, subjectId, today }: { classId: string; subjectId: string; today: string }) {
  const t = useTranslations("gradebook");
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState<ActionResult, FormData>(async (p, f) => {
    const r = await createAssessment(p, f);
    if (r.ok) setOpen(false);
    return r;
  }, {});
  if (!open) return <Button variant="secondary" onClick={() => setOpen(true)}><Plus className="size-4" />{t("newColumn")}</Button>;
  return (
    <form action={action} className="card grid w-full gap-3 sm:grid-cols-5 sm:items-end">
      <input type="hidden" name="classId" value={classId} /><input type="hidden" name="subjectId" value={subjectId} />
      <Field label={t("type")} htmlFor="kind"><Select id="kind" name="kind" defaultValue="daily">
        {["daily", "classwork", "homework", "quiz", "monthly", "midterm", "final"].map((k) => <option key={k} value={k}>{t(`kind.${k}`)}</option>)}
      </Select></Field>
      <Field label={t("title")} htmlFor="title"><Input id="title" name="title" required maxLength={120} placeholder={t("titlePlaceholder")} /></Field>
      <Field label={t("date")} htmlFor="heldOn"><Input id="heldOn" name="heldOn" type="date" defaultValue={today} required /></Field>
      <Field label={t("maxScore")} htmlFor="maxScore"><Input id="maxScore" name="maxScore" type="number" min={1} max={100} defaultValue={5} required /></Field>
      <div className="flex gap-2"><Button disabled={pending}>{t("add")}</Button><Button type="button" variant="ghost" onClick={() => setOpen(false)}>{t("cancel")}</Button></div>
      {state.error && <div className="sm:col-span-5"><Alert tone="danger">{t(`error.${state.error}`)}</Alert></div>}
    </form>
  );
}
