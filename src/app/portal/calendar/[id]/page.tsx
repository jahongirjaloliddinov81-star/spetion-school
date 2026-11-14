import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { CalendarDays, Trash2 } from "lucide-react";
import { Badge, Button, Card, CardHeader, Input } from "@/components/ui";
import { className, fmtDateTime } from "@/lib/format";
import { requireSession } from "@/lib/session";
import { deleteEvent, respond } from "../actions";

export default async function EventPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const t = await getTranslations();
  const locale = await getLocale();
  const s = await requireSession();
  const { data } = await s.supabase.from("calendar_events").select("id, title, description, kind, starts_at, ends_at, created_by, klass:classes(grade, letter), creator:profiles!calendar_events_created_by_fkey(full_name)").eq("id", id).maybeSingle();
  if (!data) notFound();
  const e = data as unknown as { id: string; title: string; description: string | null; kind: string; starts_at: string; ends_at: string; created_by: string; klass: { grade: number; letter: string } | null; creator: { full_name: string } };
  const manager = e.created_by === s.profile.id || ["director", "admin"].includes(s.profile.role);
  const { data: parts } = await s.supabase.from("event_participants").select("user_id, response, note, person:profiles(full_name)").eq("event_id", id);
  const list = (parts ?? []) as unknown as { user_id: string; response: string; note: string | null; person: { full_name: string } }[];
  const mine = list.find((p) => p.user_id === s.profile.id);
  const count = (r: string) => list.filter((p) => p.response === r).length;
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Card className="!p-6">
        <div className="flex flex-wrap items-center gap-2"><Badge tone="primary">{t(`calendar.kind.${e.kind}`)}</Badge>{e.klass && <Badge>{className(e.klass)}</Badge>}
          {manager && <form action={deleteEvent.bind(null, id)} className="ml-auto"><button className="inline-flex items-center gap-1 text-xs text-danger-ink hover:underline"><Trash2 className="size-3.5" />{t("calendar.delete")}</button></form>}</div>
        <h1 className="mt-3 text-2xl font-bold">{e.title}</h1>
        <p className="mt-2 flex items-center gap-2 text-sm text-muted"><CalendarDays className="size-4" />{fmtDateTime(e.starts_at, locale)} – {fmtDateTime(e.ends_at, locale)} · {e.creator.full_name}</p>
        {e.description && <p className="mt-4 whitespace-pre-wrap">{e.description}</p>}
      </Card>
      {mine && (
        <Card><CardHeader title={t("calendar.yourReply")} />
          <p className="mb-3 text-sm">{t("calendar.current")}: <b>{t(`calendar.response.${mine.response}`)}</b></p>
          <form action={respond.bind(null, id)} className="space-y-2">
            <Input name="note" defaultValue={mine.note ?? ""} placeholder={t("calendar.notePlaceholder")} maxLength={500} aria-label={t("calendar.note")} />
            <div className="flex flex-wrap gap-2">
              <Button name="response" value="yes">{t("calendar.response.yes")}</Button>
              <Button name="response" value="no" variant="secondary">{t("calendar.response.no")}</Button>
              <Button name="response" value="alternative" variant="secondary">{t("calendar.response.alternative")}</Button>
            </div>
          </form>
        </Card>
      )}
      {manager && list.length > 0 && (
        <Card><CardHeader title={t("calendar.invited", { n: list.length })} />
          <p className="mb-3 text-sm text-muted">{["yes", "no", "alternative", "pending"].map((r) => `${t(`calendar.response.${r}`)}: ${count(r)}`).join(" · ")}</p>
          <ul className="divide-y divide-line text-sm">{list.sort((a, b) => a.person.full_name.localeCompare(b.person.full_name)).map((p) => (
            <li key={p.user_id} className="row-y flex flex-wrap items-center gap-2"><span className="flex-1">{p.person.full_name}</span>{p.note && <span className="text-xs text-muted">“{p.note}”</span>}
              <Badge tone={p.response === "yes" ? "success" : p.response === "no" ? "danger" : p.response === "alternative" ? "warning" : "neutral"}>{t(`calendar.response.${p.response}`)}</Badge></li>
          ))}</ul>
        </Card>
      )}
    </div>
  );
}
