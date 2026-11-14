"use client";
import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Alert, Button, Field, Input, Select } from "@/components/ui";
import { awardAchievement } from "./actions";

export function Award({ students, achievements }: { students: { id: string; label: string }[]; achievements: { id: string; label: string }[] }) {
  const t = useTranslations("achievements");
  const [state, action, pending] = useActionState(awardAchievement, {});
  return (
    <form action={action} className="space-y-3">
      {state.ok && <Alert tone="success">{t("awarded")}</Alert>}
      {state.error && <Alert tone="danger">{t("awardError")}</Alert>}
      <Field label={t("student")} htmlFor="aw-s"><Select id="aw-s" name="studentId" required defaultValue=""><option value="" disabled>—</option>{students.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</Select></Field>
      <Field label={t("achievement")} htmlFor="aw-a"><Select id="aw-a" name="achievementId">{achievements.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}</Select></Field>
      <Field label={t("note")} htmlFor="aw-n"><Input id="aw-n" name="note" maxLength={300} /></Field>
      <Button disabled={pending}>{t("award")}</Button>
    </form>
  );
}
