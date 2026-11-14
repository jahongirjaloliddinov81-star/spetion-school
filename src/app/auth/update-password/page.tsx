"use client";
import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Alert, Button, Card, Field, Input } from "@/components/ui";
import { updatePassword, type AuthState } from "@/app/login/actions";

export default function UpdatePasswordPage() {
  const t = useTranslations("auth");
  const [state, action, pending] = useActionState<AuthState, FormData>(updatePassword, {});
  return (
    <div className="bg-mesh grid min-h-dvh place-items-center px-4">
      <Card className="w-full max-w-sm">
        <form action={action} className="space-y-4">
          <h1 className="text-xl font-bold">{t("newPasswordTitle")}</h1>
          {state.error && <Alert tone="danger">{t("error.passwordRules")}</Alert>}
          <Field label={t("newPassword")} hint={t("passwordHint")} htmlFor="pw"><Input id="pw" name="password" type="password" minLength={10} required autoComplete="new-password" /></Field>
          <Field label={t("confirmPassword")} htmlFor="pw2"><Input id="pw2" name="confirm" type="password" minLength={10} required autoComplete="new-password" /></Field>
          <Button className="w-full" disabled={pending}>{t("savePassword")}</Button>
        </form>
      </Card>
    </div>
  );
}
