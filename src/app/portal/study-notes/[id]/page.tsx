import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import { Bookmark, BookmarkCheck, ShieldCheck } from "lucide-react";
import { toggleBookmark } from "../../library/actions";
import { Badge, Card, Button } from "@/components/ui";
import { fmtDate, pick } from "@/lib/format";
import { requireSession } from "@/lib/session";
import type { L10n } from "@/lib/types";
import { PrintButton } from "./PrintButton";

export const metadata = { title: "Study note" };

export default async function StudyNote({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const t = await getTranslations();
  const locale = await getLocale();
  const s = await requireSession();
  const { data } = await s.supabase.from("study_notes").select("title, summary, content_md, grade, locale, status, published_at, subject:subjects(name, color), author:profiles!study_notes_author_id_fkey(full_name), reviewer:profiles!study_notes_reviewed_by_fkey(full_name)").eq("id", id).maybeSingle();
  if (!data) notFound();
  const { data: bm } = await s.supabase.from("bookmarks").select("id").eq("study_note_id", id).eq("user_id", s.profile.id).maybeSingle();
  const n = data as unknown as { title: string; summary: string; content_md: string; grade: number; locale: string; status: string; published_at: string | null; subject: { name: L10n; color: string }; author: { full_name: string }; reviewer: { full_name: string } | null };
  return (
    <article className="mx-auto max-w-3xl">
      <Card className="!p-6 sm:!p-10">
        <div className="flex flex-wrap items-center gap-1.5"><Badge>{pick(n.subject.name, locale)}</Badge><Badge tone="primary">{t("notes.gradeN", { n: n.grade })}</Badge><Badge>{n.locale.toUpperCase()}</Badge>
          <span className="ml-auto flex gap-2 no-print">{n.status === "published" && <form action={toggleBookmark.bind(null, "note", id)}><Button bare aria-pressed={!!bm} className="inline-flex items-center gap-1 rounded-full border border-line px-3 py-1 text-xs font-medium hover:bg-surface-2">{bm ? <BookmarkCheck className="size-3.5 text-primary" /> : <Bookmark className="size-3.5" />}{bm ? t("library.saved") : t("library.save")}</Button></form>}{["teacher", "director", "admin"].includes(s.profile.role) && <a href={`/portal/study-notes/${id}/edit`} className="inline-flex items-center rounded-full border border-line px-3 py-1 text-xs font-medium hover:bg-surface-2">{t("notes.edit")}</a>}<PrintButton label={t("notes.print")} /></span></div>
        <h1 className="mt-4 text-3xl font-bold">{n.title}</h1>
        <p className="mt-2 text-muted">{n.summary}</p>
        {/* Markdown is rendered without raw HTML (react-markdown escapes it), so teacher content cannot inject scripts. */}
        <div className="prose-spetion mt-8"><ReactMarkdown remarkPlugins={[remarkGfm, remarkMath]} rehypePlugins={[rehypeKatex]}>{n.content_md}</ReactMarkdown></div>
        <p className="mt-10 flex flex-wrap items-center gap-2 border-t border-line pt-4 text-xs text-muted">
          <ShieldCheck className="size-4 text-success-ink" />{t("notes.reviewed", { author: n.author.full_name, reviewer: n.reviewer?.full_name ?? "—" })}
          {n.published_at && <> · {fmtDate(n.published_at, locale, { day: "numeric", month: "long", year: "numeric" })}</>}
        </p>
      </Card>
    </article>
  );
}
