"use client";
import { useActionState, useState } from "react";
import { useTranslations } from "next-intl";
import { Loader2, ShieldAlert } from "lucide-react";
import { Alert, Button, Field, Input, Select, Textarea } from "@/components/ui";
import { createTicket, type HelpState } from "../actions";

interface Cat { id: string; code: string; label: string; is_safeguarding: boolean; allows_anonymous: boolean }
export function TicketForm({ categories, subjects, initialCategory }: { categories: Cat[]; subjects: { id: string; label: string }[]; initialCategory?: string }) {
  const t = useTranslations("help");
  const [state, action, pending] = useActionState<HelpState, FormData>(createTicket, {});
  const [catId, setCatId] = useState(categories.find((c) => c.code === initialCategory)?.id ?? categories[0]?.id);
  const cat = categories.find((c) => c.id === catId);
  return (
    <form action={action} className="card max-w-2xl space-y-4">
      {state.error && <Alert tone="danger">{t(state.error === "rate" ? "rate" : "error")}</Alert>}
      <Field label={t("category")} htmlFor="cat">
        <Select id="cat" name="categoryId" value={catId} onChange={(e) => setCatId(e.target.value)}>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
        </Select>
      </Field>
      {cat?.is_safeguarding && (
        <Alert tone="primary"><span className="flex gap-2"><ShieldAlert className="mt-0.5 size-4 shrink-0" /><span>{t("safeguardingNotice")}</span></span></Alert>
      )}
      <Field label={t("subjectOptional")} htmlFor="subj">
        <Select id="subj" name="subjectId" defaultValue=""><option value="">—</option>{subjects.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</Select>
      </Field>
      <Field label={t("titleLabel")} htmlFor="tt"><Input id="tt" name="title" required minLength={3} maxLength={200} /></Field>
      <Field label={t("describe")} htmlFor="bd"><Textarea id="bd" name="body" required minLength={3} maxLength={5000} rows={6} /></Field>
      {!cat?.is_safeguarding && <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="confidential" className="size-4" />{t("markConfidential")}</label>}
      {cat?.allows_anonymous && (
        <div className="space-y-1">
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="anonymous" className="size-4" />{t("anonymous")}</label>
          <p className="text-xs text-muted">{t("anonymousNote")}</p>
        </div>
      )}
      <Button disabled={pending}>{pending && <Loader2 className="size-4 animate-spin" />}{t("submit")}</Button>
    </form>
  );
}
