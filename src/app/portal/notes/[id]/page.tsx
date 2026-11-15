import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { Star, Trash2 } from "lucide-react";
import { Button, PageHeader } from "@/components/ui";
import { pick } from "@/lib/format";
import { getSubjects } from "@/lib/queries";
import { requireSession } from "@/lib/session";
import { MyNoteEditor } from "../MyNoteEditor";
import { deleteMyNote, toggleFavourite } from "../actions";
import { personalLinks } from "../links";

export const metadata = { title: "My note" };

export default async function MyNote({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const t = await getTranslations();
  const locale = await getLocale();
  const s = await requireSession(["student"]);
  const { data: note } = await s.supabase.from("student_notes").select("id, title, body, folder, subject_id, is_favourite").eq("id", id).eq("owner_id", s.profile.id).maybeSingle();
  if (!note) notFound();
  const [subjects, { data }, links] = await Promise.all([
    getSubjects(s.supabase),
    s.supabase.from("student_notes").select("folder").eq("owner_id", s.profile.id),
    personalLinks(s.supabase, s.profile.id, note.body),
  ]);
  const folders = [...new Set(((data ?? []) as { folder: string | null }[]).map((n) => n.folder).filter(Boolean) as string[])].sort();
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={note.title} actions={
        <div className="flex gap-2">
          <form action={toggleFavourite.bind(null, note.id, !note.is_favourite)}>
            <Button variant="secondary" size="sm" aria-pressed={note.is_favourite}><Star className={note.is_favourite ? "size-4 fill-warning text-warning" : "size-4"} />{note.is_favourite ? t("myNotes.unfavourite") : t("myNotes.makeFavourite")}</Button>
          </form>
          <form action={deleteMyNote.bind(null, note.id)}><Button variant="ghost" size="sm"><Trash2 className="size-4" />{t("myNotes.delete")}</Button></form>
        </div>} />
      <MyNoteEditor note={note} subjects={subjects.map((x) => ({ id: x.id, label: pick(x.name, locale) }))} folders={folders} links={links} saved={sp.saved === "1"} />
    </div>
  );
}
