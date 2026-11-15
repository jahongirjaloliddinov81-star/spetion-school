"use client";
import { useActionState, useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Loader2, RefreshCw } from "lucide-react";
import { Alert, Button, Field, Input, Select } from "@/components/ui";
import { generatePassword, suggestLogin } from "@/lib/login";
import { submitKeepingInput } from "@/lib/submit";
import { createUser, type UserState } from "./actions";
import { Credentials } from "./Credentials";

export function CreateUserForm({ classes, students }: { classes: { id: string; label: string }[]; students: { id: string; label: string }[] }) {
  const t = useTranslations("admin");
  const [state, action, pending] = useActionState<UserState, FormData>(createUser, {});
  const [role, setRole] = useState("student");
  const [method, setMethod] = useState<"login" | "email">("login");
  const [name, setName] = useState("");
  const [login, setLogin] = useState("");
  const [loginEdited, setLoginEdited] = useState(false);
  const [password, setPassword] = useState("");
  const form = useRef<HTMLFormElement>(null);
  const viaLogin = role !== "admin" && method === "login";

  useEffect(() => {
    if (!state.ok) return;
    form.current?.reset();
    setName(""); setLogin(""); setLoginEdited(false); setPassword("");
  }, [state]);

  return (
    <form ref={form} onSubmit={submitKeepingInput(action)} className="space-y-3">
      {state.ok && state.tempPassword && (
        <Alert tone="success"><p className="font-medium">{t("created")}</p><Credentials name={state.fullName} login={state.login} password={state.tempPassword} /></Alert>
      )}
      {state.error && <Alert tone="danger">{t(`error.${state.error}`)}</Alert>}
      <Field label={t("fullName")} htmlFor="u-n">
        <Input id="u-n" name="fullName" required minLength={2} maxLength={120} value={name}
          onChange={(e) => { setName(e.target.value); if (!loginEdited) setLogin(suggestLogin(e.target.value)); }} />
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label={t("role")} htmlFor="u-r"><Select id="u-r" name="role" value={role} onChange={(e) => setRole(e.target.value)}>
          {["student", "teacher", "parent", "director", "admin"].map((r) => <option key={r} value={r}>{t(`roleName.${r}`)}</option>)}</Select></Field>
        <Field label={t("language")} htmlFor="u-l"><Select id="u-l" name="locale" defaultValue="uz"><option value="uz">O‘zbekcha</option><option value="ru">Русский</option><option value="en">English</option></Select></Field>
      </div>
      {role !== "admin" && (
        <fieldset className="space-y-1">
          <legend className="mb-1 text-sm font-medium">{t("signInWith")}</legend>
          <label className="flex items-center gap-2 text-sm"><input type="radio" name="method" value="login" checked={method === "login"} onChange={() => setMethod("login")} className="size-4" />{t("methodLogin")}</label>
          <label className="flex items-center gap-2 text-sm"><input type="radio" name="method" value="email" checked={method === "email"} onChange={() => setMethod("email")} className="size-4" />{t("methodEmail")}</label>
        </fieldset>
      )}
      {role === "admin" && <><input type="hidden" name="method" value="email" /><p className="text-xs text-muted">{t("adminEmailOnly")}</p></>}
      {viaLogin
        ? <Field label={t("login")} hint={t("loginHint")} htmlFor="u-lg">
            <Input id="u-lg" name="login" required pattern="[a-z0-9][a-z0-9._\-]{2,31}" maxLength={32} autoCapitalize="none" spellCheck={false}
              value={login} onChange={(e) => { setLogin(e.target.value.toLowerCase()); setLoginEdited(true); }} />
          </Field>
        : <Field label={t("email")} htmlFor="u-e"><Input id="u-e" name="email" type="email" required maxLength={200} /></Field>}
      <Field label={t("password")} hint={t("passwordHint")} htmlFor="u-p">
        <div className="flex gap-2">
          <Input id="u-p" name="password" value={password} onChange={(e) => setPassword(e.target.value)} minLength={8} maxLength={72} autoComplete="new-password" spellCheck={false} className="font-mono" />
          <Button type="button" variant="secondary" onClick={() => setPassword(generatePassword())} aria-label={t("generate")}><RefreshCw className="size-4" /></Button>
        </div>
      </Field>
      {role === "student" && (<>
        <Field label={t("studentCode")} htmlFor="u-c"><Input id="u-c" name="studentCode" maxLength={40} /></Field>
        <Field label={t("class")} htmlFor="u-cl"><Select id="u-cl" name="classId" defaultValue=""><option value="">—</option>{classes.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</Select></Field>
      </>)}
      {role === "teacher" && (
        <Field label={t("homeroomClass")} hint={t("homeroomHint")} htmlFor="u-hr"><Select id="u-hr" name="homeroomClassId" defaultValue=""><option value="">—</option>{classes.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</Select></Field>
      )}
      {role === "parent" && (
        <Field label={t("child")} htmlFor="u-ch"><Select id="u-ch" name="childId" defaultValue=""><option value="">—</option>{students.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</Select></Field>
      )}
      <Button disabled={pending}>{pending && <Loader2 className="size-4 animate-spin" />}{t("create")}</Button>
    </form>
  );
}
