import { cn } from "@/lib/cn";

/** Shared button classes (used by Button on the client and LinkButton on the server). */
export type Variant = "primary" | "secondary" | "ghost" | "danger";
export const btn = (variant: Variant = "primary", size: "sm" | "md" = "md") =>
  cn(
    "inline-flex items-center justify-center gap-2 rounded-full font-medium transition-all active:scale-[.98] disabled:opacity-50 disabled:pointer-events-none whitespace-nowrap",
    size === "sm" ? "h-8 px-3.5 text-sm" : "h-10 px-5 text-sm",
    variant === "primary" && "bg-primary-fill text-on-primary shadow-[0_0_28px_-8px_var(--c-glow)] hover:brightness-110",
    variant === "secondary" && "bg-white/[0.04] text-fg border border-line hover:border-line-strong hover:bg-white/[0.07]",
    variant === "ghost" && "text-fg hover:bg-surface-2",
    variant === "danger" && "bg-danger text-white hover:opacity-90",
  );

