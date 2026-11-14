import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { BookMarked, Pencil, Plus, Search } from "lucide-react";
import { Badge, Card, EmptyState, LinkButton, PageHeader } from "@/components/ui";
import { pick } from "@/lib/format";
import { getStudentClass, getSubjects } from "@/lib/queries";
import { requireSession } from "@/lib/session";
import { cn } from "@/lib/cn";

export const metadata = { title: "Advanced Study Notes" };

export default async function StudyNotesPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const t = await getTranslations();
  const locale = await getLocale();
  const s = await requireSession();
  const myClass = s.profile.role === "student" ? await getStudentClass(s.supabase, s.profile.id) : null;
  const grade = Number(sp.grade ?? myClass?.grade ?? 0) || null;  // a fifth-grader sees Grade 5 by default
  const subjects = await getSubjects(s.supabase);
  let q = s.supabase.from("study_notes").select("id, title, summary, grade, subject_id, locale, status").order("grade").order("title");
  if (grade) q = q.eq("grade", grade);
  if (sp.subject) q = q.eq("subject_id", sp.subject);
  if (sp.q) q = q.ilike("title", `%${sp.q.replace(/[%_]/g, "")}%`);
  if (sp.review) q = q.eq("status", "in_review");
  const canWrite = ["teacher", "director", "admin"].includes(s.profile.role);
  const { data } = await q;
  const notes = (data ?? []) as { id: string; title: string; summary: string; grade: number; subject_id: string; locale: string; status: string }[];
  const subjectBy = new Map(subjects.map((x) => [x.id, x]));
  const link = (o: Record<string, string | number | null | undefined>) => "?" + new URLSearchParams(Object.entries({ grade: grade ?? "", subject: sp.subject, q: sp.q, ...o }).filter(([, v]) => v !== undefined && v !== null && v !== "").map(([k, v]) => [k, String(v)])).toString();

  return (
    <div>
      <PageHeader title={t("notes.title")} subtitle={t("notes.subtitle")} actions={canWrite ? <>
        <LinkButton href={sp.review ? "?" : "?review=1&grade=all"} variant="secondary">{sp.review ? t("common.all") : t("notes.reviewQueue")}</LinkButton>
        <LinkButton href="/portal/study-notes/new"><Plus className="size-4" />{t("notes.new")}</LinkButton></> : undefined} />
      <div className="mb-4 space-y-3">
        <form className="flex max-w-md gap-2">
          {grade && <input type="hidden" name="grade" value={grade} />}
          <div className="relative flex-1"><Search className="absolute left-3 top-3 size-4 text-muted" />
            <input name="q" defaultValue={sp.q} placeholder={t("notes.search")} className="h-10 w-full rounded-[10px] border border-line bg-surface pl-9 pr-3 text-sm" aria-label={t("notes.search")} /></div>
          <button className="h-10 rounded-[10px] border border-line bg-surface px-4 text-sm font-medium">{t("common.filter")}</button>
        </form>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label={t("notes.grade")}>
          <Link href={link({ grade: "all" })} className={cn("rounded-full border px-3 py-1 text-xs font-medium", !grade ? "border-primary bg-primary-soft text-primary" : "border-line")}>{t("common.all")}</Link>
          {Array.from({ length: 11 }, (_, i) => i + 1).map((g) => (
            <Link key={g} href={link({ grade: g })} className={cn("rounded-full border px-3 py-1 text-xs font-medium", grade === g ? "border-primary bg-primary-soft text-primary" : "border-line")}>{t("notes.gradeN", { n: g })}</Link>
          ))}
        </div>
      </div>
      {notes.length === 0 ? <EmptyState icon={BookMarked} title={t("notes.empty")} text={t("notes.emptyText")} /> : (
        <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {notes.map((n) => {
            const subj = subjectBy.get(n.subject_id);
            return (
              <li key={n.id}><Link href={canWrite && n.status !== "published" ? `/portal/study-notes/${n.id}/edit` : `/portal/study-notes/${n.id}`}><Card className="group h-full overflow-hidden !p-0 hover:shadow-card">
                <div className="h-1.5" style={{ background: subj?.color }} />
                <div className="p-5">
                  <div className="flex flex-wrap items-center gap-1.5"><Badge>{pick(subj?.name, locale)}</Badge><Badge tone="primary">{t("notes.gradeN", { n: n.grade })}</Badge>
                    <Badge>{n.locale.toUpperCase()}</Badge>{n.status !== "published" && <Badge tone="warning">{t(`notes.status.${n.status}`)}</Badge>}</div>
                  <p className="mt-3 font-semibold group-hover:text-primary">{n.title}</p>
                  <p className="mt-1 line-clamp-3 text-sm text-muted">{n.summary}</p>
                  {canWrite && n.status !== "published" && <p className="mt-2 inline-flex items-center gap-1 text-xs text-primary"><Pencil className="size-3" />{t("notes.edit")}</p>}
                </div>
              </Card></Link></li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
