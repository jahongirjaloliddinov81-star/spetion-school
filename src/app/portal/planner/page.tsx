import { getLocale, getTranslations } from "next-intl/server";
import { CalendarClock, Check, Plus, Target, Trash2 } from "lucide-react";
import { Badge, Button, Card, CardHeader, EmptyState, Input, PageHeader, Progress, Select, StatCard } from "@/components/ui";
import { fmtDate, fmtDateTime, pick, schoolToday } from "@/lib/format";
import { getSubjects } from "@/lib/queries";
import { requireSession } from "@/lib/session";
import { addGoal, deleteGoal, toggleGoal } from "./actions";
import { PlanSuggestions } from "./PlanSuggestions";
import { cn } from "@/lib/cn";

export const metadata = { title: "Study planner" };

export default async function PlannerPage() {
  const t = await getTranslations();
  const locale = await getLocale();
  const s = await requireSession(["student"]);
  const [subjects, { data }, { data: exams }] = await Promise.all([
    getSubjects(s.supabase),
    s.supabase.from("study_goals").select("id, title, subject_id, due_on, done_at, created_at").eq("student_id", s.profile.id).order("done_at", { nullsFirst: true }).order("due_on", { nullsFirst: false }),
    s.supabase.from("calendar_events").select("id, title, starts_at").eq("kind", "exam").gte("starts_at", new Date().toISOString()).order("starts_at").limit(5),
  ]);
  const goals = (data ?? []) as { id: string; title: string; subject_id: string | null; due_on: string | null; done_at: string | null }[];
  const subjectBy = new Map(subjects.map((x) => [x.id, x]));
  const done = goals.filter((g) => g.done_at);
  const today = schoolToday();
  const weekAgo = new Date(Date.now() - 7 * 864e5).toISOString();
  const doneThisWeek = done.filter((g) => g.done_at! >= weekAgo).length;

  return (
    <div>
      <PageHeader title={t("nav.planner")} subtitle={t("planner.subtitle")} />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-3">
        <StatCard icon={Target} label={t("planner.open")} value={goals.length - done.length} />
        <StatCard icon={Check} label={t("planner.doneWeek")} value={doneThisWeek} tone="success" />
        <Card className="col-span-2 lg:col-span-1"><p className="mb-2 text-xs font-medium text-muted">{t("planner.progress")}</p>
          <Progress value={goals.length ? (100 * done.length) / goals.length : 0} tone="success" label={t("planner.progress")} />
          <p className="mt-2 text-sm font-semibold">{done.length}/{goals.length}</p></Card>
      </div>
      <div className="grid gap-4 lg:grid-cols-[1.5fr_1fr]">
        <Card>
          <form action={addGoal} className="mb-4 grid gap-2 sm:grid-cols-[1fr_10rem_9rem_auto]">
            <Input name="title" required maxLength={200} placeholder={t("planner.placeholder")} aria-label={t("planner.goal")} />
            <Select name="subjectId" defaultValue="" aria-label={t("journal.subject")}><option value="">{t("planner.anySubject")}</option>{subjects.map((x) => <option key={x.id} value={x.id}>{pick(x.name, locale)}</option>)}</Select>
            <Input name="dueOn" type="date" min={today} aria-label={t("planner.due")} />
            <Button><Plus className="size-4" />{t("planner.add")}</Button>
          </form>
          {goals.length === 0 ? <EmptyState icon={Target} title={t("planner.empty")} /> : (
            <ul className="divide-y divide-line">
              {goals.map((g) => {
                const overdue = !g.done_at && g.due_on && g.due_on < today;
                return (
                  <li key={g.id} className="row-y flex items-center gap-3">
                    <form action={toggleGoal.bind(null, g.id, !g.done_at)}>
                      <Button bare className={cn("grid size-6 place-items-center rounded-md border-2", g.done_at ? "border-success bg-success text-white" : "border-line-strong hover:border-primary")} aria-label={g.done_at ? t("planner.undo") : t("planner.complete")}>
                        {g.done_at && <Check className="size-3.5" />}
                      </Button>
                    </form>
                    <div className={cn("min-w-0 flex-1", g.done_at && "text-muted line-through")}>
                      <p className="text-sm font-medium">{g.title}</p>
                      <p className="text-xs text-muted">{g.subject_id ? pick(subjectBy.get(g.subject_id)?.name, locale) : ""}{g.due_on ? ` · ${fmtDate(g.due_on, locale)}` : ""}</p>
                    </div>
                    {overdue && <Badge tone="danger">{t("homework.overdue")}</Badge>}
                    <form action={deleteGoal.bind(null, g.id)}><Button bare className="grid size-8 place-items-center rounded-md text-muted hover:bg-danger-soft hover:text-danger-ink" aria-label={t("planner.delete")}><Trash2 className="size-4" /></Button></form>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
        <Card>
          <CardHeader title={t("dashboard.upcomingExams")} icon={CalendarClock} />
          <p className="mb-3 text-xs text-muted">{t("planner.examHint")}</p>
          <ul className="space-y-2">
            {((exams ?? []) as { id: string; title: string; starts_at: string }[]).map((e) => (
              <li key={e.id} className="flex items-center justify-between gap-2 rounded-lg border border-line p-2 text-sm">
                <span><span className="font-medium">{e.title}</span><span className="block text-xs text-muted">{fmtDateTime(e.starts_at, locale)}</span></span>
                <form action={addGoal}><input type="hidden" name="title" value={t("planner.prepareFor", { exam: e.title })} /><input type="hidden" name="subjectId" value="" />
                  <input type="hidden" name="dueOn" value={new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tashkent" }).format(new Date(e.starts_at))} />
                  <Button bare className="rounded-full border border-line px-2.5 py-1 text-xs font-medium hover:border-primary hover:text-primary">{t("planner.addPrep")}</Button></form>
              </li>
            ))}
          </ul>
        </Card>
      </div>
      <div className="mt-4"><PlanSuggestions subjectNames={Object.fromEntries(subjects.map((x) => [x.id, pick(x.name, locale)]))} /></div>
    </div>
  );
}
