export const locales = ["uz", "en", "ru"] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "uz";
export const LOCALE_COOKIE = "spetion_locale";
export const localeNames: Record<Locale, string> = { uz: "O‘zbekcha", en: "English", ru: "Русский" };
export const isLocale = (v: unknown): v is Locale => typeof v === "string" && (locales as readonly string[]).includes(v);
/** BCP-47 tags for Intl formatting */
export const intlTag: Record<Locale, string> = { uz: "uz-Latn-UZ", en: "en-GB", ru: "ru-RU" };
