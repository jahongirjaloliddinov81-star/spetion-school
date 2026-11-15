import { getLocale, getTranslations } from "next-intl/server";
import { Check, ShieldCheck, X } from "lucide-react";
import { Badge, Button, Card, CardHeader, EmptyState, PageHeader } from "@/components/ui";
import { fmtDateTime } from "@/lib/format";
import { requireSession } from "@/lib/session";
import { cn } from "@/lib/cn";
import { PURPOSES } from "@/lib/consent";
import { recordConsent } from "./actions";

export const metadata = { title: "Privacy & consent" };

export default async function ConsentPage() {
  const t = await getTranslations();
  const locale = await getLocale();
  const s = await requireSession(["parent"]);
  const [{ data: links }, { data: settings }, { data: rows }] = await Promise.all([
    s.supabase.from("parent_student_links").select("student:profiles!parent_student_links_student_id_fkey(id, full_name)").eq("parent_id", s.profile.id),
    s.supabase.from("school_settings").select("privacy_version").eq("id", 1).single(),
    s.supabase.from("consents").select("student_id, purpose, granted, policy_version, recorded_at").eq("parent_id", s.profile.id),
  ]);
  const version = settings?.privacy_version ?? "2026-11";
  const children = ((links ?? []) as unknown as { student: { id: string; full_name: string } | null }[]).flatMap((l) => (l.student ? [l.student] : []));
  const current = new Map(((rows ?? []) as { student_id: string; purpose: string; granted: boolean; policy_version: string; recorded_at: string }[])
    .filter((r) => r.policy_version === version).map((r) => [`${r.student_id}:${r.purpose}`, r]));
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title={t("nav.consent")} subtitle={t("consent.subtitle")} />
      <Card className="mb-4">
        <CardHeader title={t("consent.noticeTitle")} icon={ShieldCheck} action={<Badge>{t("consent.version", { v: version })}</Badge>} />
        <ul className="list-disc space-y-1.5 pl-5 text-sm text-muted">
          {(["what", "why", "who", "where", "keep", "rights"] as const).map((k) => <li key={k}>{t(`consent.notice.${k}`)}</li>)}
        </ul>
      </Card>
      {children.length === 0 ? <EmptyState icon={ShieldCheck} title={t("consent.noChildren")} /> : children.map((c) => (
        <Card key={c.id} className="mb-4">
          <CardHeader title={c.full_name} />
          <ul className="divide-y divide-line">
            {PURPOSES.map((p) => {
              const r = current.get(`${c.id}:${p}`);
              return (
                <li key={p} className="row-y flex flex-wrap items-center gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold">{t(`consent.purpose.${p}.title`)}</p>
                    <p className="text-xs text-muted">{t(`consent.purpose.${p}.text`)}</p>
                    <p className="mt-1 text-xs">{r ? <span className={cn("font-medium", r.granted ? "text-success-ink" : "text-danger-ink")}>{r.granted ? t("consent.given") : t("consent.refused")} · {fmtDateTime(r.recorded_at, locale)}</span> : <span className="text-warning-ink">{t("consent.noAnswer")}</span>}</p>
                  </div>
                  <div className="flex gap-2">
                    <form action={recordConsent.bind(null, c.id, p, true)}><Button size="sm" variant={r?.granted ? "primary" : "secondary"} aria-pressed={r?.granted === true}><Check className="size-4" />{t("consent.yes")}</Button></form>
                    <form action={recordConsent.bind(null, c.id, p, false)}><Button size="sm" variant={r && !r.granted ? "danger" : "secondary"} aria-pressed={r?.granted === false}><X className="size-4" />{t("consent.no")}</Button></form>
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
      ))}
      <p className="text-xs text-muted">{t("consent.change")}</p>
    </div>
  );
}
