import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { FolderOpen, NotebookPen, Plus, Search, Star } from "lucide-react";
import { Badge, Card, EmptyState, LinkButton, PageHeader } from "@/components/ui";
import { cn } from "@/lib/cn";
import { fmtDate, pick } from "@/lib/format";
import { getSubjects } from "@/lib/queries";
import { requireSession } from "@/lib/session";

export const metadata = { title: "My notes" };

export default async function MyNotesPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const t = await getTranslations();
  const locale = await getLocale();
  const s = await requireSession(["student"]);
  const subjects = await getSubjects(s.supabase);
  const { data: all } = await s.supabase.from("student_notes").select("folder").eq("owner_id", s.profile.id);
  const folders = [...new Set(((all ?? []) as { folder: string | null }[]).map((n) => n.folder).filter(Boolean) as string[])].sort();
  let q = s.supabase.from("student_notes").select("id, title, body, folder, subject_id, is_favourite, updated_at").eq("owner_id", s.profile.id)
    .order("is_favourite", { ascending: false }).order("updated_at", { ascending: false }).limit(200);
  const term = (sp.q ?? "").replace(/[%_,()]/g, "").trim();
  if (term) q = q.or(`title.ilike.%${term}%,body.ilike.%${term}%`);
  if (sp.folder) q = q.eq("folder", sp.folder);
  if (sp.subject) q = q.eq("subject_id", sp.subject);
  if (sp.fav === "1") q = q.eq("is_favourite", true);
  const { data } = await q;
  const notes = (data ?? []) as { id: string; title: string; body: string; folder: string | null; subject_id: string | null; is_favourite: boolean; updated_at: string }[];
  const subjectBy = new Map(subjects.map((x) => [x.id, x]));
  const qs = (o: Record<string, string | undefined>) => "?" + new URLSearchParams(Object.entries({ q: sp.q, folder: sp.folder, subject: sp.subject, fav: sp.fav, ...o }).filter(([, v]) => v).map(([k, v]) => [k, v!])).toString();
  const preview = (b: string) => b.replace(/!\[[^\]]*\]\([^)]*\)/g, "").replace(/[#*_`>$|-]/g, " ").replace(/\s+/g, " ").trim().slice(0, 140);

  return (
    <div>
      <PageHeader title={t("nav.myNotes")} subtitle={t("myNotes.subtitle")} actions={<LinkButton href="/portal/notes/new"><Plus className="size-4" />{t("myNotes.new")}</LinkButton>} />
      <div className="grid gap-4 lg:grid-cols-[14rem_1fr]">
        <nav aria-label={t("myNotes.folders")} className="space-y-1">
          <a href={qs({ folder: undefined, fav: undefined })} className={cn("flex items-center gap-2 rounded-[10px] px-3 py-2 text-sm", !sp.folder && sp.fav !== "1" ? "bg-primary-soft font-medium text-primary" : "hover:bg-surface-2")}><NotebookPen className="size-4" />{t("myNotes.all")}</a>
          <a href={qs({ fav: "1", folder: undefined })} className={cn("flex items-center gap-2 rounded-[10px] px-3 py-2 text-sm", sp.fav === "1" ? "bg-primary-soft font-medium text-primary" : "hover:bg-surface-2")}><Star className="size-4" />{t("myNotes.favourites")}</a>
          {folders.map((f) => (
            <a key={f} href={qs({ folder: f, fav: undefined })} className={cn("flex items-center gap-2 rounded-[10px] px-3 py-2 text-sm", sp.folder === f ? "bg-primary-soft font-medium text-primary" : "hover:bg-surface-2")}><FolderOpen className="size-4" /><span className="truncate">{f}</span></a>
          ))}
        </nav>
        <div>
          <form className="mb-4 flex flex-wrap gap-2">
            {sp.folder && <input type="hidden" name="folder" value={sp.folder} />}
            {sp.fav && <input type="hidden" name="fav" value={sp.fav} />}
            <div className="relative min-w-48 flex-1"><Search className="absolute left-3 top-3 size-4 text-muted" />
              <input name="q" defaultValue={sp.q} placeholder={t("myNotes.search")} aria-label={t("myNotes.search")} className="h-10 w-full rounded-[10px] border border-line bg-surface pl-9 pr-3 text-sm" /></div>
            <select name="subject" defaultValue={sp.subject ?? ""} aria-label={t("myNotes.subject")} className="h-10 rounded-[10px] border border-line bg-surface px-3 text-sm"><option value="">{t("common.allSubjects")}</option>{subjects.map((x) => <option key={x.id} value={x.id}>{pick(x.name, locale)}</option>)}</select>
            <button className="h-10 rounded-[10px] border border-line bg-surface px-4 text-sm font-medium">{t("common.filter")}</button>
          </form>
          {notes.length === 0
            ? <EmptyState icon={NotebookPen} title={term || sp.folder || sp.fav ? t("myNotes.noMatch") : t("myNotes.empty")} text={t("myNotes.emptyText")} action={<LinkButton href="/portal/notes/new" size="sm"><Plus className="size-4" />{t("myNotes.new")}</LinkButton>} />
            : (
              <ul className="grid gap-3 md:grid-cols-2">
                {notes.map((n) => (
                  <li key={n.id}><Link href={`/portal/notes/${n.id}`} className="block h-full"><Card className="h-full transition hover:border-primary">
                    <div className="flex items-start gap-2">
                      <p className="min-w-0 flex-1 font-semibold">{n.title}</p>
                      {n.is_favourite && <Star className="size-4 shrink-0 fill-warning text-warning" aria-label={t("myNotes.favourite")} />}
                    </div>
                    <p className="mt-1 line-clamp-2 text-sm text-muted">{preview(n.body) || "—"}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-1 text-xs text-muted">
                      {n.folder && <Badge><FolderOpen className="mr-1 inline size-3" />{n.folder}</Badge>}
                      {n.subject_id && <Badge tone="primary">{pick(subjectBy.get(n.subject_id)?.name, locale)}</Badge>}
                      <span className="ml-auto">{fmtDate(n.updated_at, locale)}</span>
                    </div>
                  </Card></Link></li>
                ))}
              </ul>
            )}
        </div>
      </div>
    </div>
  );
}
