import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { Logo } from "@/components/shell/Logo";
import { fmtDate, pick } from "@/lib/format";
import { requireSession } from "@/lib/session";
import type { L10n } from "@/lib/types";
import { PrintButton } from "../../../study-notes/[id]/PrintButton";

export const metadata = { title: "Certificate" };

/** Printable certificate. Who may open it (student, their parents, staff) is decided by RLS. */
export default async function Certificate({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const t = await getTranslations("certificate");
  const locale = await getLocale();
  const s = await requireSession();
  const { data } = await s.supabase.from("student_achievements")
    .select("awarded_on, note, achievement:achievements(name, description), student:profiles!student_achievements_student_id_fkey(full_name), awarded:profiles!student_achievements_awarded_by_fkey(full_name, role)")
    .eq("id", id).maybeSingle();
  if (!data) notFound();
  const c = data as unknown as { awarded_on: string; note: string | null; achievement: { name: L10n; description: L10n }; student: { full_name: string }; awarded: { full_name: string; role: string } };
  const desc = pick(c.achievement.description, locale);
  return (
    <div className="mx-auto max-w-4xl">
      <div className="no-print mb-3 flex justify-end"><PrintButton label={t("print")} /></div>
      <section aria-label={t("title")} className="certificate relative overflow-hidden rounded-[var(--radius)] border-[10px] border-double border-primary/40 bg-surface p-8 text-center sm:p-14">
        <div className="pointer-events-none absolute -right-16 -top-16 size-64 rounded-full bg-primary/10 blur-2xl" />
        <div className="relative flex justify-center"><Logo /></div>
        <p className="relative mt-8 text-sm font-semibold uppercase tracking-[0.3em] text-primary">{t("title")}</p>
        <p className="relative mt-6 text-muted">{t("presented")}</p>
        <p className="relative mt-2 font-display text-3xl font-extrabold sm:text-4xl">{c.student.full_name}</p>
        <p className="relative mt-6 text-muted">{t("for")}</p>
        <p className="relative mt-2 text-2xl font-bold text-primary">{pick(c.achievement.name, locale)}</p>
        {desc && <p className="relative mx-auto mt-2 max-w-xl text-sm text-muted">{desc}</p>}
        {c.note && <p className="relative mx-auto mt-3 max-w-xl italic">“{c.note}”</p>}
        <div className="relative mt-12 grid gap-8 text-sm sm:grid-cols-3">
          <div><p className="font-semibold">{fmtDate(c.awarded_on, locale, { day: "numeric", month: "long", year: "numeric" })}</p><p className="mt-1 border-t border-line pt-1 text-xs text-muted">{t("date")}</p></div>
          <div><p className="font-semibold">{c.awarded.full_name}</p><p className="mt-1 border-t border-line pt-1 text-xs text-muted">{t("awardedBy")}</p></div>
          <div><p className="font-semibold">&nbsp;</p><p className="mt-1 border-t border-line pt-1 text-xs text-muted">{t("director")}</p></div>
        </div>
        <p className="relative mt-10 text-xs text-muted">Spetion Private School · {t("place")}</p>
      </section>
    </div>
  );
}
