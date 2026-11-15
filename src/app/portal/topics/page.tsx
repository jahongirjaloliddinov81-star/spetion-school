import { getLocale, getTranslations } from "next-intl/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { Brain } from "lucide-react";
import { Card, EmptyState, PageHeader, Progress } from "@/components/ui";
import { pick } from "@/lib/format";
import { getStudentClass, getSubjects } from "@/lib/queries";
import { requireSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/cn";
import type { L10n } from "@/lib/types";

export const metadata = { title: "My topics" };
const LEVELS = ["not_understood", "need_practice", "partial", "understood", "mastered"] as const;
const COLORS = ["bg-danger text-white", "bg-warning text-white", "bg-[#EAB308] text-white", "bg-primary-fill text-on-primary", "bg-success text-white"];

async function setLevel(topicId: string, level: string) {
  "use server";
  if (!z.guid().safeParse(topicId).success || !(LEVELS as readonly string[]).includes(level)) return;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;
  await supabase.from("topic_mastery").upsert({ student_id: user.id, topic_id: topicId, level, updated_at: new Date().toISOString() });
  revalidatePath("/portal/topics");
}

export default async function TopicsPage() {
  const t = await getTranslations();
  const locale = await getLocale();
  const s = await requireSession(["student"]);
  const klass = await getStudentClass(s.supabase, s.profile.id);
  const [subjects, { data: topics }, { data: mine }] = await Promise.all([
    getSubjects(s.supabase),
    s.supabase.from("subject_topics").select("id, subject_id, name, sort_order").eq("grade", klass?.grade ?? 0).order("sort_order"),
    s.supabase.from("topic_mastery").select("topic_id, level"),
  ]);
  const level = new Map(((mine ?? []) as { topic_id: string; level: string }[]).map((m) => [m.topic_id, m.level]));
  const list = (topics ?? []) as { id: string; subject_id: string; name: L10n }[];
  const bySubject = subjects.map((sub) => ({ sub, items: list.filter((x) => x.subject_id === sub.id) })).filter((g) => g.items.length);
  return (
    <div>
      <PageHeader title={t("nav.topics")} subtitle={t("topics.subtitle")} />
      {bySubject.length === 0 ? <EmptyState icon={Brain} title={t("topics.empty")} /> : (
        <div className="space-y-4">{bySubject.map(({ sub, items }) => {
          const score = items.reduce((acc, i) => acc + Math.max(0, LEVELS.indexOf((level.get(i.id) ?? "not_understood") as (typeof LEVELS)[number])), 0) / (items.length * 4) * 100;
          return (
            <Card key={sub.id}>
              <div className="mb-3 flex items-center gap-3"><span className="size-3 rounded-full" style={{ background: sub.color }} /><h2 className="font-semibold">{pick(sub.name, locale)}</h2>
                <div className="ml-auto w-40"><Progress value={score} tone="success" label={t("topics.progress")} /></div></div>
              <ul className="divide-y divide-line">{items.map((i) => (
                <li key={i.id} className="row-y flex flex-wrap items-center gap-2">
                  <span className="min-w-40 flex-1 text-sm font-medium">{pick(i.name, locale)}</span>
                  <div role="radiogroup" aria-label={pick(i.name, locale)} className="flex flex-wrap gap-1">{LEVELS.map((l, ix) => (
                    <form key={l} action={setLevel.bind(null, i.id, l)}><button role="radio" aria-checked={level.get(i.id) === l} className={cn("h-7 rounded-full border px-2.5 text-xs font-medium", level.get(i.id) === l ? `${COLORS[ix]} border-transparent` : "border-line hover:border-line-strong")}>{t(`topics.level.${l}`)}</button></form>
                  ))}</div>
                </li>
              ))}</ul>
            </Card>
          );
        })}</div>
      )}
    </div>
  );
}
