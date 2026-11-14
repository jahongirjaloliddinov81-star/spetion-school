"use client";
import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Alert, Button, Field, Input, Select } from "@/components/ui";
import { createBoard } from "./actions";

export function NewBoard({ options }: { options: { value: string; label: string }[] }) {
  const t = useTranslations("whiteboard");
  const [state, action, pending] = useActionState(createBoard, {});
  return (
    <form action={action} className="space-y-3">
      {state.error && <Alert tone="danger">{t("saveError")}</Alert>}
      <Field label={t("title")} htmlFor="wb-t"><Input id="wb-t" name="title" required maxLength={200} /></Field>
      <Field label={t("classSubject")} htmlFor="wb-cs"><Select id="wb-cs" name="classSubject">{options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</Select></Field>
      <Field label={t("topic")} htmlFor="wb-tp"><Input id="wb-tp" name="topic" maxLength={200} /></Field>
      <Button disabled={pending}>{t("create")}</Button>
    </form>
  );
}
