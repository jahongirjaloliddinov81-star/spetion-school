import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { FileText } from "lucide-react";
import { Badge, Button, Card, CardHeader, EmptyState, PageHeader } from "@/components/ui";
import { fmtDate, pick } from "@/lib/format";
import { getSubjects } from "@/lib/queries";
import { requireSession } from "@/lib/session";
import { deleteDocument, reindexDocument, setDocumentStatus } from "./actions";
import { UploadForm } from "./UploadForm";

export const metadata = { title: "AI sources" };

export default async function AiDocuments() {
  const t = await getTranslations();
  const locale = await getLocale();
  const s = await requireSession(["teacher", "director", "admin"]);
  const [{ data }, subjects, { data: perm }] = await Promise.all([
    s.supabase.from("ai_documents").select("id, title, grade, locale, status, char_count, source_name, created_at, subject_id, uploaded_by, uploader:profiles!ai_documents_uploaded_by_fkey(full_name)").order("created_at", { ascending: false }).limit(100),
    getSubjects(s.supabase),
    s.supabase.from("staff_permissions").select("permission").eq("user_id", s.profile.id).eq("permission", "content_review").maybeSingle(),
  ]);
  const reviewer = s.profile.role !== "teacher" || !!perm;
  const { data: unindexed } = await s.supabase.from("ai_document_chunks").select("document_id").is("embedding", null).limit(5000);
  const missing = new Map<string, number>();
  for (const r of (unindexed ?? []) as { document_id: string }[]) missing.set(r.document_id, (missing.get(r.document_id) ?? 0) + 1);
  const docs = (data ?? []) as unknown as { id: string; title: string; grade: number | null; locale: string; status: string; char_count: number; source_name: string; created_at: string; subject_id: string | null; uploaded_by: string; uploader: { full_name: string } | null }[];
  const subjectBy = new Map(subjects.map((x) => [x.id, x]));
  const tone = (st: string) => (st === "approved" ? "success" : st === "archived" ? "neutral" : "warning") as "success" | "neutral" | "warning";
  return (
    <div>
      <PageHeader title={t("aiDocs.title")} subtitle={t("aiDocs.subtitle")} />
      <div className="grid gap-4 lg:grid-cols-[1fr_22rem]">
        <div>
          {docs.length === 0 ? <EmptyState icon={FileText} title={t("aiDocs.empty")} /> : (
            <ul className="space-y-3">
              {docs.map((d) => (
                <li key={d.id}><Card className="flex flex-wrap items-start gap-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary"><FileText className="size-5" /></span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap gap-1"><Badge tone={tone(d.status)}>{t(`aiDocs.status.${d.status}`)}</Badge>{d.grade && <Badge tone="primary">{t("notes.gradeN", { n: d.grade })}</Badge>}{d.subject_id && <Badge>{pick(subjectBy.get(d.subject_id)?.name, locale)}</Badge>}<Badge>{d.locale.toUpperCase()}</Badge>{missing.has(d.id) ? <Badge tone="warning">{t("aiDocs.keywordOnly")}</Badge> : <Badge tone="success">{t("aiDocs.smartSearch")}</Badge>}</div>
                    <Link href={`/portal/assistant/documents/${d.id}`} className="mt-1 block font-semibold hover:text-primary">{d.title}</Link>
                    <p className="text-xs text-muted">{d.uploader?.full_name} · {fmtDate(d.created_at, locale)} · {t("aiDocs.chars", { n: d.char_count.toLocaleString(locale) })}{d.source_name ? ` · ${d.source_name}` : ""}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {reviewer && d.status !== "approved" && <form action={setDocumentStatus.bind(null, d.id, "approved")}><Button size="sm">{t("aiDocs.approve")}</Button></form>}
                    {reviewer && d.status === "approved" && <form action={setDocumentStatus.bind(null, d.id, "archived")}><Button size="sm" variant="secondary">{t("aiDocs.archive")}</Button></form>}
                    {missing.has(d.id) && (reviewer || d.uploaded_by === s.profile.id) && <form action={reindexDocument.bind(null, d.id)}><Button size="sm" variant="secondary">{t("aiDocs.reindex")}</Button></form>}
                    {(reviewer || (d.uploaded_by === s.profile.id && d.status === "in_review")) && <form action={deleteDocument.bind(null, d.id)}><Button size="sm" variant="ghost">{t("aiDocs.delete")}</Button></form>}
                  </div>
                </Card></li>
              ))}
            </ul>
          )}
        </div>
        <Card className="h-fit"><CardHeader title={t("aiDocs.add")} /><UploadForm subjects={subjects.map((x) => ({ id: x.id, label: pick(x.name, locale) }))} /></Card>
      </div>
    </div>
  );
}
