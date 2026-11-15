"use client";
import { useActionState, useState } from "react";
import { useTranslations } from "next-intl";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { Alert, Button, Field, Input } from "@/components/ui";
import { requestPasswordReset, signIn, type AuthState } from "./actions";

const DEMO = ["student", "teacher", "parent", "director", "admin"] as const;

export function LoginForm({ next, demo }: { next?: string; demo: boolean }) {
  const t = useTranslations("auth");
  const [mode, setMode] = useState<"signin" | "reset">("signin");
  const [state, action, pending] = useActionState<AuthState, FormData>(signIn, {});
  const [resetState, resetAction, resetPending] = useActionState<AuthState, FormData>(requestPasswordReset, {});
  const [show, setShow] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  if (mode === "reset") {
    return (
      <form action={resetAction} className="space-y-4">
        <h1 className="text-2xl font-bold">{t("resetTitle")}</h1>
        <p className="text-sm text-muted">{t("resetText")}</p>
        {resetState.sent && <Alert tone="success">{t("resetSent")}</Alert>}
        {resetState.askAdmin && <Alert tone="warning">{t("askAdmin")}</Alert>}
        {resetState.error && <Alert tone="danger">{t(`error.${resetState.error}`)}</Alert>}
        <Field label={t("loginOrEmail")} htmlFor="r-email"><Input id="r-email" name="email" autoComplete="username" autoCapitalize="none" spellCheck={false} required /></Field>
        <p className="text-xs text-muted">{t("resetLoginNote")}</p>
        <Button className="w-full" disabled={resetPending}>{resetPending && <Loader2 className="size-4 animate-spin" />}{t("sendLink")}</Button>
        <button type="button" onClick={() => setMode("signin")} className="w-full text-center text-sm text-primary hover:underline">{t("backToSignIn")}</button>
      </form>
    );
  }

  return (
    <div className="space-y-6">
      <form action={action} className="space-y-4">
        <div>
          <h1 className="text-2xl font-bold">{t("title")}</h1>
          <p className="mt-1 text-sm text-muted">{t("subtitle")}</p>
        </div>
        {state.error && <Alert tone="danger">{t(`error.${state.error}`)}</Alert>}
        <input type="hidden" name="next" value={next ?? ""} />
        <Field label={t("loginOrEmail")} hint={t("loginHint")} htmlFor="identifier">
          <Input id="identifier" name="identifier" autoComplete="username" autoCapitalize="none" spellCheck={false} required value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <Field label={t("password")} htmlFor="password">
          <div className="relative">
            <Input id="password" name="password" type={show ? "text" : "password"} autoComplete="current-password" required minLength={6}
              value={password} onChange={(e) => setPassword(e.target.value)} className="pr-11" />
            <button type="button" onClick={() => setShow((s) => !s)} className="absolute inset-y-0 right-0 grid w-11 place-items-center text-muted hover:text-fg" aria-label={show ? t("hidePassword") : t("showPassword")}>
              {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          </div>
        </Field>
        <div className="flex justify-end">
          <button type="button" onClick={() => setMode("reset")} className="text-sm text-primary hover:underline">{t("forgot")}</button>
        </div>
        <Button className="w-full" disabled={pending}>{pending && <Loader2 className="size-4 animate-spin" />}{t("signIn")}</Button>
      </form>

      {demo && (
        <div className="rounded-[var(--radius)] border border-dashed border-warning/50 bg-warning-soft/40 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-warning-ink">{t("demoTitle")}</p>
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {DEMO.map((r) => (
              <button key={r} type="button" className="rounded-lg border border-line bg-surface px-2 py-1.5 text-xs font-medium hover:border-primary"
                onClick={() => { setEmail(`${r}@demo.spetion.uz`); setPassword("SpetionDemo#2026"); }}>
                {t(`demo.${r}`)}
              </button>
            ))}
          </div>
          <p className="mt-2 text-xs text-muted">{t("demoNote")}</p>
        </div>
      )}
    </div>
  );
}
