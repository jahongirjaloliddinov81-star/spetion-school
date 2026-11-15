"use client";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { Check, Copy, Printer } from "lucide-react";

/** Sign-in details shown once after creating an account or resetting a password, ready to copy or print. */
export function Credentials({ name, login, password }: { name?: string; login?: string; password: string }) {
  const t = useTranslations("admin");
  const [copied, setCopied] = useState(false);
  const site = typeof window !== "undefined" ? `${window.location.origin}/login` : "/login";
  const text = `${name ? `${name}\n` : ""}${t("credSite")}: ${site}\n${login ? `${t("credLogin")}: ${login}\n` : ""}${t("credPassword")}: ${password}`;
  const print = () => {
    const w = window.open("", "_blank", "width=420,height=360");
    if (!w) return;
    w.document.title = "Spetion";
    const pre = w.document.createElement("pre");
    pre.style.cssText = "font: 16px/1.6 system-ui, sans-serif; padding: 24px; white-space: pre-wrap";
    pre.textContent = `Spetion Private School\n\n${text}\n\n${t("credChange")}`;   // textContent: no HTML injection
    w.document.body.appendChild(pre);
    w.print();
  };
  return (
    <div className="mt-2 rounded-lg border border-success/40 bg-surface p-3 text-fg" data-testid="credentials">
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
        {login && <><dt className="text-muted">{t("credLogin")}</dt><dd className="font-mono font-semibold">{login}</dd></>}
        <dt className="text-muted">{t("credPassword")}</dt><dd className="font-mono font-semibold">{password}</dd>
      </dl>
      <div className="mt-2 flex gap-2">
        <button type="button" onClick={() => { void navigator.clipboard.writeText(text); setCopied(true); }} className="inline-flex items-center gap-1 rounded-full border border-line px-2.5 py-1 text-xs font-medium hover:border-primary">
          {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}{copied ? t("copied") : t("copy")}</button>
        <button type="button" onClick={print} className="inline-flex items-center gap-1 rounded-full border border-line px-2.5 py-1 text-xs font-medium hover:border-primary"><Printer className="size-3.5" />{t("print")}</button>
      </div>
      <p className="mt-2 text-xs text-muted">{t("tempPasswordNote")}</p>
    </div>
  );
}
