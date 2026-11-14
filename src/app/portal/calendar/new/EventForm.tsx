"use client";
import { useActionState, useState } from "react";
import { useTranslations } from "next-intl";
import { Alert, Button, Field, Input, Select, Textarea } from "@/components/ui";
import { createEvent } from "../actions";

export function EventForm({ classes, leader, defaults }: { classes: { id: string; label: string }[]; leader: boolean; defaults: { start: string; end: string } }) {
  const t = useTranslations("calendar");
  const [state, action, pending] = useActionState(createEvent, {});
  const [kind, setKind] = useState("event");
  return (
    <form action={action} className="card max-w-2xl space-y-4">
      {state.error && <Alert tone="danger">{t(`error.${state.error === "dates" ? "dates" : "generic"}`)}</Alert>}
      <Field label={t("titleLabel")} htmlFor="e-t"><Input id="e-t" name="title" required minLength={2} maxLength={200} /></Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("type")} htmlFor="e-k"><Select id="e-k" name="kind" value={kind} onChange={(e) => setKind(e.target.value)}>{["event", "meeting", "exam", "competition", "deadline", "holiday"].map((k) => <option key={k} value={k}>{t(`kind.${k}`)}</option>)}</Select></Field>
        <Field label={t("forWho")} htmlFor="e-c"><Select id="e-c" name="classId" defaultValue={leader ? "" : classes[0]?.id} required={!leader}>{leader && <option value="">{t("wholeSchool")}</option>}{classes.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</Select></Field>
        <Field label={t("start")} hint={t("tz")} htmlFor="e-s"><Input id="e-s" name="start" type="datetime-local" defaultValue={defaults.start} required /></Field>
        <Field label={t("end")} htmlFor="e-e"><Input id="e-e" name="end" type="datetime-local" defaultValue={defaults.end} required /></Field>
      </div>
      <Field label={t("description")} htmlFor="e-d"><Textarea id="e-d" name="description" maxLength={3000} /></Field>
      {kind === "meeting" && <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="inviteParents" defaultChecked className="size-4" />{t("inviteParents")}</label>}
      {leader && <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="isPublic" className="size-4" />{t("showPublic")}</label>}
      <Button disabled={pending}>{t("create")}</Button>
    </form>
  );
}
