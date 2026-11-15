import { getLocale, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/ui";
import { pick } from "@/lib/format";
import { getSubjects } from "@/lib/queries";
import { requireSession } from "@/lib/session";
import { MyNoteEditor } from "../MyNoteEditor";

export const metadata = { title: "New note" };

export default async function NewMyNote() {
  const t = await getTranslations();
  const locale = await getLocale();
  const s = await requireSession(["student"]);
  const [subjects, { data }] = await Promise.all([getSubjects(s.supabase), s.supabase.from("student_notes").select("folder").eq("owner_id", s.profile.id)]);
  const folders = [...new Set(((data ?? []) as { folder: string | null }[]).map((n) => n.folder).filter(Boolean) as string[])].sort();
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={t("myNotes.new")} />
      <MyNoteEditor subjects={subjects.map((x) => ({ id: x.id, label: pick(x.name, locale) }))} folders={folders} links={{}} />
    </div>
  );
}
