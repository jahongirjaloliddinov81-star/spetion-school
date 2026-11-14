import { getRequestConfig } from "next-intl/server";
import { cookies, headers } from "next/headers";
import { defaultLocale, isLocale, LOCALE_COOKIE, type Locale } from "./config";

export default getRequestConfig(async () => {
  const fromCookie = (await cookies()).get(LOCALE_COOKIE)?.value;
  let locale: Locale = isLocale(fromCookie) ? fromCookie : defaultLocale;
  if (!isLocale(fromCookie)) {
    const accept = (await headers()).get("accept-language") ?? "";
    if (/^ru/i.test(accept)) locale = "ru";
    else if (/^en/i.test(accept)) locale = "en";
  }
  return {
    locale,
    timeZone: "Asia/Tashkent",
    messages: (await import(`../../messages/${locale}.json`)).default,
  };
});
