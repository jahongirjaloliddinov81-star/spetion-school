"use client";
import { useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Loader2, Trash2, X } from "lucide-react";
import { Alert, Button, Input } from "@/components/ui";
import { cn } from "@/lib/cn";
import { deleteItem, type DeleteItemResult, type DeleteKind } from "@/lib/delete-item";

/** Red Noir confirmation dialog used by every delete button. */
export function DeleteDialog({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode }) {
  if (!open || typeof document === "undefined") return null;
  // Rendered into <body> so a delete button inside a link card never opens the link.
  return createPortal(
    <div className="fixed inset-0 z-[70] grid place-items-center bg-black/70 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label={title}
      onClick={(e) => { e.stopPropagation(); e.preventDefault(); onClose(); }}
      onKeyDown={(e) => { if (e.key === "Escape") onClose(); }}>
      <div className="card animate-rise w-full max-w-md !p-6 text-left shadow-lift" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-start justify-between gap-3">
          <h2 className="flex items-center gap-2 text-lg font-semibold"><Trash2 className="size-5 shrink-0 text-danger-ink" />{title}</h2>
          <button type="button" onClick={onClose} className="grid size-8 shrink-0 place-items-center rounded-full hover:bg-white/5" aria-label="×"><X className="size-4" /></button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

/**
 * A delete button with an "Are you sure?" step.
 * - look="icon": small bin icon (for rows and lists)
 * - look="pill": outlined red button with text (for page headers)
 * - confirmWord: the person must type this word first (for big deletes)
 * - redirectTo: where to go afterwards (when the current page is the deleted item)
 */
export function DeleteButton({ kind, id, name, warning, confirmWord, look = "icon", redirectTo, className }: {
  kind: DeleteKind; id: string | number; name: string; warning?: string; confirmWord?: string;
  look?: "icon" | "pill"; redirectTo?: string; className?: string;
}) {
  const t = useTranslations("deleting");
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [res, setRes] = useState<DeleteItemResult>({});
  const [pending, start] = useTransition();
  const input = useRef<HTMLInputElement>(null);
  const ok = !confirmWord || typed.trim().toLowerCase() === confirmWord.trim().toLowerCase();
  const title = t("deleteItem", { name });

  return (
    <>
      <button type="button" title={title} aria-label={look === "icon" ? title : undefined}
        onClick={(e) => { e.preventDefault(); e.stopPropagation(); setRes({}); setTyped(""); setOpen(true); if (confirmWord) setTimeout(() => input.current?.focus(), 20); }}
        className={cn(look === "icon"
          ? "grid size-8 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-danger-soft hover:text-danger-ink"
          : "inline-flex h-10 items-center gap-1.5 rounded-full border border-danger/40 px-4 text-sm font-medium text-danger-ink hover:bg-danger-soft", className)}>
        <Trash2 className="size-4" />{look === "pill" && t("delete")}
      </button>
      <DeleteDialog open={open} onClose={() => setOpen(false)} title={title}>
        <p className="text-sm">{t("itemText", { name })}</p>
        {warning && <p className="mt-2 text-sm text-danger-ink">{warning}</p>}
        {confirmWord && <>
          <label className="mt-4 block text-sm font-medium" htmlFor={`del-${kind}-${id}`}>{t("typeToConfirm", { name: confirmWord })}</label>
          <Input ref={input} id={`del-${kind}-${id}`} value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={confirmWord} autoComplete="off" className="mt-1.5" />
        </>}
        {res.error && <div className="mt-3"><Alert tone="danger">{t(`itemError.${res.error}`)}</Alert></div>}
        <div className="mt-5 flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={() => setOpen(false)}>{t("cancel")}</Button>
          <Button type="button" variant="danger" disabled={!ok || pending} onClick={() => start(async () => {
            const r = await deleteItem(kind, id); setRes(r);
            if (r.ok) { setOpen(false); if (redirectTo) router.push(redirectTo); router.refresh(); }
          })}>{pending && <Loader2 className="size-4 animate-spin" />}{t("confirmDelete")}</Button>
        </div>
      </DeleteDialog>
    </>
  );
}
