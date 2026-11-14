import { getLocale, getTranslations } from "next-intl/server";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { Badge, Card, EmptyState, LinkButton, PageHeader, type Tone } from "@/components/ui";
import { Plus } from "lucide-react";
import { className, fmtDate, fmtTime } from "@/lib/format";
import { requireSession } from "@/lib/session";
import { schoolToday } from "@/lib/format";
import { cn } from "@/lib/cn";

export const metadata = { title: "Calendar" };
const kindTone: Record<string, Tone> = { exam: "danger", holiday: "success", meeting: "warning", competition: "primary", deadline: "warning", event: "primary" };
const KINDS = ["exam", "meeting", "event", "holiday", "competition", "deadline"];

export default async function CalendarPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const t = await getTranslations();
  const locale = await getLocale();
  const s = await requireSession();
  const today = schoolToday();
  const view = sp.view === "week" || sp.view === "day" ? sp.view : "month";
  const focus = /^\d{4}-\d{2}-\d{2}$/.test(sp.date ?? "") ? sp.date! : today;
  const month = /^\d{4}-\d{2}$/.test(sp.month ?? "") ? sp.month! : focus.slice(0, 7);
  const [y, m] = month.split("-").map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1));
  const nextMonth = new Date(Date.UTC(y, m, 1));
  const prev = new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 7);
  const next = nextMonth.toISOString().slice(0, 7);
  const kind = KINDS.includes(sp.kind ?? "") ? sp.kind : undefined;

  let q = s.supabase.from("calendar_events").select("id, title, description, kind, starts_at, ends_at, klass:classes(grade, letter)")
    .gte("starts_at", new Date(first.getTime() - 5 * 3600e3).toISOString()).lt("starts_at", new Date(nextMonth.getTime() - 5 * 3600e3).toISOString()).order("starts_at");
  if (kind) q = q.eq("kind", kind);
  const { data } = await q;
  const events = (data ?? []) as unknown as { id: string; title: string; description: string | null; kind: string; starts_at: string; ends_at: string; klass: { grade: number; letter: string } | null }[];
  const dayKey = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tashkent" }).format(new Date(iso));
  const byDay = new Map<string, typeof events>();
  for (const e of events) byDay.set(dayKey(e.starts_at), [...(byDay.get(dayKey(e.starts_at)) ?? []), e]);

  const lead = (first.getUTCDay() + 6) % 7;
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const cells = Array.from({ length: Math.ceil((lead + days) / 7) * 7 }, (_, i) => {
    const d = i - lead + 1;
    return d >= 1 && d <= days ? `${month}-${String(d).padStart(2, "0")}` : null;
  });
  const weekdayNames = Array.from({ length: 7 }, (_, i) => fmtDate(`2026-11-${16 + i}`, locale, { weekday: "short" }));
  const qs = (o: Record<string, string | undefined>) => "?" + new URLSearchParams(Object.entries({ month, kind, ...o }).filter(([, v]) => v) as [string, string][]).toString();

  const canCreate = ["teacher", "director", "admin"].includes(s.profile.role);
  const shift = (iso: string, days: number) => { const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10); };
  const dows = (iso: string) => (new Date(`${iso}T12:00:00Z`).getUTCDay() + 6) % 7;
  const rangeStart = view === "week" ? shift(focus, -dows(focus)) : focus;
  const rangeDays = view === "week" ? 7 : 1;
  let rangeEvents: typeof events = [];
  if (view !== "month") {
    const from = new Date(`${rangeStart}T00:00:00+05:00`).toISOString(), to = new Date(`${shift(rangeStart, rangeDays)}T00:00:00+05:00`).toISOString();
    let rq = s.supabase.from("calendar_events").select("id, title, description, kind, starts_at, ends_at, klass:classes(grade, letter)").gte("starts_at", from).lt("starts_at", to).order("starts_at");
    if (kind) rq = rq.eq("kind", kind);
    rangeEvents = ((await rq).data ?? []) as unknown as typeof events;
  }
  const hm = (iso: string) => new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Tashkent", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso));
  return (
    <div>
      <PageHeader title={t("nav.calendar")} subtitle={t("calendar.subtitle")} actions={<>
        <div className="flex gap-1 rounded-xl bg-surface-2 p-1">{(["month", "week", "day"] as const).map((v) => <Link key={v} href={`?view=${v}&date=${focus}`} className={cn("rounded-lg px-3 py-1.5 text-sm font-medium", view === v ? "bg-surface shadow-sm" : "text-muted")}>{t(`calendar.view.${v}`)}</Link>)}</div>
        {canCreate && <LinkButton href="/portal/calendar/new"><Plus className="size-4" />{t("calendar.newEvent")}</LinkButton>}</>} />
      {view !== "month" && (
        <div>
          <div className="mb-4 flex items-center gap-2">
            <Link href={`?view=${view}&date=${shift(rangeStart, -rangeDays)}`} className="grid size-10 place-items-center rounded-full border border-line bg-surface" aria-label={t("calendar.prev")}><ChevronLeft className="size-4" /></Link>
            <h2 className="min-w-40 text-center font-semibold capitalize">{view === "day" ? fmtDate(rangeStart, locale, { weekday: "long", day: "numeric", month: "long" }) : `${fmtDate(rangeStart, locale)} – ${fmtDate(shift(rangeStart, 6), locale)}`}</h2>
            <Link href={`?view=${view}&date=${shift(rangeStart, rangeDays)}`} className="grid size-10 place-items-center rounded-full border border-line bg-surface" aria-label={t("calendar.next")}><ChevronRight className="size-4" /></Link>
            <Link href={`?view=${view}&date=${today}`} className="rounded-full border border-line bg-surface px-3 py-2 text-sm">{t("timetable.today")}</Link>
          </div>
          <div className="space-y-3">{Array.from({ length: rangeDays }, (_, i) => shift(rangeStart, i)).map((d) => {
            const list = rangeEvents.filter((e) => dayKey(e.starts_at) === d);
            return (
              <Card key={d} className={cn(d === today && "ring-2 ring-primary")}>
                <p className="mb-2 font-semibold capitalize">{fmtDate(d, locale, { weekday: "long", day: "numeric", month: "short" })}</p>
                {list.length === 0 ? <p className="text-sm text-muted">{t("calendar.nothing")}</p> : <ul className="space-y-2">{list.map((e) => (
                  <li key={e.id}><Link href={`/portal/calendar/${e.id}`} className="flex items-center gap-3 rounded-lg p-2 hover:bg-surface-2">
                    <span className="w-24 text-sm tabular-nums text-muted">{hm(e.starts_at)}–{hm(e.ends_at)}</span>
                    <span className="flex-1 text-sm font-medium">{e.title}{e.klass ? ` · ${className(e.klass)}` : ""}</span>
                    <Badge tone={kindTone[e.kind]}>{t(`calendar.kind.${e.kind}`)}</Badge></Link></li>
                ))}</ul>}
              </Card>
            );
          })}</div>
        </div>
      )}
      {view === "month" && <>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Link href={qs({ month: prev })} className="grid size-10 place-items-center rounded-full border border-line bg-surface" aria-label={t("calendar.prev")}><ChevronLeft className="size-4" /></Link>
        <h2 className="min-w-40 text-center font-semibold capitalize">{fmtDate(`${month}-15`, locale, { month: "long", year: "numeric" })}</h2>
        <Link href={qs({ month: next })} className="grid size-10 place-items-center rounded-full border border-line bg-surface" aria-label={t("calendar.next")}><ChevronRight className="size-4" /></Link>
        <Link href={qs({ month: today.slice(0, 7) })} className="ml-1 rounded-full border border-line bg-surface px-3 py-2 text-sm">{t("timetable.today")}</Link>
        <div className="ml-auto flex flex-wrap gap-1.5">
          <Link href={qs({ kind: "" })} className={cn("rounded-full border px-3 py-1 text-xs font-medium", !kind ? "border-primary bg-primary-soft text-primary" : "border-line")}>{t("common.all")}</Link>
          {KINDS.map((k) => <Link key={k} href={qs({ kind: k })} className={cn("rounded-full border px-3 py-1 text-xs font-medium", kind === k ? "border-primary bg-primary-soft text-primary" : "border-line")}>{t(`calendar.kind.${k}`)}</Link>)}
        </div>
      </div>
      <Card className="hidden !p-0 md:block">
        <div className="grid grid-cols-7 border-b border-line text-center text-xs font-semibold uppercase text-muted">{weekdayNames.map((w) => <div key={w} className="py-2">{w}</div>)}</div>
        <div className="grid grid-cols-7">
          {cells.map((d, i) => (
            <div key={i} className={cn("min-h-28 border-b border-r border-line p-1.5", !d && "bg-surface-2/50", d === today && "bg-primary-soft/40")}>
              {d && <p className={cn("mb-1 text-xs font-semibold", d === today ? "text-primary" : "text-muted")}>{Number(d.slice(8))}</p>}
              {d && (byDay.get(d) ?? []).map((e) => (
                <Link href={`/portal/calendar/${e.id}`} key={e.id} title={e.title} className={cn("mb-1 block truncate rounded px-1.5 py-0.5 text-[0.7rem] font-medium hover:underline",
                  { danger: "bg-danger-soft text-danger-ink", success: "bg-success-soft text-success-ink", warning: "bg-warning-soft text-warning-ink", primary: "bg-primary-soft text-primary", neutral: "bg-surface-2" }[kindTone[e.kind] ?? "primary"])}>
                  {fmtTime(hm(e.starts_at))} {e.title}
                </Link>
              ))}
            </div>
          ))}
        </div>
      </Card>
      <div className="mt-4 md:hidden">
        {events.length === 0 ? <EmptyState icon={CalendarDays} title={t("calendar.empty")} /> : (
          <ul className="space-y-2">
            {events.map((e) => (
              <li key={e.id}><Link href={`/portal/calendar/${e.id}`}><Card className="flex items-center gap-3 !p-3">
                <span className="grid w-12 shrink-0 place-items-center rounded-lg bg-primary-soft py-1 text-primary">
                  <span className="text-lg font-bold leading-none">{fmtDate(e.starts_at, locale, { day: "numeric" })}</span>
                  <span className="text-[0.65rem] uppercase">{fmtDate(e.starts_at, locale, { weekday: "short" })}</span>
                </span>
                <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{e.title}</span>
                  <span className="text-xs text-muted">{fmtDate(e.starts_at, locale, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" })}{e.klass ? ` · ${className(e.klass)}` : ""}</span></span>
                <Badge tone={kindTone[e.kind]}>{t(`calendar.kind.${e.kind}`)}</Badge>
              </Card></Link></li>
            ))}
          </ul>
        )}
      </div>
      </>}
    </div>
  );
}
