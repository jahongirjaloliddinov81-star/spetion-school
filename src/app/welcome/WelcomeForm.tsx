"use client";
import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Loader2 } from "lucide-react";
import { Alert, Button, Field, Input, Select } from "@/components/ui";
import { submitKeepingInput } from "@/lib/submit";
import { completeProfile, type WelcomeState } from "./actions";

export function WelcomeForm({ classes, currentClass, maxBirth }: { classes: { id: string; label: string }[]; currentClass?: string; maxBirth: string }) {
  const t = useTranslations("welcome");
  const [state, action, pending] = useActionState<WelcomeState, FormData>(completeProfile, {});
  return (
    <form onSubmit={submitKeepingInput(action)} className="space-y-4" noValidate={false}>
      {state.error && <Alert tone="danger">{t(`error.${state.error}`)}</Alert>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("firstName")} htmlFor="w-first"><Input id="w-first" name="firstName" required minLength={2} maxLength={60} autoComplete="given-name" /></Field>
        <Field label={t("lastName")} htmlFor="w-last"><Input id="w-last" name="lastName" required minLength={2} maxLength={60} autoComplete="family-name" /></Field>
      </div>
      <fieldset>
        <legend className="mb-1.5 text-sm font-medium">{t("gender")}</legend>
        <div className="grid grid-cols-2 gap-2">
          {(["male", "female"] as const).map((g) => (
            <label key={g} className="flex cursor-pointer items-center gap-2 rounded-[10px] border border-line bg-surface px-3 py-2.5 text-sm has-[:checked]:border-primary has-[:checked]:bg-primary-soft">
              <input type="radio" name="gender" value={g} required className="accent-[var(--c-primary)]" />{t(`genders.${g}`)}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("class")} htmlFor="w-class">
          <Select id="w-class" name="classId" required defaultValue={currentClass ?? ""}>
            <option value="" disabled>{t("chooseClass")}</option>
            {classes.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
          </Select>
        </Field>
        <Field label={t("birthDate")} htmlFor="w-birth"><Input id="w-birth" name="birthDate" type="date" required min="2000-01-01" max={maxBirth} /></Field>
      </div>
      <Field label={t("phone")} hint={t("phoneHint")} htmlFor="w-phone"><Input id="w-phone" name="phone" type="tel" inputMode="tel" maxLength={20} placeholder="+998 90 123 45 67" autoComplete="tel" /></Field>
      <Button className="w-full" disabled={pending}>{pending && <Loader2 className="size-4 animate-spin" />}{t("save")}</Button>
      <p className="text-center text-xs text-muted">{t("privacy")}</p>
    </form>
  );
}
