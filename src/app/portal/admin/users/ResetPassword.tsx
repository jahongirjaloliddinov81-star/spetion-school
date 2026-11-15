"use client";
import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { KeyRound, Loader2 } from "lucide-react";
import { resetUserPassword } from "./actions";
import { Credentials } from "./Credentials";

/** "New password" for one user; the new password is shown once to hand over. */
export function ResetPassword({ userId, name, login }: { userId: string; name: string; login: string | null }) {
  const t = useTranslations("admin");
  const [pw, setPw] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const [pending, start] = useTransition();
  if (pw) return <div className="text-left"><Credentials name={name} login={login ?? undefined} password={pw} /></div>;
  return (
    <button type="button" disabled={pending} className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
      onClick={() => { if (!window.confirm(t("resetConfirm", { name }))) return; start(async () => { const r = await resetUserPassword(userId); if (r.password) setPw(r.password); else setError(true); }); }}>
      {pending ? <Loader2 className="size-3.5 animate-spin" /> : <KeyRound className="size-3.5" />}{error ? t("error.generic") : t("newPassword")}
    </button>
  );
}
