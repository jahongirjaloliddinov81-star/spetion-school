import type { Metadata, Viewport } from "next";
import { NextIntlClientProvider } from "next-intl";
import { Toaster } from "@/components/ui/Toaster";
import { getLocale } from "next-intl/server";
import { getSession } from "@/lib/session";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { PwaRegister, installCaptureScript } from "@/components/shell/InstallApp";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Spetion Private School", template: "%s · Spetion" },
  description: "Spetion Private School — Uchkurgan, Namangan Region. Grades 1–11.",
  applicationName: "Spetion",
  appleWebApp: { capable: true, title: "Spetion", statusBarStyle: "black-translucent" },
};
export const viewport: Viewport = {
  themeColor: "#050505",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const locale = await getLocale();
  const prefs = isSupabaseConfigured ? (await getSession())?.prefs : null;
  return (
    <html
      lang={locale}
      data-theme={prefs?.theme ?? "dark"}
      data-accent={prefs?.accent ?? "spetion"}
      data-density={prefs?.density ?? "comfortable"}
      data-motion={prefs?.reduced_motion ? "reduced" : "full"}
      style={{ ["--font-scale" as string]: String(prefs?.font_scale ?? 1) }}
      suppressHydrationWarning
    >
      <head><script dangerouslySetInnerHTML={{ __html: installCaptureScript }} /></head>
      <body className="min-h-dvh">
        <NextIntlClientProvider>{children}<Toaster /><PwaRegister /></NextIntlClientProvider>
      </body>
    </html>
  );
}
