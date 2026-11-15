import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Card } from "@/components/ui";
import { Logo } from "@/components/shell/Logo";
import { LanguageSwitcher } from "@/components/shell/LanguageSwitcher";
import { getSession } from "@/lib/session";
import { className } from "@/lib/format";
import { Backdrop } from "@/components/shell/Backdrop";
import { WelcomeForm } from "./WelcomeForm";

export const metadata = { title: "Welcome" };

/** First sign-in of an account handed out by the school: the student fills in their details. */
export default async function WelcomePage() {
  const s = await getSession();
  if (!s) redirect("/login?next=/welcome");
  if (s.profile.role !== "student" || s.profile.profile_completed !== false) redirect("/portal");
  const t = await getTranslations("welcome");
  const [{ data: classes }, { data: mine }] = await Promise.all([
    s.supabase.rpc("current_classes"),
    s.supabase.from("class_students").select("class_id").eq("student_id", s.profile.id).limit(1).maybeSingle(),
  ]);
  const list = ((classes ?? []) as { id: string; grade: number; letter: string }[]).map((c) => ({ id: c.id, label: className(c) }));
  const max = new Date(Date.now() - 4 * 365 * 864e5).toISOString().slice(0, 10);
  return (
    <div className="relative min-h-dvh px-5 py-6 sm:px-10">
      <Backdrop />
      <div className="mx-auto flex max-w-xl items-center justify-between"><Link href="/"><Logo /></Link><LanguageSwitcher /></div>
      <div className="mx-auto mt-10 max-w-xl">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">{t("step")}</p>
        <h1 className="mt-2 font-display text-3xl font-bold tracking-tight sm:text-4xl">{t("title")}</h1>
        <p className="mt-2 text-muted">{t("subtitle")}</p>
        <Card className="mt-6"><WelcomeForm classes={list} currentClass={mine?.class_id} maxBirth={max} /></Card>
      </div>
    </div>
  );
}
