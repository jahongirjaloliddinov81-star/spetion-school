import { getLocale, getTranslations } from "next-intl/server";
import { DeleteButton } from "@/components/ui/DeleteButton";
import * as Icons from "lucide-react";
import { Award } from "lucide-react";
import { Card, EmptyState, PageHeader } from "@/components/ui";
import { ChildSwitcher } from "@/components/portal/ChildSwitcher";
import { fmtDate, pick } from "@/lib/format";
import { requireSession, resolveStudent } from "@/lib/session";
import { CardHeader } from "@/components/ui";
import { Award as AwardForm } from "./Award";
import type { L10n } from "@/lib/types";

export const metadata = { title: "Achievements" };
const toPascal = (s: string) => s.split("-").map((p) => p[0].toUpperCase() + p.slice(1)).join("");

export default async function AchievementsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const t = await getTranslations();
  const locale = await getLocale();
  const me = await requireSession();
  if (["teacher", "director", "admin"].includes(me.profile.role)) {
    const leader = me.profile.role !== "teacher";
    const { data: sup } = leader ? { data: null } : await me.supabase.from("class_supervisors").select("class_id").eq("teacher_id", me.profile.id);
    const classIds = ((sup ?? []) as { class_id: string }[]).map((c) => c.class_id);
    const { data: st } = leader ? await me.supabase.from("profiles").select("id, full_name").eq("role", "student").order("full_name")
      : await me.supabase.from("class_students").select("student:profiles(id, full_name)").in("class_id", classIds.length ? classIds : ["00000000-0000-0000-0000-000000000000"]);
    const students = leader ? ((st ?? []) as { id: string; full_name: string }[]) : ((st ?? []) as unknown as { student: { id: string; full_name: string } }[]).map((r) => r.student);
    const { data: ach } = await me.supabase.from("achievements").select("id, name").order("code");
    const { data: recent } = await me.supabase.from("student_achievements").select("id, awarded_on, student:profiles!student_achievements_student_id_fkey(full_name), achievement:achievements(name)").eq("awarded_by", me.profile.id).order("awarded_on", { ascending: false }).limit(20);
    return (
      <div className="grid gap-4 lg:grid-cols-[1fr_22rem]">
        <div><PageHeader title={t("nav.achievements")} subtitle={t("achievements.staffSubtitle")} />
          <Card className="!p-0"><ul className="divide-y divide-line">{((recent ?? []) as unknown as { id: string; awarded_on: string; student: { full_name: string }; achievement: { name: L10n } }[]).map((r) => (
            <li key={r.id} className="row-y flex items-center gap-3 px-4"><Award className="size-4 text-primary" /><span className="flex-1 text-sm"><b>{r.student.full_name}</b> · {pick(r.achievement.name, locale)}</span><span className="text-xs text-muted">{fmtDate(r.awarded_on, locale)}</span><a href={`/portal/achievements/${r.id}/certificate`} className="text-xs text-primary hover:underline">{t("achievements.certificate")}</a>
              <DeleteButton kind="award" id={r.id} name={`${pick(r.achievement.name, locale)} · ${r.student.full_name}`} /></li>
          ))}</ul>{!(recent ?? []).length && <p className="p-4 text-sm text-muted">{t("achievements.noneAwarded")}</p>}</Card></div>
        <Card className="h-fit">{students.length ? <><CardHeader title={t("achievements.awardTitle")} /><AwardForm students={students.map((x) => ({ id: x.id, label: x.full_name }))} achievements={((ach ?? []) as { id: string; name: L10n }[]).map((a) => ({ id: a.id, label: pick(a.name, locale) }))} /></>
          : <p className="text-sm text-muted">{t("achievements.onlySupervisors")}</p>}</Card>
      </div>
    );
  }
  const ctx = await resolveStudent(sp.child);
  const { data } = await ctx.supabase.from("student_achievements").select("id, awarded_on, note, achievement:achievements(name, icon), awarded:profiles!student_achievements_awarded_by_fkey(full_name)").eq("student_id", ctx.studentId).order("awarded_on", { ascending: false });
  const rows = (data ?? []) as unknown as { id: string; awarded_on: string; note: string | null; achievement: { name: L10n; icon: string }; awarded: { full_name: string } }[];
  return (
    <div>
      <ChildSwitcher items={ctx.children} current={ctx.studentId} />
      <PageHeader title={t("nav.achievements")} subtitle={t("achievements.subtitle")} />
      {rows.length === 0 ? <EmptyState icon={Award} title={t("achievements.empty")} text={t("achievements.emptyText")} /> : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {rows.map((r) => {
            const Icon = ((Icons as unknown as Record<string, typeof Award>)[toPascal(r.achievement.icon)]) ?? Award;
            return (
              <li key={r.id}><Card className="relative h-full overflow-hidden text-center">
                <div className="absolute inset-x-0 top-0 h-20 bg-gradient-to-br from-primary/20 to-navy/10" />
                <span className="relative mx-auto mt-4 grid size-16 place-items-center rounded-2xl bg-gradient-to-br from-primary to-navy text-white shadow-lift"><Icon className="size-7" /></span>
                <p className="relative mt-4 font-semibold">{pick(r.achievement.name, locale)}</p>
                {r.note && <p className="mt-1 text-sm text-muted">{r.note}</p>}
                <p className="mt-3 text-xs text-muted">{r.awarded.full_name} · {fmtDate(r.awarded_on, locale, { day: "numeric", month: "long", year: "numeric" })}</p>
                <a href={`/portal/achievements/${r.id}/certificate`} className="mt-3 inline-flex items-center rounded-full border border-line px-3 py-1 text-xs font-medium hover:border-primary hover:text-primary">{t("achievements.certificate")}</a>
              </Card></li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
