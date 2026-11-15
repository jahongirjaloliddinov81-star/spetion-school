"use client";
import { useLocale, useTranslations } from "next-intl";
import { useTransition } from "react";
import { locales, localeNames } from "@/i18n/config";
import { setLocale } from "@/app/actions";
import { cn } from "@/lib/cn";

/** Segmented UZ · EN · RU switch: one tap changes the language. */
export function LanguageSwitcher({ className }: { className?: string }) {
  const locale = useLocale();
  const t = useTranslations("common");
  const [pending, start] = useTransition();
  return (
    <div role="radiogroup" aria-label={t("language")}
      className={cn("flex h-9 shrink-0 items-center gap-0.5 rounded-full border border-white/10 bg-white/[0.06] p-1", pending && "opacity-60", className)}>
      {locales.map((l) => {
        const active = l === locale;
        return (
          <button key={l} type="button" role="radio" aria-checked={active} aria-label={`${l.toUpperCase()} — ${localeNames[l]}`} title={localeNames[l]}
            disabled={pending} onClick={() => { if (!active) start(() => setLocale(l)); }}
            className={cn("h-7 min-w-9 rounded-full px-2.5 text-xs font-semibold transition-colors",
              active ? "bg-primary-fill text-on-primary shadow-[0_0_16px_-4px_var(--c-glow)]" : "text-muted hover:text-fg")}>
            {l.toUpperCase()}
          </button>
        );
      })}
    </div>
  );
}
