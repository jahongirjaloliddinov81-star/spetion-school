import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/ui";
import { pick } from "@/lib/format";
import { getSubjects } from "@/lib/queries";
import { requireSession } from "@/lib/session";
import { NoteEditor } from "../../NoteEditor";

export const metadata = { title: "Edit study note" };

export default async function EditNote({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { id } = await params;
  const sp = await searchParams;
  const t = await getTranslations("noteEditor");
  const locale = await getLocale();
  const s = await requireSession(["teacher", "director", "admin"]);
  const [{ data: note }, { data: perm }, subjects] = await Promise.all([
    s.supabase.from("study_notes").select("id, subject_id, grade, locale, title, summary, content_md, ai_assisted, status, author_id").eq("id", id).maybeSingle(),
    s.supabase.from("staff_permissions").select("permission").eq("user_id", s.profile.id).eq("permission", "content_review").maybeSingle(),
    getSubjects(s.supabase),
  ]);
  if (!note) notFound();
  return <div><PageHeader title={t("editTitle")} subtitle={t("subtitle")} />
    <NoteEditor note={note} saved={!!sp.saved} canReview={Boolean(perm) || s.profile.role === "admin"} subjects={subjects.map((x) => ({ id: x.id, label: pick(x.name, locale) }))} /></div>;
}
