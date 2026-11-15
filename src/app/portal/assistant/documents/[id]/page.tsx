import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { Badge, Card } from "@/components/ui";
import { fmtDate } from "@/lib/format";
import { requireSession } from "@/lib/session";

export const metadata = { title: "Source document" };

/** Reader for an AI source document (students only ever see approved ones — enforced by RLS). */
export default async function AiDocument({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const t = await getTranslations();
  const locale = await getLocale();
  const s = await requireSession();
  const { data: doc } = await s.supabase.from("ai_documents").select("title, status, grade, locale, created_at").eq("id", id).maybeSingle();
  if (!doc) notFound();
  const { data: chunks } = await s.supabase.from("ai_document_chunks").select("content").eq("document_id", id).order("idx").limit(400);
  return (
    <article className="mx-auto max-w-3xl">
      <Card className="!p-6 sm:!p-10">
        <div className="flex flex-wrap gap-1.5">{doc.status !== "approved" && <Badge tone="warning">{t(`aiDocs.status.${doc.status}`)}</Badge>}{doc.grade && <Badge tone="primary">{t("notes.gradeN", { n: doc.grade })}</Badge>}<Badge>{doc.locale.toUpperCase()}</Badge></div>
        <h1 className="mt-3 text-2xl font-bold">{doc.title}</h1>
        <p className="mt-1 text-xs text-muted">{fmtDate(doc.created_at, locale)}</p>
        <div className="mt-6 space-y-4 whitespace-pre-line text-[0.95rem] leading-relaxed">
          {((chunks ?? []) as { content: string }[]).map((c, i) => <p key={i}>{c.content}</p>)}
        </div>
      </Card>
    </article>
  );
}
