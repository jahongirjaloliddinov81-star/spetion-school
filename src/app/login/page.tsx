import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ShieldCheck } from "lucide-react";
import { Alert } from "@/components/ui";
import { Logo } from "@/components/shell/Logo";
import { LanguageSwitcher } from "@/components/shell/LanguageSwitcher";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { getSession } from "@/lib/session";
import { LoginForm } from "./LoginForm";

export const metadata = { title: "Login" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const t = await getTranslations("auth");
  if (isSupabaseConfigured && (await getSession())) redirect("/portal");
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.05fr_1fr]">
      <section className="relative hidden overflow-hidden bg-navy p-12 text-white lg:flex lg:flex-col">
        <div className="absolute inset-0 opacity-60" style={{ background: "radial-gradient(40rem 30rem at 80% 10%, #3B82F6 0%, transparent 60%), radial-gradient(30rem 20rem at 0% 100%, #155EEF 0%, transparent 60%)" }} />
        <div className="relative"><Link href="/"><Logo inverted /></Link></div>
        <div className="relative mt-auto max-w-md">
          <p className="font-display text-4xl font-extrabold leading-tight">{t("heroTitle")}</p>
          <p className="mt-4 text-blue-100">{t("heroText")}</p>
          <p className="mt-10 flex items-center gap-2 text-sm text-blue-200"><ShieldCheck className="size-4" />{t("privacyNote")}</p>
        </div>
      </section>
      <section className="flex flex-col px-5 py-6 sm:px-10">
        <div className="flex items-center justify-between">
          <Link href="/" className="lg:invisible"><Logo /></Link>
          <LanguageSwitcher />
        </div>
        <div className="mx-auto my-auto w-full max-w-sm py-10">
          {!isSupabaseConfigured && <div className="mb-4"><Alert tone="warning">{t("notConfigured")}</Alert></div>}
          {sp.link === "expired" && <div className="mb-4"><Alert tone="warning">{t("linkExpired")}</Alert></div>}
          <LoginForm next={sp.next} demo={process.env.NEXT_PUBLIC_DEMO_MODE === "true"} />
          <p className="mt-8 text-center text-xs text-muted">{t("accountsNote")}</p>
        </div>
      </section>
    </div>
  );
}
