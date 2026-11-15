import Link from "next/link";
import { DeleteButton } from "@/components/ui/DeleteButton";
import { getLocale, getTranslations } from "next-intl/server";
import { PenLine } from "lucide-react";
import { Badge, Card, CardHeader, EmptyState, PageHeader } from "@/components/ui";
import { className, fmtDateTime, pick } from "@/lib/format";
import { getStudentClass } from "@/lib/queries";
import { requireSession } from "@/lib/session";
import type { L10n } from "@/lib/types";
import { NewBoard } from "./NewBoard";

export const metadata = { title: "Whiteboards" };

export default async function BoardsPage() {
  const t = await getTranslations();
  const locale = await getLocale();
  const s = await requireSession(["student", "teacher", "director", "admin"]);
  const isTeacher = s.profile.role === "teacher";
  let q = s.supabase.from("whiteboards").select("id, title, topic, is_shared, updated_at, klass:classes(grade, letter), subject:subjects(name, color)").order("updated_at", { ascending: false }).limit(100);
  if (s.profile.role === "student") { const k = await getStudentClass(s.supabase, s.profile.id); q = q.eq("class_id", k?.id ?? "00000000-0000-0000-0000-000000000000").eq("is_shared", true); }
  if (isTeacher) q = q.eq("owner_id", s.profile.id);
  const { data } = await q;
  const boards = (data ?? []) as unknown as { id: string; title: string; topic: string | null; is_shared: boolean; updated_at: string; klass: { grade: number; letter: string } | null; subject: { name: L10n; color: string } | null }[];
  let options: { value: string; label: string }[] = [];
  if (isTeacher) {
    const { data: ta } = await s.supabase.from("teacher_assignments").select("class_id, subject_id, klass:classes(grade, letter), subject:subjects(name)").eq("teacher_id", s.profile.id);
    options = ((ta ?? []) as unknown as { class_id: string; subject_id: string; klass: { grade: number; letter: string }; subject: { name: L10n } }[]).map((p) => ({ value: `${p.class_id}:${p.subject_id}`, label: `${className(p.klass)} · ${pick(p.subject.name, locale)}` }));
  }
  return (
    <div>
      <PageHeader title={t("nav.whiteboards")} subtitle={isTeacher ? t("whiteboard.teacherSubtitle") : t("whiteboard.studentSubtitle")} />
      <div className={isTeacher ? "grid gap-4 lg:grid-cols-[1fr_20rem]" : ""}>
        {boards.length === 0 ? <EmptyState icon={PenLine} title={t("whiteboard.empty")} /> : (
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {boards.map((b) => (
              <li key={b.id} className="relative"><Link href={`/portal/whiteboards/${b.id}`}><Card className="h-full overflow-hidden !p-0 hover:shadow-card">
                <div className="bg-grid h-20 bg-surface-2" />
                <div className="p-4"><p className="font-semibold">{b.title}</p>
                  <p className="text-xs text-muted">{[b.klass && className(b.klass), b.subject && pick(b.subject.name, locale), b.topic].filter(Boolean).join(" · ")}</p>
                  <div className="mt-2 flex items-center justify-between text-xs text-muted">{fmtDateTime(b.updated_at, locale)}{isTeacher && <Badge tone={b.is_shared ? "success" : "neutral"}>{b.is_shared ? t("whiteboard.shared") : t("whiteboard.private")}</Badge>}</div></div>
              </Card></Link>
                {isTeacher && <DeleteButton kind="whiteboard" id={b.id} name={b.title} warning={t("deleting.warn.whiteboard")} className="absolute right-2 top-2 bg-surface/80 backdrop-blur" />}</li>
            ))}
          </ul>
        )}
        {isTeacher && <Card className="h-fit"><CardHeader title={t("whiteboard.new")} /><NewBoard options={options} /></Card>}
      </div>
    </div>
  );
}
