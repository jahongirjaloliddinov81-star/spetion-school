import { getLocale, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/ui";
import { className, pick } from "@/lib/format";
import { requireSession } from "@/lib/session";
import { DEFAULT_WIDGETS } from "@/lib/widgets";
import type { L10n } from "@/lib/types";
import { SettingsForm } from "./SettingsForm";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const t = await getTranslations("settings");
  const locale = await getLocale();
  const s = await requireSession();
  const { data: me } = await s.supabase.from("profiles").select("phone, bio").eq("id", s.profile.id).single();
  const roleOptions: { key: string; label: string; options: { value: string; label: string }[] }[] = [];
  if (s.profile.role === "teacher") {
    const { data } = await s.supabase.from("teacher_assignments").select("class_id, subject_id, klass:classes(grade, letter), subject:subjects(name)").eq("teacher_id", s.profile.id);
    roleOptions.push({ key: "default_class_subject", label: t("defaultClass"), options: ((data ?? []) as unknown as { class_id: string; subject_id: string; klass: { grade: number; letter: string }; subject: { name: L10n } }[])
      .map((r) => ({ value: `${r.class_id}:${r.subject_id}`, label: `${className(r.klass)} · ${pick(r.subject.name, locale)}` })) });
  }
  if (s.profile.role === "parent") {
    const { data } = await s.supabase.from("parent_student_links").select("student:profiles!parent_student_links_student_id_fkey(id, full_name)").eq("parent_id", s.profile.id);
    roleOptions.push({ key: "default_child", label: t("defaultChild"), options: ((data ?? []) as unknown as { student: { id: string; full_name: string } }[]).map((r) => ({ value: r.student.id, label: r.student.full_name })) });
  }
  return (
    <div>
      <PageHeader title={t("title")} subtitle={t("subtitle")} />
      <SettingsForm role={s.profile.role} prefs={s.prefs} defaults={DEFAULT_WIDGETS[s.profile.role]} profile={{ phone: me?.phone ?? "", bio: me?.bio ?? "" }} roleOptions={roleOptions} />
    </div>
  );
}
