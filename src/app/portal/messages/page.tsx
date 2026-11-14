import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { MessagesSquare, Plus, Search } from "lucide-react";
import { Avatar, Card, EmptyState, LinkButton, PageHeader } from "@/components/ui";
import { fmtDateTime } from "@/lib/format";
import { requireSession } from "@/lib/session";
import { cn } from "@/lib/cn";

export const metadata = { title: "Messages" };

export default async function MessagesPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const t = await getTranslations();
  const locale = await getLocale();
  const s = await requireSession();
  const { data } = await s.supabase.from("conversations")
    .select("id, subject, last_message_at, conversation_members(user_id, last_read_at, profile:profiles(full_name, role))")
    .order("last_message_at", { ascending: false }).limit(100);
  type Conv = { id: string; subject: string; last_message_at: string; conversation_members: { user_id: string; last_read_at: string | null; profile: { full_name: string; role: string } }[] };
  let rows = (data ?? []) as unknown as Conv[];
  let matchIds: Set<string> | null = null;
  if (sp.q) {
    const { data: hits } = await s.supabase.from("messages").select("conversation_id").ilike("body", `%${sp.q.replace(/[%_]/g, "")}%`).limit(200);
    matchIds = new Set(((hits ?? []) as { conversation_id: string }[]).map((h) => h.conversation_id));
    const q = sp.q.toLowerCase();
    rows = rows.filter((c) => matchIds!.has(c.id) || c.subject.toLowerCase().includes(q) || c.conversation_members.some((m) => m.profile.full_name.toLowerCase().includes(q)));
  }
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={t("nav.messages")} subtitle={t("messages.subtitle")} actions={<LinkButton href="/portal/messages/new"><Plus className="size-4" />{t("messages.new")}</LinkButton>} />
      <form className="relative mb-4"><Search className="absolute left-3 top-3 size-4 text-muted" />
        <input name="q" defaultValue={sp.q} placeholder={t("messages.search")} aria-label={t("messages.search")} className="h-10 w-full rounded-[10px] border border-line bg-surface pl-9 pr-3 text-sm" /></form>
      {rows.length === 0 ? <EmptyState icon={MessagesSquare} title={t("messages.empty")} /> : (
        <Card className="!p-0"><ul className="divide-y divide-line">
          {rows.map((c) => {
            const others = c.conversation_members.filter((m) => m.user_id !== s.profile.id);
            const me = c.conversation_members.find((m) => m.user_id === s.profile.id);
            const unread = !me || !me.last_read_at || me.last_read_at < c.last_message_at;
            const name = others.map((o) => o.profile.full_name).join(", ");
            return (
              <li key={c.id}><Link href={`/portal/messages/${c.id}`} className={cn("flex items-center gap-3 px-4 py-3 hover:bg-surface-2", unread && me && "bg-primary-soft/40")}>
                <Avatar name={name || "?"} />
                <span className="min-w-0 flex-1"><span className={cn("block truncate text-sm", unread && me ? "font-semibold" : "font-medium")}>{name}</span>
                  <span className="block truncate text-xs text-muted">{c.subject}</span></span>
                <span className="text-xs text-muted">{fmtDateTime(c.last_message_at, locale)}</span>
                {unread && me && <span className="size-2 rounded-full bg-primary" aria-label={t("notifications.new")} />}
              </Link></li>
            );
          })}
        </ul></Card>
      )}
      <p className="mt-4 text-xs text-muted">{t("messages.safeguarding")}</p>
    </div>
  );
}
