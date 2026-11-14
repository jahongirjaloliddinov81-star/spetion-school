"use client";
import { useActionState, useState } from "react";
import { useTranslations } from "next-intl";
import { Alert, Button, Field, Input, Select, Textarea } from "@/components/ui";
import { createAnnouncement, type AnnState } from "../actions";

export function AnnouncementForm({ leadership, classes }: { leadership: boolean; classes: { id: string; label: string }[] }) {
  const t = useTranslations();
  const [state, action, pending] = useActionState<AnnState, FormData>(createAnnouncement, {});
  const [audience, setAudience] = useState(leadership ? "everyone" : "classes");
  return (
    <form action={action} className="card max-w-2xl space-y-4">
      {state.error && <Alert tone="danger">{t(`gradebook.error.${state.error}`)}</Alert>}
      <Field label={t("gradebook.title")} htmlFor="a-t"><Input id="a-t" name="title" required minLength={3} maxLength={200} /></Field>
      <Field label={t("announcements.body")} htmlFor="a-b"><Textarea id="a-b" name="body" required minLength={3} maxLength={10000} rows={8} /></Field>
      <Field label={t("announcements.audience")} htmlFor="a-a">
        <Select id="a-a" name="audience" value={audience} onChange={(e) => setAudience(e.target.value)} disabled={!leadership}>
          {(leadership ? ["everyone", "students", "teachers", "parents", "classes"] : ["classes"]).map((a) => <option key={a} value={a}>{t(`audience.${a}`)}</option>)}
        </Select>
        {!leadership && <input type="hidden" name="audience" value="classes" />}
      </Field>
      {audience === "classes" && (
        <fieldset className="space-y-2"><legend className="text-sm font-medium">{t("announcements.classes")}</legend>
          <div className="flex flex-wrap gap-2">{classes.map((c) => (
            <label key={c.id} className="flex items-center gap-2 rounded-full border border-line px-3 py-1.5 text-sm"><input type="checkbox" name="classIds" value={c.id} className="size-4" />{c.label}</label>
          ))}</div>
          {!leadership && <p className="text-xs text-muted">{t("announcements.supervisorOnly")}</p>}
        </fieldset>
      )}
      {leadership && (
        <div className="space-y-2">
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="emergency" className="size-4" />{t("announcements.markEmergency")}</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="isPublic" className="size-4" />{t("announcements.showPublic")}</label>
        </div>
      )}
      <Button disabled={pending}>{t("announcements.publish")}</Button>
    </form>
  );
}
