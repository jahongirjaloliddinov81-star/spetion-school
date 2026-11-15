"use client";
import { useLocale, useTranslations } from "next-intl";
import { useTransition } from "react";
import { ChevronDown, Languages } from "lucide-react";
import { locales, localeNames } from "@/i18n/config";
import { setLocale } from "@/app/actions";
import { cn } from "@/lib/cn";

/** Compact on every screen: shows the language code; the native select opens the full list. */
export function LanguageSwitcher({ className }: { className?: string }) {
  const locale = useLocale();
  const t = useTranslations("common");
  const [pending, start] = useTransition();
  return (
    <label className={cn("relative flex h-10 shrink-0 items-center gap-1 rounded-full border border-line bg-surface px-2.5 text-sm font-semibold hover:border-line-strong focus-within:ring-2 focus-within:ring-primary", pending && "opacity-60", className)}>
      <Languages className="size-4 text-muted" aria-hidden />
      <span aria-hidden>{locale.toUpperCase()}</span>
      <ChevronDown className="size-3.5 text-muted" aria-hidden />
      <select
        aria-label={t("language")}
        value={locale}
        onChange={(e) => start(() => setLocale(e.target.value))}
        className="absolute inset-0 cursor-pointer bg-surface text-fg opacity-0"
      >
        {locales.map((l) => <option key={l} value={l}>{localeNames[l]}</option>)}
      </select>
    </label>
  );
}
