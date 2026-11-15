import Link from "next/link";
import { DeleteButton } from "@/components/ui/DeleteButton";
import { getLocale, getTranslations } from "next-intl/server";
import { Megaphone, Plus } from "lucide-react";
import { Badge, Card, EmptyState, LinkButton, PageHeader } from "@/components/ui";
import { fmtDate } from "@/lib/format";
import { requireSession } from "@/lib/session";

export const metadata = { title: "Announcements" };

export default async function AnnouncementsPage() {
  const t = await getTranslations();
  const locale = await getLocale();
  const s = await requireSession();
  const { data } = await s.supabase.from("announcements").select("id, title, body, audience, is_emergency, published_at, author_id, author:profiles(full_name)").order("published_at", { ascending: false }).limit(50);
  const rows = (data ?? []) as unknown as { id: string; title: string; body: string; audience: string; is_emergency: boolean; published_at: string; author_id: string; author: { full_name: string } | null }[];
  const leader = ["director", "admin"].includes(s.profile.role);
  const canCreate = ["director", "admin", "teacher"].includes(s.profile.role);
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={t("nav.announcements")} actions={canCreate ? <LinkButton href="/portal/announcements/new"><Plus className="size-4" />{t("announcements.new")}</LinkButton> : undefined} />
      {rows.length === 0 ? <EmptyState icon={Megaphone} title={t("announcements.empty")} /> : (
        <ul className="space-y-3">
          {rows.map((a) => (
            <li key={a.id} className="relative"><Link href={`/portal/announcements/${a.id}`}><Card className={a.is_emergency ? "border-danger" : "hover:shadow-card"}>
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                {a.is_emergency && <Badge tone="danger">{t("announcements.emergency")}</Badge>}
                <Badge>{t(`audience.${a.audience}`)}</Badge>{a.author?.full_name} · {fmtDate(a.published_at, locale, { day: "numeric", month: "long" })}
              </div>
              <p className="mt-2 font-semibold">{a.title}</p>
              <p className="mt-1 line-clamp-2 text-sm text-muted">{a.body}</p>
            </Card></Link>
              {(leader || a.author_id === s.profile.id) && <DeleteButton kind="announcement" id={a.id} name={a.title} className="absolute right-2 top-2" />}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
