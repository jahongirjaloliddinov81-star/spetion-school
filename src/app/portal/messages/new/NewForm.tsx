"use client";
import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Alert, Button, Field, Input, Select, Textarea } from "@/components/ui";
import { startConversation, type MsgState } from "../actions";

export function NewForm({ contacts, to }: { contacts: { id: string; label: string; group: string }[]; to?: string }) {
  const t = useTranslations("messages");
  const [state, action, pending] = useActionState<MsgState, FormData>(startConversation, {});
  const groups = [...new Set(contacts.map((c) => c.group))];
  return (
    <form action={action} className="card max-w-2xl space-y-4">
      {state.error && <Alert tone="danger">{t(`error.${state.error === "notAllowed" ? "notAllowed" : "generic"}`)}</Alert>}
      <Field label={t("to")} htmlFor="m-to">
        <Select id="m-to" name="recipient" required defaultValue={to ?? ""}>
          <option value="" disabled>{t("choose")}</option>
          {groups.map((g) => <optgroup key={g} label={g}>{contacts.filter((c) => c.group === g).map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</optgroup>)}
        </Select>
      </Field>
      <Field label={t("subject")} htmlFor="m-s"><Input id="m-s" name="subject" required maxLength={200} /></Field>
      <Field label={t("message")} htmlFor="m-b"><Textarea id="m-b" name="body" required maxLength={5000} rows={6} /></Field>
      <Button disabled={pending}>{t("send")}</Button>
    </form>
  );
}
