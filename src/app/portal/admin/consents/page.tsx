import { getTranslations } from "next-intl/server";
import { Check, FileSignature, Minus, X } from "lucide-react";
import { Card, EmptyState, PageHeader, StatCard } from "@/components/ui";
import { requireSession } from "@/lib/session";
import { PURPOSES } from "@/lib/consent";

export const metadata = { title: "Consent records" };

/** Overview for leadership: the latest answer per student and purpose for the current privacy notice. */
export default async function ConsentOverview() {
  const t = await getTranslations();
  const s = await requireSession(["admin", "director"]);
  const [{ data: settings }, { data: students }, { data: rows }] = await Promise.all([
    s.supabase.from("school_settings").select("privacy_version").eq("id", 1).single(),
    s.supabase.from("profiles").select("id, full_name").eq("role", "student").eq("is_active", true).order("full_name").limit(2000),
    s.supabase.from("consents").select("student_id, purpose, granted, policy_version, recorded_at").order("recorded_at"),
  ]);
  const version = settings?.privacy_version ?? "2026-11";
  // latest answer (by any linked parent) wins
  const latest = new Map<string, boolean>();
  for (const r of (rows ?? []) as { student_id: string; purpose: string; granted: boolean; policy_version: string }[]) {
    if (r.policy_version === version) latest.set(`${r.student_id}:${r.purpose}`, r.granted);
  }
  const list = (students ?? []) as { id: string; full_name: string }[];
  const count = (p: string, v: boolean | undefined) => list.filter((x) => latest.get(`${x.id}:${p}`) === v).length;
  const Cell = ({ v }: { v: boolean | undefined }) => v === true ? <Check className="mx-auto size-4 text-success-ink" aria-label={t("consent.given")} />
    : v === false ? <X className="mx-auto size-4 text-danger-ink" aria-label={t("consent.refused")} /> : <Minus className="mx-auto size-4 text-muted" aria-label={t("consent.noAnswer")} />;
  return (
    <div>
      <PageHeader title={t("nav.consents")} subtitle={t("consent.overviewSubtitle", { v: version })} />
      <div className="mb-4 grid gap-4 sm:grid-cols-3">
        {PURPOSES.map((p) => <StatCard key={p} icon={FileSignature} label={t(`consent.purpose.${p}.title`)} value={`${count(p, true)} / ${list.length}`} hint={t("consent.counts", { no: count(p, false), none: count(p, undefined) })} />)}
      </div>
      {list.length === 0 ? <EmptyState icon={FileSignature} title={t("consent.noStudents")} /> : (
        <Card className="overflow-x-auto !p-0">
          <table className="w-full text-sm">
            <thead><tr className="border-b border-line text-left text-xs text-muted"><th className="p-3">{t("consent.student")}</th>{PURPOSES.map((p) => <th key={p} className="p-3 text-center">{t(`consent.purpose.${p}.title`)}</th>)}</tr></thead>
            <tbody>{list.map((x) => (
              <tr key={x.id} className="border-b border-line last:border-0"><td className="p-3">{x.full_name}</td>{PURPOSES.map((p) => <td key={p} className="p-3"><Cell v={latest.get(`${x.id}:${p}`)} /></td>)}</tr>
            ))}</tbody>
          </table>
        </Card>
      )}
      <p className="mt-3 text-xs text-muted">{t("consent.overviewNote")}</p>
    </div>
  );
}
