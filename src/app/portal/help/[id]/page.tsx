import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { EyeOff, Lock } from "lucide-react";
import { Alert, Avatar, Badge, Card, CardHeader, PageHeader } from "@/components/ui";
import { fmtDateTime, pick } from "@/lib/format";
import { requireSession } from "@/lib/session";
import { cn } from "@/lib/cn";
import type { L10n, TicketStatus } from "@/lib/types";
import { statusTone } from "@/lib/tones";
import { ReplyForm, StatusForm } from "./TicketControls";

export const metadata = { title: "Help request" };

export default async function TicketPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { id } = await params;
  const sp = await searchParams;
  const t = await getTranslations();
  const locale = await getLocale();
  const s = await requireSession();
  const { data } = await s.supabase.from("support_tickets")
    .select("id, ticket_no, title, body, status, created_at, requester_id, assigned_to, is_confidential, is_anonymous, category:support_categories(name), requester:profiles!support_tickets_requester_id_fkey(full_name)")
    .eq("id", id).maybeSingle();
  if (!data) notFound();
  const tk = data as unknown as { id: string; ticket_no: string; title: string; body: string; status: TicketStatus; created_at: string; requester_id: string; assigned_to: string | null; is_confidential: boolean; is_anonymous: boolean; category: { name: L10n }; requester: { full_name: string } | null };
  const { data: msgs } = await s.supabase.from("support_messages").select("id, body, is_internal, created_at, author_id, author:profiles(full_name, role)").eq("ticket_id", id).order("created_at");
  const isRequester = tk.requester_id === s.profile.id;
  const isStaff = !isRequester;
  const requesterName = tk.is_anonymous && !isRequester ? t("help.anonymousRequester") : tk.requester?.full_name ?? "";

  return (
    <div className="mx-auto max-w-4xl">
      {sp.created && <div className="mb-4"><Alert tone="success">{t("help.created", { no: tk.ticket_no })}</Alert></div>}
      <PageHeader title={tk.title} subtitle={`${tk.ticket_no} · ${pick(tk.category.name, locale)}`} actions={<Badge tone={statusTone[tk.status]}>{t(`ticketStatus.${tk.status}`)}</Badge>} />
      <div className="grid gap-4 lg:grid-cols-[1fr_16rem]">
        <div className="space-y-3">
          <Card>
            <div className="mb-2 flex items-center gap-2 text-sm"><Avatar name={requesterName} className="size-7" /><span className="font-medium">{requesterName}</span><span className="text-xs text-muted">{fmtDateTime(tk.created_at, locale)}</span></div>
            <p className="whitespace-pre-wrap text-sm">{tk.body}</p>
          </Card>
          {((msgs ?? []) as unknown as { id: string; body: string; is_internal: boolean; created_at: string; author_id: string; author: { full_name: string } }[]).map((m) => {
            const name = m.author_id === tk.requester_id ? requesterName : m.author.full_name;
            return (
              <Card key={m.id} className={cn(m.is_internal && "border-dashed bg-warning-soft/30", m.author_id === s.profile.id && "ml-6")}>
                <div className="mb-2 flex items-center gap-2 text-sm"><Avatar name={name} className="size-7" /><span className="font-medium">{name}</span>
                  {m.is_internal && <Badge tone="warning"><EyeOff className="size-3" />{t("help.internal")}</Badge>}<span className="text-xs text-muted">{fmtDateTime(m.created_at, locale)}</span></div>
                <p className="whitespace-pre-wrap text-sm">{m.body}</p>
              </Card>
            );
          })}
          {tk.status !== "closed" && <Card><ReplyForm ticketId={tk.id} staff={isStaff} /></Card>}
        </div>
        <Card className="h-fit space-y-3">
          <CardHeader title={t("help.details")} />
          {tk.is_confidential && <p className="flex items-center gap-2 text-sm text-danger-ink"><Lock className="size-4" />{t("help.confidential")}</p>}
          <StatusForm ticketId={tk.id} status={tk.status} assignedToMe={tk.assigned_to === s.profile.id} requesterOnly={isRequester} />
        </Card>
      </div>
    </div>
  );
}
