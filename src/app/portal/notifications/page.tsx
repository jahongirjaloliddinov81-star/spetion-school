import Link from "next/link";
import { DeleteButton } from "@/components/ui/DeleteButton";
import { getLocale, getTranslations } from "next-intl/server";
import { BellOff, Bell, CalendarClock, CalendarDays, FileQuestion, MessagesSquare, ClipboardList, GraduationCap, LifeBuoy, Megaphone, UserCheck } from "lucide-react";
import { Button, Card, EmptyState, PageHeader } from "@/components/ui";
import { fmtDateTime } from "@/lib/format";
import { requireSession } from "@/lib/session";
import { markNotificationsRead } from "@/app/actions";
import { cn } from "@/lib/cn";

export const metadata = { title: "Notifications" };
const icons = { mark: GraduationCap, homework: ClipboardList, submission: ClipboardList, attendance: UserCheck, announcement: Megaphone, support: LifeBuoy, consultation: CalendarClock, exam: FileQuestion, message: MessagesSquare, meeting: CalendarDays } as Record<string, typeof Bell>;

export default async function NotificationsPage() {
  const t = await getTranslations();
  const locale = await getLocale();
  const s = await requireSession();
  const { data } = await s.supabase.from("notifications").select("id, kind, title, body, link, read_at, created_at").order("created_at", { ascending: false }).limit(100);
  const rows = (data ?? []) as { id: string; kind: string; title: string; body: string | null; link: string | null; read_at: string | null; created_at: string }[];
  const unread = rows.filter((r) => !r.read_at).length;
  const bodyText = (kind: string, body: string | null) => {
    if (!body) return null;
    if (kind === "attendance") return t(`attendanceStatus.${body}`);
    if (kind === "support" && /^[a-z_]+$/.test(body)) return t.has(`ticketStatus.${body}`) ? t(`ticketStatus.${body}`) : body;
    if (kind === "homework" && (body === "graded" || body === "needs_correction")) return t(`submissionStatus.${body}`);
    if (kind === "consultation" && body === "cancelled") return t("consultations.cancelledNotice");
    if (kind === "exam" && body === "results") return t("exams.resultsReady");
    return body;
  };
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={t("nav.notifications")} subtitle={t("notifications.unread", { n: unread })}
        actions={unread > 0 ? <form action={async () => { "use server"; await markNotificationsRead(); }}><Button variant="secondary">{t("notifications.markAll")}</Button></form> : undefined} />
      {rows.length === 0 ? <EmptyState icon={BellOff} title={t("notifications.empty")} /> : (
        <Card className="!p-0">
          <ul className="divide-y divide-line">
            {rows.map((n) => {
              const Icon = icons[n.kind] ?? Bell;
              return (
                <li key={n.id} className={cn("flex items-center gap-1 pr-3", !n.read_at && "bg-primary-soft/40")}>
                  <Link href={`/portal/notifications/open/${n.id}`} prefetch={false} className="flex min-w-0 flex-1 items-start gap-3 px-4 py-3 hover:bg-surface-2">
                    <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary"><Icon className="size-4" /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium">{n.title}</span>
                      {n.body && <span className="block text-sm text-muted">{bodyText(n.kind, n.body)}</span>}
                      <span className="text-xs text-muted">{t(`notifications.kind.${n.kind}`)} · {fmtDateTime(n.created_at, locale)}</span>
                    </span>
                    {!n.read_at && <span className="mt-2 size-2 rounded-full bg-primary" aria-label={t("notifications.new")} />}
                  </Link>
                  <DeleteButton kind="notification" id={n.id} name={n.title} />
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </div>
  );
}
