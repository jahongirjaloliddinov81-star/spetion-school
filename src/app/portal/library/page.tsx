import { getLocale, getTranslations } from "next-intl/server";
import Link from "next/link";
import { BookMarked, BookOpen, Bookmark, BookmarkCheck, ExternalLink, FileDown, Library, Search, Trash2 } from "lucide-react";
import { Badge, Card, CardHeader, EmptyState, PageHeader, Button } from "@/components/ui";
import { className, fmtDate, pick } from "@/lib/format";
import { getStudentClass, getSubjects } from "@/lib/queries";
import { requireSession } from "@/lib/session";
import { cn } from "@/lib/cn";
import { isStaticMedia, staticMediaUrl } from "@/lib/media";
import { AddResource } from "./AddResource";
import { removeResource, toggleBookmark } from "./actions";
import { Progress } from "./Progress";

export const metadata = { title: "Library" };

export default async function LibraryPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const t = await getTranslations();
  const locale = await getLocale();
  const s = await requireSession();
  const staff = ["teacher", "director", "admin"].includes(s.profile.role);
  const myClass = s.profile.role === "student" ? await getStudentClass(s.supabase, s.profile.id) : null;
  const grade = sp.grade === "all" ? null : Number(sp.grade ?? myClass?.grade ?? 0) || null;
  const subjects = await getSubjects(s.supabase);
  let q = s.supabase.from("library_items").select("id, title, author, description, kind, grade, subject_id, locale, url, storage_path, cover_path, class_id, created_by, created_at").order("grade").order("title").limit(200);
  if (grade) q = q.or(`grade.eq.${grade},grade.is.null`);
  if (sp.subject) q = q.eq("subject_id", sp.subject);
  if (sp.kind) q = q.eq("kind", sp.kind);
  if (sp.q) q = q.or(`title.ilike.%${sp.q.replace(/[%_,()]/g, "")}%,author.ilike.%${sp.q.replace(/[%_,()]/g, "")}%`);
  const [{ data: bm }, { data: prog }] = await Promise.all([
    s.supabase.from("bookmarks").select("library_item_id, study_note_id, study_notes(id, title, grade)").eq("user_id", s.profile.id),
    s.supabase.from("reading_progress").select("library_item_id, percent").eq("user_id", s.profile.id),
  ]);
  const marks = (bm ?? []) as unknown as { library_item_id: string | null; study_note_id: string | null; study_notes: { id: string; title: string; grade: number } | null }[];
  const marked = new Set(marks.map((m) => m.library_item_id).filter(Boolean) as string[]);
  const progress = new Map(((prog ?? []) as { library_item_id: string; percent: number }[]).map((p) => [p.library_item_id, p.percent]));
  const shelf = sp.shelf === "1";
  if (shelf) q = q.in("id", marked.size ? [...marked] : ["00000000-0000-0000-0000-000000000000"]);
  const { data } = await q;
  const items = (data ?? []) as { id: string; title: string; author: string | null; description: string; kind: string; grade: number | null; subject_id: string | null; locale: string | null; url: string | null; storage_path: string | null; cover_path: string | null; class_id: string | null; created_by: string; created_at: string }[];
  const links = new Map<string, string>();
  items.forEach((i) => { if (isStaticMedia(i.storage_path)) links.set(i.id, staticMediaUrl(i.storage_path)); });
  await Promise.all(items.filter((i) => i.storage_path && !isStaticMedia(i.storage_path)).map(async (i) => { const { data: u } = await s.supabase.storage.from("library-books").createSignedUrl(i.storage_path!, 900); if (u) links.set(i.id, u.signedUrl); }));
  const subjectBy = new Map(subjects.map((x) => [x.id, x]));
  let classes: { id: string; label: string }[] = [];
  if (staff) {
    const { data: cl } = await s.supabase.from("classes").select("id, grade, letter, academic_years!inner(is_current)").eq("academic_years.is_current", true).order("grade");
    classes = ((cl ?? []) as { id: string; grade: number; letter: string }[]).map((c) => ({ id: c.id, label: className(c) }));
  }
  const qs = (o: Record<string, string | number | undefined>) => "?" + new URLSearchParams(Object.entries({ grade: grade ?? "all", subject: sp.subject, q: sp.q, kind: sp.kind, shelf: sp.shelf, ...o }).filter(([, v]) => v !== undefined && v !== "").map(([k, v]) => [k, String(v)])).toString();
  return (
    <div>
      <PageHeader title={t("nav.library")} subtitle={t("library.subtitle")} />
      <div className={staff ? "grid gap-4 lg:grid-cols-[1fr_20rem]" : ""}>
        <div>
          <form className="mb-3 flex flex-wrap gap-2">
            <input type="hidden" name="grade" value={grade ?? "all"} />
            <div className="relative min-w-48 flex-1"><Search className="absolute left-3 top-3 size-4 text-muted" />
              <input name="q" defaultValue={sp.q} placeholder={t("library.search")} aria-label={t("library.search")} className="h-10 w-full rounded-[10px] border border-line bg-surface pl-9 pr-3 text-sm" /></div>
            <select name="subject" defaultValue={sp.subject ?? ""} className="h-10 rounded-[10px] border border-line bg-surface px-3 text-sm" aria-label={t("library.subject")}><option value="">{t("common.allSubjects")}</option>{subjects.map((x) => <option key={x.id} value={x.id}>{pick(x.name, locale)}</option>)}</select>
            <button className="h-10 rounded-[10px] border border-line bg-surface px-4 text-sm font-medium">{t("common.filter")}</button>
          </form>
          <div className="mb-3 flex flex-wrap gap-2" role="tablist" aria-label={t("library.views")}>
            <a href={qs({ shelf: "" })} role="tab" aria-selected={!shelf} className={cn("rounded-[10px] border px-3 py-1.5 text-sm font-medium", !shelf ? "border-primary bg-primary-soft text-primary" : "border-line")}>{t("library.all")}</a>
            <a href={qs({ shelf: "1", grade: "all" })} role="tab" aria-selected={shelf} className={cn("inline-flex items-center gap-1.5 rounded-[10px] border px-3 py-1.5 text-sm font-medium", shelf ? "border-primary bg-primary-soft text-primary" : "border-line")}><BookmarkCheck className="size-4" />{t("library.myShelf")} ({marks.length})</a>
          </div>
          {shelf && marks.some((m) => m.study_notes) && (
            <Card className="mb-4"><CardHeader title={t("library.savedNotes")} />
              <ul className="flex flex-wrap gap-2">{marks.filter((m) => m.study_notes).map((m) => (
                <li key={m.study_notes!.id}><Link href={`/portal/study-notes/${m.study_notes!.id}`} className="inline-flex items-center gap-1.5 rounded-full border border-line px-3 py-1 text-sm hover:border-primary hover:text-primary"><BookMarked className="size-4" />{m.study_notes!.title}</Link></li>
              ))}</ul>
            </Card>
          )}
          <div className="mb-4 flex flex-wrap gap-1.5">
            <a href={qs({ grade: "all" })} className={cn("rounded-full border px-3 py-1 text-xs font-medium", !grade ? "border-primary bg-primary-soft text-primary" : "border-line")}>{t("common.all")}</a>
            {Array.from({ length: 11 }, (_, i) => i + 1).map((g) => <a key={g} href={qs({ grade: g })} className={cn("rounded-full border px-3 py-1 text-xs font-medium", grade === g ? "border-primary bg-primary-soft text-primary" : "border-line")}>{t("notes.gradeN", { n: g })}</a>)}
          </div>
          {items.length === 0 ? <EmptyState icon={Library} title={t("library.empty")} /> : (
            <ul className="grid gap-3 md:grid-cols-2">
              {items.map((i) => (
                <li key={i.id}><Card className="flex h-full gap-3">
                  {isStaticMedia(i.cover_path)
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img src={staticMediaUrl(i.cover_path)} alt="" width={96} height={62} loading="lazy" className="h-[62px] w-24 shrink-0 rounded-lg border border-line object-cover" />
                    : <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary"><BookOpen className="size-5" /></span>}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap gap-1"><Badge>{t(`library.kind.${i.kind}`)}</Badge>{i.grade && <Badge tone="primary">{t("notes.gradeN", { n: i.grade })}</Badge>}{i.subject_id && <Badge>{pick(subjectBy.get(i.subject_id)?.name, locale)}</Badge>}</div>
                    <p className="mt-1.5 font-semibold">{i.title}</p>
                    {i.author && <p className="text-xs text-muted">{i.author}</p>}
                    <p className="text-xs text-muted">{t("library.published")}: {fmtDate(i.created_at, locale)}</p>
                    {i.description && <p className="mt-1 text-sm text-muted">{i.description}</p>}
                    <div className="mt-2 flex flex-wrap items-center gap-3 text-sm">
                      <form action={toggleBookmark.bind(null, "item", i.id)}><Button bare className={cn("inline-flex items-center gap-1 text-sm", marked.has(i.id) ? "text-primary" : "text-muted hover:text-primary")} aria-pressed={marked.has(i.id)}>{marked.has(i.id) ? <BookmarkCheck className="size-4" /> : <Bookmark className="size-4" />}{marked.has(i.id) ? t("library.saved") : t("library.save")}</Button></form>
                      <Progress itemId={i.id} value={progress.get(i.id) ?? null} />
                      {links.get(i.id) && <a href={links.get(i.id)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline"><FileDown className="size-4" />{t("library.open")}</a>}
                      {i.url && <a href={i.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline"><ExternalLink className="size-4" />{t("library.openLink")}</a>}
                      {(i.created_by === s.profile.id || s.profile.role === "admin") && <form action={removeResource.bind(null, i.id)} className="ml-auto"><Button bare className="text-muted hover:text-danger-ink" aria-label={t("library.remove")}><Trash2 className="size-4" /></Button></form>}
                    </div>
                  </div>
                </Card></li>
              ))}
            </ul>
          )}
        </div>
        {staff && <Card className="h-fit"><CardHeader title={t("library.addTitle")} /><AddResource subjects={subjects.map((x) => ({ id: x.id, label: pick(x.name, locale) }))} classes={classes} /></Card>}
      </div>
    </div>
  );
}
