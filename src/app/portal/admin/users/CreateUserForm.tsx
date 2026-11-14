"use client";
import { useActionState, useState } from "react";
import { useTranslations } from "next-intl";
import { Copy, Loader2 } from "lucide-react";
import { Alert, Button, Field, Input, Select } from "@/components/ui";
import { createUser, type UserState } from "./actions";

export function CreateUserForm({ classes, students }: { classes: { id: string; label: string }[]; students: { id: string; label: string }[] }) {
  const t = useTranslations("admin");
  const [state, action, pending] = useActionState<UserState, FormData>(createUser, {});
  const [role, setRole] = useState("student");
  return (
    <form action={action} className="space-y-3">
      {state.ok && state.tempPassword && (
        <Alert tone="success"><p className="font-medium">{t("created")}</p><p className="mt-1">{t("tempPassword")}</p>
          <p className="mt-1 flex items-center gap-2 font-mono text-base">{state.tempPassword}
            <button type="button" onClick={() => navigator.clipboard.writeText(state.tempPassword!)} aria-label={t("copy")}><Copy className="size-4" /></button></p>
          <p className="mt-1 text-xs">{t("tempPasswordNote")}</p></Alert>
      )}
      {state.error && <Alert tone="danger">{t(`error.${state.error}`)}</Alert>}
      <Field label={t("fullName")} htmlFor="u-n"><Input id="u-n" name="fullName" required minLength={2} maxLength={120} /></Field>
      <Field label={t("email")} htmlFor="u-e"><Input id="u-e" name="email" type="email" required maxLength={200} /></Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label={t("role")} htmlFor="u-r"><Select id="u-r" name="role" value={role} onChange={(e) => setRole(e.target.value)}>
          {["student", "teacher", "parent", "director", "admin"].map((r) => <option key={r} value={r}>{t(`roleName.${r}`)}</option>)}</Select></Field>
        <Field label={t("language")} htmlFor="u-l"><Select id="u-l" name="locale" defaultValue="uz"><option value="uz">O‘zbekcha</option><option value="ru">Русский</option><option value="en">English</option></Select></Field>
      </div>
      {role === "student" && (<>
        <Field label={t("studentCode")} htmlFor="u-c"><Input id="u-c" name="studentCode" maxLength={40} /></Field>
        <Field label={t("class")} htmlFor="u-cl"><Select id="u-cl" name="classId" defaultValue=""><option value="">—</option>{classes.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</Select></Field>
      </>)}
      {role === "parent" && (
        <Field label={t("child")} htmlFor="u-ch"><Select id="u-ch" name="childId" defaultValue=""><option value="">—</option>{students.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</Select></Field>
      )}
      <Button disabled={pending}>{pending && <Loader2 className="size-4 animate-spin" />}{t("create")}</Button>
    </form>
  );
}
