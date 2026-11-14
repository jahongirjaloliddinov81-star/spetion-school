import { getTranslations } from "next-intl/server";
import { FileText } from "lucide-react";
import { Card, EmptyState, PageHeader } from "@/components/ui";
import { ChildSwitcher } from "@/components/portal/ChildSwitcher";
import { requireSession, resolveStudent } from "@/lib/session";
import { CardHeader } from "@/components/ui";
import { Uploader } from "./Uploader";

export const metadata = { title: "Documents" };

export default async function DocumentsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const t = await getTranslations();
  const me = await requireSession();
  if (["director", "admin"].includes(me.profile.role)) {
    const { data: st } = await me.supabase.from("profiles").select("id, full_name, student_code").eq("role", "student").order("full_name");
    return (
      <div className="mx-auto max-w-xl">
        <PageHeader title={t("nav.documents")} subtitle={t("documents.leaderSubtitle")} />
        <Card><CardHeader title={t("documents.uploadTitle")} /><Uploader students={((st ?? []) as { id: string; full_name: string; student_code: string | null }[]).map((x) => ({ id: x.id, label: `${x.full_name}${x.student_code ? ` (${x.student_code})` : ""}` }))} /></Card>
      </div>
    );
  }
  const ctx = await resolveStudent(sp.child);
  const out: { bucket: string; name: string; url: string }[] = [];
  for (const bucket of ["certificates", "school-documents"]) {
    for (const folder of [ctx.studentId, "school"]) {
      const { data } = await ctx.supabase.storage.from(bucket).list(folder, { limit: 100, sortBy: { column: "created_at", order: "desc" } });
      for (const f of data ?? []) {
        if (!f.id) continue;
        const { data: u } = await ctx.supabase.storage.from(bucket).createSignedUrl(`${folder}/${f.name}`, 600);
        if (u) out.push({ bucket, name: f.name.replace(/^\d+-/, ""), url: u.signedUrl });
      }
    }
  }
  return (
    <div className="mx-auto max-w-3xl">
      <ChildSwitcher items={ctx.children} current={ctx.studentId} />
      <PageHeader title={t("nav.documents")} subtitle={t("documents.subtitle")} />
      {out.length === 0 ? <EmptyState icon={FileText} title={t("documents.empty")} text={t("documents.emptyText")} /> : (
        <Card className="!p-0"><ul className="divide-y divide-line">{out.map((d) => (
          <li key={d.url}><a href={d.url} target="_blank" rel="noreferrer" className="flex items-center gap-3 px-4 py-3 hover:bg-surface-2">
            <FileText className="size-5 text-primary" /><span className="flex-1 text-sm font-medium">{d.name}</span><span className="text-xs text-muted">{t(`documents.bucket.${d.bucket}`)}</span></a></li>
        ))}</ul></Card>
      )}
    </div>
  );
}
