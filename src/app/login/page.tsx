import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ShieldCheck } from "lucide-react";
import { Alert } from "@/components/ui";
import { Logo } from "@/components/shell/Logo";
import { LanguageSwitcher } from "@/components/shell/LanguageSwitcher";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { getSession } from "@/lib/session";
import { Backdrop } from "@/components/shell/Backdrop";
import { LoginForm } from "./LoginForm";
import { InstallAppButton } from "@/components/shell/InstallApp";

export const metadata = { title: "Login" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const t = await getTranslations("auth");
  if (isSupabaseConfigured && (await getSession())) redirect("/portal");
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.05fr_1fr]">
      <Backdrop />
      <section data-theme="dark" className="relative hidden overflow-hidden border-r border-white/10 bg-black p-12 text-white lg:flex lg:flex-col">
        <div className="absolute inset-0" style={{ background: "radial-gradient(40rem 30rem at 80% 0%, rgb(239 35 60 / 0.28) 0%, transparent 60%), radial-gradient(30rem 20rem at 0% 100%, rgb(163 15 38 / 0.35) 0%, transparent 60%)" }} />
        <div className="absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.03)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.03)_1px,transparent_1px)] bg-[size:40px_40px] [mask-image:radial-gradient(circle_at_center,black_40%,transparent_80%)]" />
        <div className="relative"><Link href="/"><Logo inverted /></Link></div>
        <div className="relative mt-auto max-w-md">
          <p className="text-gradient font-display text-5xl font-semibold leading-[1.1] tracking-tighter">{t("heroTitle")}</p>
          <p className="mt-5 text-lg text-zinc-400">{t("heroText")}</p>
          <p className="mt-10 flex items-center gap-2 text-sm text-zinc-400"><ShieldCheck className="size-4 text-[#ef233c]" />{t("privacyNote")}</p>
        </div>
      </section>
      <section className="relative flex flex-col px-5 py-6 sm:px-10">
        <div className="flex items-center justify-between">
          <Link href="/" className="lg:invisible"><Logo /></Link>
          <div className="flex items-center gap-2"><InstallAppButton variant="pill" /><LanguageSwitcher /></div>
        </div>
        <div className="mx-auto my-auto w-full max-w-sm py-10">
          {!isSupabaseConfigured && <div className="mb-4"><Alert tone="warning">{t("notConfigured")}</Alert></div>}
          {sp.link === "expired" && <div className="mb-4"><Alert tone="warning">{t("linkExpired")}</Alert></div>}
          <LoginForm next={sp.next} />
          <p className="mt-8 text-center text-xs text-muted">{t("accountsNote")}</p>
        </div>
      </section>
    </div>
  );
}
