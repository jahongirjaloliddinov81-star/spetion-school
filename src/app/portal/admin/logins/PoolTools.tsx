"use client";
import { useActionState, useState } from "react";
import { useTranslations } from "next-intl";
import { Eye, KeyRound, Loader2, Printer, Shuffle, UserPlus } from "lucide-react";
import { Alert, Button, Field, Input, Select } from "@/components/ui";
import { submitKeepingInput } from "@/lib/submit";
import { Credentials } from "../users/Credentials";
import { classSheet, createLogins, revealPassword, takeFreeLogin, type Cred, type PoolState } from "./actions";

/** Prints a sheet of logins; text is inserted with textContent only (no HTML injection). */
function printSheet(title: string, rows: Cred[], labels: { login: string; password: string; name: string; site: string }) {
  const w = window.open("", "_blank", "width=720,height=800");
  if (!w) return;
  w.document.title = title;
  const d = w.document;
  const style = d.createElement("style");
  style.textContent = "body{font:14px/1.4 system-ui,sans-serif;padding:24px}h1{font-size:18px}table{border-collapse:collapse;width:100%}td,th{border:1px solid #ccc;padding:8px;text-align:left}td.mono{font-family:ui-monospace,monospace;font-weight:600}.cut{border-bottom:1px dashed #999}";
  d.head.appendChild(style);
  const h = d.createElement("h1"); h.textContent = `Spetion Private School — ${title}`; d.body.appendChild(h);
  const p = d.createElement("p"); p.textContent = `${labels.site}: ${window.location.origin}/login`; d.body.appendChild(p);
  const table = d.createElement("table");
  const head = table.insertRow();
  [labels.name, labels.login, labels.password].forEach((x) => { const th = d.createElement("th"); th.textContent = x; head.appendChild(th); });
  rows.forEach((r) => {
    const tr = table.insertRow(); tr.className = "cut";
    const a = tr.insertCell(); a.textContent = r.fullName ?? "";
    const b = tr.insertCell(); b.className = "mono"; b.textContent = r.login;
    const c = tr.insertCell(); c.className = "mono"; c.textContent = r.password ?? "—";
  });
  d.body.appendChild(table);
  w.print();
}

export function CreatePool({ classes }: { classes: { id: string; label: string }[] }) {
  const t = useTranslations("logins");
  const [state, action, pending] = useActionState<PoolState, FormData>(createLogins, {});
  const labels = { login: t("login"), password: t("password"), name: t("name"), site: t("site") };
  return (
    <form onSubmit={submitKeepingInput(action)} className="space-y-3">
      {state.error && <Alert tone="danger">{t(`error.${state.error}`)}</Alert>}
      <div className="grid grid-cols-[1fr_6rem] gap-2">
        <Field label={t("class")} htmlFor="cp-class"><Select id="cp-class" name="classId" required defaultValue="">
          <option value="" disabled>{t("chooseClass")}</option>{classes.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</Select></Field>
        <Field label={t("count")} htmlFor="cp-count"><Input id="cp-count" name="count" type="number" min={1} max={60} defaultValue={25} required /></Field>
      </div>
      <Button className="w-full" disabled={pending}>{pending ? <Loader2 className="size-4 animate-spin" /> : <UserPlus className="size-4" />}{t("create")}</Button>
      {state.created && (
        <div className="rounded-lg border border-success/40 p-3 text-sm" data-testid="created-logins">
          <p className="font-medium">{t("createdN", { n: state.created.length })}</p>
          <p className="mt-1 font-mono text-xs text-muted">{state.created.map((c) => c.login).join(", ")}</p>
          <button type="button" onClick={() => printSheet(t("sheetTitle"), state.created!, labels)} className="mt-2 inline-flex items-center gap-1 rounded-full border border-line px-2.5 py-1 text-xs font-medium hover:border-primary"><Printer className="size-3.5" />{t("print")}</button>
        </div>
      )}
    </form>
  );
}

export function TakeFree({ classes }: { classes: { id: string; label: string }[] }) {
  const t = useTranslations("logins");
  const [state, action, pending] = useActionState<PoolState, FormData>(takeFreeLogin, {});
  return (
    <form onSubmit={submitKeepingInput(action)} className="space-y-3">
      {state.error && <Alert tone={state.error === "noFree" ? "warning" : "danger"}>{t(`error.${state.error}`)}</Alert>}
      <Field label={t("class")} htmlFor="tf-class"><Select id="tf-class" name="classId" required defaultValue="">
        <option value="" disabled>{t("chooseClass")}</option>{classes.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</Select></Field>
      <Button className="w-full" disabled={pending}>{pending ? <Loader2 className="size-4 animate-spin" /> : <Shuffle className="size-4" />}{t("take")}</Button>
      {state.taken && <Credentials name={state.taken.className} login={state.taken.login} password={state.taken.password ?? ""} />}
    </form>
  );
}

export function RevealPassword({ userId }: { userId: string }) {
  const t = useTranslations("logins");
  const [pw, setPw] = useState<string | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  if (pw !== undefined) return <span className="font-mono text-sm font-semibold" data-testid="revealed">{pw ?? t("notStored")}</span>;
  return (
    <button type="button" disabled={busy} onClick={async () => { setBusy(true); const r = await revealPassword(userId); setPw(r.error ? null : r.password ?? null); setBusy(false); }}
      className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
      {busy ? <Loader2 className="size-3.5 animate-spin" /> : <Eye className="size-3.5" />}{t("show")}
    </button>
  );
}

export function PrintClass({ classId, label }: { classId: string; label: string }) {
  const t = useTranslations("logins");
  const [busy, setBusy] = useState(false);
  const labels = { login: t("login"), password: t("password"), name: t("name"), site: t("site") };
  return (
    <button type="button" disabled={busy} onClick={async () => { setBusy(true); const r = await classSheet(classId); setBusy(false); if (r.rows) printSheet(label, r.rows, labels); }}
      className="inline-flex items-center gap-1.5 rounded-[10px] border border-line px-3 py-1.5 text-sm font-medium hover:border-primary">
      {busy ? <Loader2 className="size-4 animate-spin" /> : <KeyRound className="size-4" />}{t("printClass")}
    </button>
  );
}
