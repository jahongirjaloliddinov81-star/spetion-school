"use client";
import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Loader2, Trash2 } from "lucide-react";
import { Alert, Button, Input } from "@/components/ui";
import { DeleteDialog as Dialog } from "@/components/ui/DeleteButton";
import { deleteAccount, deleteClass, type DeleteResult } from "./actions";

/** Delete one account after confirmation. */
export function DeleteAccountButton({ userId, name, compact = false }: { userId: string; name: string; compact?: boolean }) {
  const t = useTranslations("deleting");
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [res, setRes] = useState<DeleteResult>({});
  const [pending, start] = useTransition();
  return (
    <>
      <button type="button" onClick={() => { setRes({}); setOpen(true); }} aria-label={compact ? t("deleteAccountOf", { name }) : undefined} title={t("deleteAccountOf", { name })}
        className={compact ? "grid size-8 place-items-center rounded-full text-muted hover:bg-danger-soft hover:text-danger-ink" : "text-xs font-medium text-danger-ink hover:underline"}>
        {compact ? <Trash2 className="size-4" /> : t("deleteAccount")}
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} title={t("deleteAccount")}>
        <p className="text-sm">{t("accountText", { name })}</p>
        <p className="mt-2 text-xs text-muted">{t("accountNote")}</p>
        {res.error && <div className="mt-3"><Alert tone="danger">{t(`error.${res.error}`)}</Alert></div>}
        <div className="mt-5 flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={() => setOpen(false)}>{t("cancel")}</Button>
          <Button type="button" variant="danger" disabled={pending} onClick={() => start(async () => {
            const r = await deleteAccount(userId); setRes(r);
            if (r.ok) { setOpen(false); router.refresh(); }
          })}>{pending && <Loader2 className="size-4 animate-spin" />}{t("confirmDelete")}</Button>
        </div>
      </Dialog>
    </>
  );
}

/** Delete a whole class: the administrator types the class name; optionally its student accounts too. */
export function DeleteClassButton({ classId, label, students }: { classId: string; label: string; students: number }) {
  const t = useTranslations("deleting");
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [withStudents, setWithStudents] = useState(true);
  const [typed, setTyped] = useState("");
  const [res, setRes] = useState<DeleteResult>({});
  const [pending, start] = useTransition();
  const input = useRef<HTMLInputElement>(null);
  const matches = typed.trim().toUpperCase().replace(/\s+/g, "") === label.toUpperCase();
  return (
    <>
      <button type="button" onClick={() => { setRes({}); setTyped(""); setOpen(true); setTimeout(() => input.current?.focus(), 20); }}
        className="inline-flex items-center gap-1.5 rounded-full border border-danger/40 px-3 py-1.5 text-sm font-medium text-danger-ink hover:bg-danger-soft">
        <Trash2 className="size-4" />{t("deleteClass", { name: label })}
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} title={t("deleteClass", { name: label })}>
        <p className="text-sm">{t("classText", { name: label })}</p>
        <label className="mt-4 flex items-start gap-2 text-sm">
          <input type="checkbox" checked={withStudents} onChange={(e) => setWithStudents(e.target.checked)} className="mt-0.5 accent-[var(--c-danger)]" />
          <span>{t("withStudents", { n: students })}<span className="block text-xs text-muted">{t("withStudentsNote")}</span></span>
        </label>
        <label className="mt-4 block text-sm font-medium" htmlFor="del-class-confirm">{t("typeToConfirm", { name: label })}</label>
        <Input ref={input} id="del-class-confirm" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={label} autoComplete="off" className="mt-1.5" />
        {res.error && <div className="mt-3"><Alert tone="danger">{t(`error.${res.error}`)}</Alert></div>}
        <div className="mt-5 flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={() => setOpen(false)}>{t("cancel")}</Button>
          <Button type="button" variant="danger" disabled={!matches || pending} onClick={() => start(async () => {
            const r = await deleteClass(classId, withStudents, typed); setRes(r);
            if (r.ok) { setOpen(false); router.push("?"); router.refresh(); }
          })}>{pending && <Loader2 className="size-4 animate-spin" />}{t("confirmDelete")}</Button>
        </div>
      </Dialog>
    </>
  );
}
