import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { BookOpen, CalendarClock, LifeBuoy, Lock, Plus, ShieldAlert } from "lucide-react";
import { Badge, Card, EmptyState, LinkButton, PageHeader } from "@/components/ui";
import { statusTone } from "@/lib/tones";
import { fmtDate, pick } from "@/lib/format";
import { requireSession } from "@/lib/session";
import type { L10n, TicketStatus } from "@/lib/types";

export const metadata = { title: "Help Centre" };

export default async function HelpCentre() {
  const t = await getTranslations();
  const locale = await getLocale();
  const s = await requireSession();
  const { data } = await s.supabase.from("support_tickets")
    .select("id, ticket_no, title, status, created_at, updated_at, requester_id, is_confidential, is_anonymous, category:support_categories(code, name, is_safeguarding)")
    .order("updated_at", { ascending: false }).limit(100);
  const rows = (data ?? []) as unknown as { id: string; ticket_no: string; title: string; status: TicketStatus; updated_at: string; requester_id: string; is_confidential: boolean; is_anonymous: boolean; category: { code: string; name: L10n; is_safeguarding: boolean } }[];
  const mine = rows.filter((r) => r.requester_id === s.profile.id);
  const inbox = rows.filter((r) => r.requester_id !== s.profile.id);
  const isStudent = s.profile.role === "student";

  const list = (items: typeof rows, empty: string) => items.length === 0 ? <EmptyState icon={LifeBuoy} title={empty} /> : (
    <ul className="divide-y divide-line rounded-[var(--radius)] border border-line bg-surface">
      {items.map((r) => (
        <li key={r.id}><Link href={`/portal/help/${r.id}`} className="flex flex-wrap items-center gap-3 px-4 py-3 hover:bg-surface-2">
          <span className="font-mono text-xs text-muted">{r.ticket_no}</span>
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-1.5 font-medium">{r.is_confidential && <Lock className="size-3.5 text-danger-ink" aria-label={t("help.confidential")} />}{r.title}</span>
            <span className="text-xs text-muted">{pick(r.category.name, locale)} · {fmtDate(r.updated_at, locale)}</span>
          </span>
          <Badge tone={statusTone[r.status]}>{t(`ticketStatus.${r.status}`)}</Badge>
        </Link></li>
      ))}
    </ul>
  );

  return (
    <div>
      <PageHeader title={t("nav.help")} subtitle={t("help.subtitle")} actions={<LinkButton href="/portal/help/new"><Plus className="size-4" />{t("help.new")}</LinkButton>} />
      {isStudent && (
        <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { href: "/portal/help/new?category=explanation", icon: BookOpen, title: t("help.quick.explain"), text: t("help.quick.explainText") },
            { href: "/portal/consultations", icon: CalendarClock, title: t("help.quick.consult"), text: t("help.quick.consultText") },
            { href: "/portal/help/new?category=marks", icon: LifeBuoy, title: t("help.quick.marks"), text: t("help.quick.marksText") },
            { href: "/portal/help/new?category=safeguarding", icon: ShieldAlert, title: t("help.quick.safe"), text: t("help.quick.safeText") },
          ].map((q) => (
            <Link key={q.href} href={q.href}><Card className="h-full transition-colors hover:border-primary">
              <q.icon className="size-5 text-primary" /><p className="mt-2 font-semibold">{q.title}</p><p className="mt-1 text-xs text-muted">{q.text}</p>
            </Card></Link>
          ))}
        </div>
      )}
      <div className="space-y-6">
        {inbox.length > 0 && <section><h2 className="mb-2 font-semibold">{t("help.inbox")}</h2>{list(inbox, t("help.empty"))}</section>}
        <section><h2 className="mb-2 font-semibold">{t("help.mine")}</h2>{list(mine, t("help.emptyMine"))}</section>
      </div>
    </div>
  );
}
