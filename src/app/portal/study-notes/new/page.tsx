import { getLocale, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/ui";
import { pick } from "@/lib/format";
import { getSubjects } from "@/lib/queries";
import { requireSession } from "@/lib/session";
import { NoteEditor } from "../NoteEditor";

export const metadata = { title: "New study note" };

export default async function NewNote() {
  const t = await getTranslations("noteEditor");
  const locale = await getLocale();
  const s = await requireSession(["teacher", "director", "admin"]);
  const subjects = (await getSubjects(s.supabase)).map((x) => ({ id: x.id, label: pick(x.name, locale) }));
  return <div><PageHeader title={t("newTitle")} subtitle={t("subtitle")} /><NoteEditor subjects={subjects} canReview={false} /></div>;
}
