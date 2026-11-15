import { getLocale, getTranslations } from "next-intl/server";
import { revalidatePath } from "next/cache";
import { Bug } from "lucide-react";
import { Badge, Button, Card, EmptyState, PageHeader } from "@/components/ui";
import { fmtDateTime } from "@/lib/format";
import { requireSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Error log" };

async function clearOld() {
  "use server";
  const supabase = await createClient();
  await supabase.from("error_events").delete().lt("occurred_at", new Date(Date.now() - 30 * 864e5).toISOString());
  revalidatePath("/portal/admin/errors");
}
async function clearAll() {
  "use server";
  const supabase = await createClient();
  await supabase.from("error_events").delete().gt("id", 0);
  revalidatePath("/portal/admin/errors");
}

export default async function ErrorLog() {
  const t = await getTranslations();
  const locale = await getLocale();
  const s = await requireSession(["admin"]);
  const { data, count } = await s.supabase.from("error_events").select("id, occurred_at, source, message, digest, path", { count: "exact" }).order("occurred_at", { ascending: false }).limit(200);
  const rows = (data ?? []) as { id: number; occurred_at: string; source: string; message: string; digest: string | null; path: string | null }[];
  const day = rows.filter((r) => r.occurred_at > new Date(Date.now() - 864e5).toISOString()).length;
  return (
    <div>
      <PageHeader title={t("nav.errorLog")} subtitle={t("errorLog.subtitle", { total: count ?? 0, day })} actions={rows.length > 0 && (
        <div className="flex gap-2">
          <form action={clearOld}><Button size="sm" variant="secondary">{t("errorLog.clearOld")}</Button></form>
          <form action={clearAll}><Button size="sm" variant="ghost">{t("errorLog.clearAll")}</Button></form>
        </div>)} />
      {rows.length === 0 ? <EmptyState icon={Bug} title={t("errorLog.empty")} text={t("errorLog.emptyText")} /> : (
        <Card className="overflow-x-auto !p-0">
          <table className="w-full text-sm">
            <thead><tr className="border-b border-line text-left text-xs text-muted"><th className="p-3">{t("errorLog.when")}</th><th className="p-3">{t("errorLog.where")}</th><th className="p-3">{t("errorLog.message")}</th></tr></thead>
            <tbody>{rows.map((r) => (
              <tr key={r.id} className="border-b border-line align-top last:border-0">
                <td className="whitespace-nowrap p-3 text-xs">{fmtDateTime(r.occurred_at, locale)}<br /><Badge tone={r.source === "server" ? "danger" : "warning"}>{t(`errorLog.source.${r.source}`)}</Badge></td>
                <td className="p-3 font-mono text-xs">{r.path ?? "—"}</td>
                <td className="p-3"><p className="break-all">{r.message}</p>{r.digest && <p className="mt-1 font-mono text-xs text-muted">{r.digest}</p>}</td>
              </tr>
            ))}</tbody>
          </table>
        </Card>
      )}
      <p className="mt-3 text-xs text-muted">{t("errorLog.privacy")}</p>
    </div>
  );
}
