import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/ui";
import { className, schoolToday } from "@/lib/format";
import { requireSession } from "@/lib/session";
import { EventForm } from "./EventForm";

export const metadata = { title: "New event" };

export default async function NewEvent() {
  const t = await getTranslations("calendar");
  const s = await requireSession(["teacher", "director", "admin"]);
  const leader = s.profile.role !== "teacher";
  const { data } = leader
    ? await s.supabase.from("classes").select("id, grade, letter, academic_years!inner(is_current)").eq("academic_years.is_current", true).order("grade").order("letter")
    : await s.supabase.from("teacher_assignments").select("klass:classes(id, grade, letter)").eq("teacher_id", s.profile.id);
  const rows = leader ? ((data ?? []) as { id: string; grade: number; letter: string }[]) : ((data ?? []) as unknown as { klass: { id: string; grade: number; letter: string } }[]).map((r) => r.klass);
  const classes = [...new Map(rows.map((c) => [c.id, { id: c.id, label: className(c) }])).values()];
  const day = schoolToday();
  return <div><PageHeader title={t("newEvent")} /><EventForm classes={classes} leader={leader} defaults={{ start: `${day}T17:00`, end: `${day}T18:00` }} /></div>;
}
