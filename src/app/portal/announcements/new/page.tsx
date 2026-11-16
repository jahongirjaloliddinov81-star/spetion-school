import { getTranslations } from "next-intl/server";
import { Alert, PageHeader } from "@/components/ui";
import { className } from "@/lib/format";
import { requireSession } from "@/lib/session";
import { AnnouncementForm } from "./AnnouncementForm";

export const metadata = { title: "New announcement" };

export default async function NewAnnouncement() {
  const t = await getTranslations();
  const s = await requireSession(["teacher", "director", "admin"]);
  const leadership = s.profile.role !== "teacher";
  const { data } = leadership
    ? await s.supabase.from("classes").select("id, grade, letter, academic_years!inner(is_current)").eq("academic_years.is_current", true).order("grade").order("letter")
    : await s.supabase.from("class_supervisors").select("classes(id, grade, letter)").eq("teacher_id", s.profile.id);
  const classes = leadership
    ? ((data ?? []) as { id: string; grade: number; letter: string }[]).map((c) => ({ id: c.id, label: className(c) }))
    : ((data ?? []) as unknown as { classes: { id: string; grade: number; letter: string } }[]).map((r) => ({ id: r.classes.id, label: className(r.classes) }));
  return (
    <div>
      <PageHeader title={t("announcements.new")} />
      {!leadership && classes.length === 0 ? <Alert tone="warning">{t("announcements.supervisorOnly")}</Alert> : <AnnouncementForm leadership={leadership} classes={classes} />}
    </div>
  );
}
