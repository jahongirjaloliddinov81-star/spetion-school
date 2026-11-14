import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { ClipboardList } from "lucide-react";
import { Badge, Card, EmptyState, PageHeader, type Tone } from "@/components/ui";
import { ChildSwitcher } from "@/components/portal/ChildSwitcher";
import { fmtDateTime, pick } from "@/lib/format";
import { getStudentClass, getSubjects } from "@/lib/queries";
import { resolveStudent } from "@/lib/session";
import { cn } from "@/lib/cn";

export const metadata = { title: "Homework" };

export default async function HomeworkPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const t = await getTranslations();
  const locale = await getLocale();
  const ctx = await resolveStudent(sp.child);
  const klass = await getStudentClass(ctx.supabase, ctx.studentId);
  const [subjects, list, subs] = await Promise.all([
    getSubjects(ctx.supabase),
    klass ? ctx.supabase.from("assignments").select("id, title, due_at, subject_id, max_score").eq("class_id", klass.id).order("due_at", { ascending: false }) : Promise.resolve({ data: [] }),
    ctx.supabase.from("assignment_submissions").select("assignment_id, status, score").eq("student_id", ctx.studentId),
  ]);
  const subjectBy = new Map(subjects.map((s) => [s.id, s]));
  const subBy = new Map(((subs.data ?? []) as { assignment_id: string; status: string; score: number | null }[]).map((s) => [s.assignment_id, s]));
  const now = Date.now();
  const tab = sp.tab ?? "open";
  const all = (list.data ?? []) as { id: string; title: string; due_at: string; subject_id: string; max_score: number }[];
  const filtered = all.filter((a) => {
    const s = subBy.get(a.id);
    if (sp.subject && a.subject_id !== sp.subject) return false;
    if (tab === "open") return !s || s.status === "needs_correction";
    if (tab === "submitted") return s?.status === "submitted";
    if (tab === "graded") return s?.status === "graded";
    return true;
  }).sort((a, b) => (tab === "open" ? a.due_at.localeCompare(b.due_at) : b.due_at.localeCompare(a.due_at)));
  const childQ = ctx.children.length ? `child=${ctx.studentId}&` : "";
  const tabs = ["open", "submitted", "graded", "all"] as const;

  return (
    <div>
      <ChildSwitcher items={ctx.children} current={ctx.studentId} />
      <PageHeader title={t("nav.homework")} subtitle={t("homework.subtitle")} />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {tabs.map((x) => (
          <Link key={x} href={`?${childQ}tab=${x}`} className={cn("rounded-full border px-3 py-1.5 text-sm font-medium", tab === x ? "border-primary bg-primary-soft text-primary" : "border-line bg-surface")}>{t(`homework.tab.${x}`)}</Link>
        ))}
        <form className="ml-auto">
          {ctx.children.length > 0 && <input type="hidden" name="child" value={ctx.studentId} />}
          <input type="hidden" name="tab" value={tab} />
          <select name="subject" defaultValue={sp.subject ?? ""} className="h-9 rounded-[10px] border border-line bg-surface px-3 text-sm" aria-label={t("journal.subject")}>
            <option value="">{t("common.allSubjects")}</option>
            {subjects.map((s) => <option key={s.id} value={s.id}>{pick(s.name, locale)}</option>)}
          </select>
          <button className="ml-2 h-9 rounded-[10px] border border-line px-3 text-sm">{t("common.filter")}</button>
        </form>
      </div>
      {filtered.length === 0 ? <EmptyState icon={ClipboardList} title={t("homework.noneInTab")} /> : (
        <ul className="grid gap-3 md:grid-cols-2">
          {filtered.map((a) => {
            const s = subBy.get(a.id);
            const msLeft = new Date(a.due_at).getTime() - now;
            const overdue = msLeft < 0 && !s;
            const tone: Tone = s?.status === "graded" ? "success" : s?.status === "submitted" ? "primary" : s?.status === "needs_correction" || overdue ? "danger" : msLeft < 864e5 ? "warning" : "neutral";
            return (
              <li key={a.id}>
                <Link href={`/portal/homework/${a.id}${ctx.children.length ? `?child=${ctx.studentId}` : ""}`}>
                  <Card className="h-full transition-shadow hover:shadow-card">
                    <div className="flex items-start gap-3">
                      <span className="mt-1 size-2.5 shrink-0 rounded-full" style={{ background: subjectBy.get(a.subject_id)?.color }} />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-medium text-muted">{pick(subjectBy.get(a.subject_id)?.name, locale)}</p>
                        <p className="mt-0.5 font-semibold">{a.title}</p>
                        <p className="mt-2 text-xs text-muted">{t("homework.due")} {fmtDateTime(a.due_at, locale)}
                          {!s && msLeft > 0 && <> · <span className="font-medium text-fg">{t("homework.left", { hours: Math.floor(msLeft / 36e5) })}</span></>}</p>
                      </div>
                      <Badge tone={tone}>{s ? (s.status === "graded" ? `${Number(s.score)}/${Number(a.max_score)}` : t(`submissionStatus.${s.status}`)) : overdue ? t("homework.overdue") : t("homework.notSubmitted")}</Badge>
                    </div>
                  </Card>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
