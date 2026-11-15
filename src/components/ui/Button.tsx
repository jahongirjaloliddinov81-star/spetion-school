"use client";
import { useEffect, useRef, type ComponentProps } from "react";
import { useFormStatus } from "react-dom";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/cn";
import { toast } from "./toast";
import { btn, type Variant } from "./buttonStyles";

/**
 * Button. Inside a form that saves through a server action it shows a spinner
 * while saving and a green "Saved" message when it is done — unless the form
 * shows its own error/success message (an Alert), which then speaks for itself.
 * `bare` keeps the caller's own styling (small icon or text buttons).
 */
export function Button({ variant, size, bare = false, className, children, ...p }: ComponentProps<"button"> & { variant?: Variant; size?: "sm" | "md"; bare?: boolean }) {
  const { pending, action } = useFormStatus();
  const ref = useRef<HTMLButtonElement>(null);
  const wasPending = useRef(false);
  const submit = p.type !== "button" && p.type !== "reset";
  const saving = submit && pending && typeof action === "function";
  useEffect(() => {
    if (saving) { wasPending.current = true; return; }
    if (!wasPending.current) return;
    wasPending.current = false;
    const form = ref.current?.form;
    if (!form || !form.isConnected) return;
    // let the form re-render with its result first
    const id = window.setTimeout(() => {
      if (form.querySelector('[data-tone="danger"],[data-tone="warning"],[data-tone="success"]')) return;
      toast(variant === "danger" ? "done" : "saved");
    }, 60);
    return () => window.clearTimeout(id);
  }, [saving, variant]);
  return (
    <button ref={ref} className={bare ? className : cn(btn(variant, size), className)} aria-busy={saving || undefined} {...p}>
      {saving && !p.disabled && !bare && <Loader2 className="size-4 animate-spin" aria-hidden />}
      {children}
    </button>
  );
}
