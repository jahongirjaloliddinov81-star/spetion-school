"use client";
import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Alert, Button, Field, Input, Textarea } from "@/components/ui";
import { sendContactMessage, type ContactState } from "./actions";

export function ContactForm() {
  const t = useTranslations("public.contact");
  const [state, action, pending] = useActionState<ContactState, FormData>(sendContactMessage, {});
  if (state.ok) return <Alert tone="success">{t("sent")}</Alert>;
  return (
    <form action={action} className="space-y-4">
      {state.error && <Alert tone="danger">{t(state.rate ? "rate" : "error")}</Alert>}
      <div className="hidden" aria-hidden><label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("name")} htmlFor="c-name"><Input id="c-name" name="name" required minLength={2} maxLength={120} autoComplete="name" /></Field>
        <Field label={t("phoneOrEmail")} htmlFor="c-contact"><Input id="c-contact" name="contact" required minLength={5} maxLength={160} /></Field>
      </div>
      <Field label={t("message")} htmlFor="c-msg"><Textarea id="c-msg" name="message" required minLength={5} maxLength={3000} /></Field>
      <p className="text-xs text-muted">{t("privacy")}</p>
      <Button disabled={pending}>{t("send")}</Button>
    </form>
  );
}
