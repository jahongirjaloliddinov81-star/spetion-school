import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { Activity, BarChart3, ClipboardList, Database, GraduationCap, KeyRound, LifeBuoy, Megaphone, School, ShieldCheck, UserCheck, Users } from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Badge, Card, CardHeader, EmptyState, LinkButton, Progress, StatCard } from "@/components/ui";
import { SubjectBars } from "@/components/portal/Charts";
import { className, fmtDateTime } from "@/lib/format";
import type { Preferences, Profile } from "@/lib/types";
import { WidgetLayout } from "@/components/portal/WidgetLayout";
import { DEFAULT_WIDGETS } from "@/lib/widgets";

type Overview = { students: number; teachers: number; parents: number; classes: number; attendance_rate: number | null; average_mark: number | null; homework_completion: number | null; open_tickets: number };

export async function LeadershipDashboard({ supabase, profile, prefs }: { supabase: SupabaseClient; profile: Profile; prefs: Preferences | null }) {
  const t = await getTranslations();
  const locale = await getLocale();
  const isAdmin = profile.role === "admin";
  const [overview, classes, tickets, audit] = await Promise.all([
    supabase.rpc("school_overview"),
    supabase.from("classes").select("id, grade, letter, academic_years!inner(is_current)").eq("academic_years.is_current", true).order("grade").order("letter"),
    supabase.from("support_tickets").select("id, ticket_no, title, status, created_at").not("status", "in", "(resolved,closed)").order("created_at", { ascending: false }).limit(5),
    isAdmin ? supabase.from("audit_logs").select("id, action, table_name, created_at").order("created_at", { ascending: false }).limit(6) : Promise.resolve({ data: [] }),
  ]);
  const o = (overview.data?.[0] ?? null) as Overview | null;
  const classRows = (classes.data ?? []) as { id: string; grade: number; letter: string }[];
  const perf = await Promise.all(classRows.map(async (c) => {
    const { data } = await supabase.rpc("class_ranking", { p_class: c.id });
    const vals = ((data ?? []) as { overall: number | null }[]).map((r) => r.overall).filter((v): v is number => v !== null);
    return { name: className(c), value: vals.length ? vals.reduce((s, v) => s + Number(v), 0) / vals.length : 0, color: "var(--c-primary)" };
  }));
  const pct = (v: number | null | undefined) => (v === null || v === undefined ? "—" : `${Number(v).toFixed(0)}%`);

  return (
    <div className="space-y-6">
      <div className="animate-rise flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold sm:text-3xl">{isAdmin ? t("admin.title") : t("director.title")}</h1>
          <p className="mt-1 text-sm text-muted">{isAdmin ? t("admin.subtitle") : t("director.subtitle")}</p>
        </div>
        <div className="flex gap-2">
          {isAdmin && <LinkButton href="/portal/admin/users" variant="secondary"><Users className="size-4" />{t("nav.users")}</LinkButton>}
          <LinkButton href="/portal/announcements/new"><Megaphone className="size-4" />{t("announcements.new")}</LinkButton>
        </div>
      </div>
      <WidgetLayout saved={prefs?.dashboard_layout} defaults={DEFAULT_WIDGETS[isAdmin ? "admin" : "director"]} full={["stats", "performance"]} items={{
        stats: (
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard icon={GraduationCap} label={t("director.students")} value={o?.students ?? "—"} />
        <StatCard icon={Users} label={t("director.teachers")} value={o?.teachers ?? "—"} tone="success" />
        <StatCard icon={School} label={t("director.classes")} value={o?.classes ?? "—"} tone="neutral" />
        <StatCard icon={LifeBuoy} label={t("director.openTickets")} value={o?.open_tickets ?? "—"} tone="danger" />
      </div>
        ),
        performance: (
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title={t("director.classPerformance")} icon={BarChart3} action={<Link href="/portal/school/classes" className="text-xs font-medium text-primary hover:underline">{t("common.viewAll")}</Link>} />
          {perf.length ? <SubjectBars data={perf} label={t("dashboard.average")} /> : <EmptyState icon={BarChart3} title={t("common.noData")} />}
        </Card>
        <Card className="space-y-5">
          <CardHeader title={t("director.health")} icon={Activity} />
          <Metric icon={UserCheck} label={t("dashboard.attendance")} value={pct(o?.attendance_rate)} pctValue={o?.attendance_rate ?? 0} tone="success" />
          <Metric icon={ClipboardList} label={t("director.homeworkCompletion")} value={pct(o?.homework_completion)} pctValue={o?.homework_completion ?? 0} tone="warning" />
          <Metric icon={GraduationCap} label={t("dashboard.average")} value={o?.average_mark ? Number(o.average_mark).toFixed(2) : "—"} pctValue={((o?.average_mark ?? 0) / 5) * 100} tone="primary" />
        </Card>
      </div>
        ),
        tickets: (
        <Card>
          <CardHeader title={t("director.recentTickets")} icon={LifeBuoy} action={<Link href="/portal/help" className="text-xs font-medium text-primary hover:underline">{t("common.viewAll")}</Link>} />
          {(tickets.data ?? []).length === 0 ? <p className="py-4 text-sm text-muted">{t("help.empty")}</p> : (
            <ul className="divide-y divide-line">
              {((tickets.data ?? []) as { id: string; ticket_no: string; title: string; status: string; created_at: string }[]).map((x) => (
                <li key={x.id}><Link href={`/portal/help/${x.id}`} className="row-y flex items-center gap-3 hover:text-primary">
                  <span className="text-xs font-mono text-muted">{x.ticket_no}</span>
                  <span className="min-w-0 flex-1 truncate text-sm">{x.title}</span>
                  <Badge tone="warning">{t(`ticketStatus.${x.status}`)}</Badge>
                </Link></li>
              ))}
            </ul>
          )}
        </Card>
        ),
        [isAdmin ? "audit" : "links"]: (
        isAdmin ? (
          <Card>
            <CardHeader title={t("admin.audit")} icon={ShieldCheck} />
            <ul className="divide-y divide-line text-sm">
              {((audit.data ?? []) as { id: number; action: string; table_name: string; created_at: string }[]).map((a) => (
                <li key={a.id} className="row-y flex flex-wrap items-center gap-x-2 gap-y-1"><Badge>{a.action}</Badge><span className="min-w-0 truncate font-mono text-xs">{a.table_name}</span><span className="ml-auto shrink-0 whitespace-nowrap text-xs text-muted">{fmtDateTime(a.created_at, locale)}</span></li>
              ))}
            </ul>
            <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
              <span className="flex items-center gap-1.5 rounded-lg bg-surface-2 p-2"><Database className="size-3.5 text-success-ink" />{t("admin.dbConnected")}</span>
              <span className="flex items-center gap-1.5 rounded-lg bg-surface-2 p-2"><KeyRound className={`size-3.5 ${process.env.SUPABASE_SECRET_KEY ? "text-success-ink" : "text-danger-ink"}`} />
                {process.env.SUPABASE_SECRET_KEY ? t("admin.secretOk") : t("admin.secretMissing")}</span>
            </div>
          </Card>
        ) : (
          <Card>
            <CardHeader title={t("director.quickLinks")} />
            <div className="grid grid-cols-2 gap-2">
              {[{ href: "/portal/school/classes", label: t("nav.classes") }, { href: "/portal/school/attendance", label: t("nav.attendanceOverview") },
                { href: "/portal/school/teachers", label: t("nav.teachersPage") }, { href: "/portal/announcements/new", label: t("announcements.new") },
                { href: "/portal/calendar", label: t("nav.calendar") }, { href: "/portal/help", label: t("nav.help") }].map((q) => (
                <Link key={q.href} href={q.href} className="card-hover rounded-xl border border-line bg-white/[0.02] p-3 text-sm font-medium hover:border-[#ef233c]/50">{q.label}</Link>
              ))}
            </div>
          </Card>
        )
        ),
      }} />
    </div>
  );
}

function Metric({ icon: Icon, label, value, pctValue, tone }: { icon: typeof Activity; label: string; value: string; pctValue: number; tone: "success" | "warning" | "primary" }) {
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between text-sm"><span className="flex items-center gap-2 text-muted"><Icon className="size-4" />{label}</span><span className="font-semibold tabular-nums">{value}</span></div>
      <Progress value={pctValue} tone={tone} label={label} />
    </div>
  );
}
