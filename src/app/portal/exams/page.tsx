import Link from "next/link";
import { DeleteButton } from "@/components/ui/DeleteButton";
import { getLocale, getTranslations } from "next-intl/server";
import { FileQuestion, Plus } from "lucide-react";
import { Badge, Card, EmptyState, LinkButton, PageHeader, type Tone } from "@/components/ui";
import { ChildSwitcher } from "@/components/portal/ChildSwitcher";
import { className, fmtDateTime, pick } from "@/lib/format";
import { getStudentClass } from "@/lib/queries";
import { requireSession, resolveStudent } from "@/lib/session";
import type { L10n } from "@/lib/types";

export const metadata = { title: "Exams" };
type Exam = { id: string; title: string; mode: string; is_practice: boolean; opens_at: string; closes_at: string; duration_minutes: number; status: string;
  subject: { name: L10n; color: string }; klass: { grade: number; letter: string } };

export default async function ExamsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const t = await getTranslations();
  const locale = await getLocale();
  const base = await requireSession();
  const isTeacher = base.profile.role === "teacher";
  const isLearner = ["student", "parent"].includes(base.profile.role);
  const ctx = isLearner ? await resolveStudent(sp.child) : null;
  const klass = ctx ? await getStudentClass(base.supabase, ctx.studentId) : null;
  let q = base.supabase.from("exams").select("id, title, mode, is_practice, opens_at, closes_at, duration_minutes, status, subject:subjects(name, color), klass:classes(grade, letter)").order("opens_at", { ascending: false }).limit(80);
  if (klass) q = q.eq("class_id", klass.id);
  if (isTeacher) q = q.eq("teacher_id", base.profile.id);
  const { data } = await q;
  const exams = (data ?? []) as unknown as Exam[];
  const { data: attempts } = ctx ? await base.supabase.from("exam_attempts").select("exam_id, status, score, max_score").eq("student_id", ctx.studentId) : { data: [] };
  const attemptBy = new Map(((attempts ?? []) as { exam_id: string; status: string; score: number | null; max_score: number | null }[]).map((a) => [a.exam_id, a]));
  const now = Date.now();
  const state = (e: Exam): [string, Tone] => {
    const a = attemptBy.get(e.id);
    if (e.status === "draft") return [t("exams.state.draft"), "neutral"];
    if (e.status === "results_published") return [a?.score != null ? `${Number(a.score)}/${Number(a.max_score)}` : t("exams.state.results"), "success"];
    if (a && a.status !== "in_progress") return [t("exams.state.submitted"), "primary"];
    if (now < new Date(e.opens_at).getTime()) return [t("exams.state.upcoming"), "neutral"];
    if (now > new Date(e.closes_at).getTime()) return [t("exams.state.closed"), "neutral"];
    return [a ? t("exams.state.inProgress") : t("exams.state.open"), "warning"];
  };
  return (
    <div>
      {ctx && <ChildSwitcher items={ctx.children} current={ctx.studentId} />}
      <PageHeader title={t("nav.exams")} subtitle={t("exams.subtitle")} actions={isTeacher ? <LinkButton href="/portal/teaching/exams/new"><Plus className="size-4" />{t("exams.new")}</LinkButton> : undefined} />
      {exams.length === 0 ? <EmptyState icon={FileQuestion} title={t("exams.empty")} /> : (
        <ul className="grid gap-3 md:grid-cols-2">
          {exams.map((e) => {
            const [label, tone] = state(e);
            return (
              <li key={e.id} className="relative"><Link href={isTeacher ? `/portal/teaching/exams/${e.id}` : `/portal/exams/${e.id}${ctx?.children.length ? `?child=${ctx.studentId}` : ""}`}>
                <Card className="h-full hover:shadow-card">
                  <div className="flex items-start gap-3">
                    <span className="mt-1 size-2.5 shrink-0 rounded-full" style={{ background: e.subject.color }} />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs text-muted">{pick(e.subject.name, locale)}{isTeacher && ` · ${className(e.klass)}`}</p>
                      <p className="mt-0.5 font-semibold">{e.title}</p>
                      <p className="mt-2 text-xs text-muted">{fmtDateTime(e.opens_at, locale)} · {e.mode === "pdf" ? t("exams.pdf") : t("exams.minutes", { n: e.duration_minutes })}</p>
                    </div>
                    <div className="flex flex-col items-end gap-1"><Badge tone={tone}>{label}</Badge>{e.is_practice && <Badge>{t("exams.practice")}</Badge>}</div>
                  </div>
                </Card>
              </Link>
                {isTeacher && <DeleteButton kind="exam" id={e.id} name={e.title} warning={t("deleting.warn.exam")} className="absolute bottom-2 right-2" />}</li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
