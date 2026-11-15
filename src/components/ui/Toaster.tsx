"use client";
import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { CheckCircle2 } from "lucide-react";
import type { ToastKind } from "./toast";

/** Green confirmation pill ("Saved ✓") after an action finishes. */
export function Toaster() {
  const t = useTranslations("common");
  const [msg, setMsg] = useState<{ kind: ToastKind; n: number } | null>(null);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => {
    const on = (e: Event) => {
      const kind = (e as CustomEvent<ToastKind>).detail;
      setMsg((m) => ({ kind, n: (m?.n ?? 0) + 1 }));
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setMsg(null), 2600);
    };
    window.addEventListener("spetion:toast", on);
    return () => { window.removeEventListener("spetion:toast", on); window.clearTimeout(timer.current); };
  }, []);
  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-20 z-[80] flex justify-center px-4 md:bottom-6">
      {msg && (
        <p key={msg.n} data-testid="toast" className="animate-rise flex items-center gap-2 rounded-full border border-[#22c55e]/40 bg-[#052e16]/95 px-4 py-2.5 text-sm font-semibold text-[#86efac] shadow-lift backdrop-blur">
          <CheckCircle2 className="size-4" aria-hidden />{t(msg.kind)}
        </p>
      )}
    </div>
  );
}
