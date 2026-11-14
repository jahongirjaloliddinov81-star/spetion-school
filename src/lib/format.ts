import { intlTag, type Locale } from "@/i18n/config";
import type { ClassRow, L10n } from "./types";
import { SCHOOL_TZ } from "./lesson-clock";

/** Pick a translation from a {en,uz,ru} JSON value, falling back sensibly. */
export function pick(value: L10n | null | undefined, locale: string): string {
  if (!value) return "";
  return value[locale as Locale] || value.uz || value.en || value.ru || "";
}

export function fmtDate(d: string | Date, locale: string, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" }) {
  const date = typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) ? new Date(`${d}T12:00:00Z`) : new Date(d);
  return new Intl.DateTimeFormat(intlTag[locale as Locale] ?? "uz-Latn-UZ", { timeZone: SCHOOL_TZ, ...opts }).format(date);
}
export const fmtDateTime = (d: string | Date, locale: string) =>
  fmtDate(d, locale, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
export const fmtTime = (t: string) => t.slice(0, 5);

export const className = (c: Pick<ClassRow, "grade" | "letter"> | null | undefined) => (c ? `${c.grade}-${c.letter}` : "");

/** Average on the 5-point scale, rounded to 2 dp. */
export function avg5(rows: { score: number; max_score: number }[]) {
  if (rows.length === 0) return null;
  const v = rows.reduce((s, r) => s + (Number(r.score) / Number(r.max_score)) * 5, 0) / rows.length;
  return Math.round(v * 100) / 100;
}

export function markTone(score: number, max = 5): "success" | "primary" | "warning" | "danger" {
  const v = (score / max) * 5;
  if (v >= 4.5) return "success";
  if (v >= 3.5) return "primary";
  if (v >= 2.5) return "warning";
  return "danger";
}

/** Today's ISO date in the school timezone. */
export function schoolToday(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: SCHOOL_TZ }).format(now);
}
