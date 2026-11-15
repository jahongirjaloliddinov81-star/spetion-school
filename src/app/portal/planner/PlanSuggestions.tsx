"use client";
import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Check, Loader2, Plus, Sparkles } from "lucide-react";
import { Alert, Badge, Button, Card, CardHeader } from "@/components/ui";
import type { PlanSuggestion } from "@/lib/study-plan";
import { addGoal, suggestPlan } from "./actions";

/** Optional study-plan suggestions; nothing is saved until the student adds a suggestion. */
export function PlanSuggestions({ subjectNames }: { subjectNames: Record<string, string> }) {
  const t = useTranslations("planner");
  const [plan, setPlan] = useState<PlanSuggestion[] | null>(null);
  const [usedAi, setUsedAi] = useState(false);
  const [added, setAdded] = useState<Set<number>>(new Set());
  const [pending, start] = useTransition();
  const [adding, startAdd] = useTransition();
  const run = () => start(async () => { const r = await suggestPlan(); setPlan(r.suggestions ?? []); setUsedAi(!!r.usedAi); setAdded(new Set()); });
  const add = (i: number, s: PlanSuggestion) => startAdd(async () => {
    const f = new FormData();
    f.set("title", s.title); f.set("subjectId", s.subjectId ?? ""); f.set("dueOn", s.dueOn ?? "");
    await addGoal(f);
    setAdded((prev) => new Set(prev).add(i));
  });
  return (
    <Card>
      <CardHeader title={t("ai.title")} icon={Sparkles} />
      <p className="mb-3 text-xs text-muted">{t("ai.hint")}</p>
      <Button size="sm" variant="secondary" onClick={run} disabled={pending}>{pending ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}{t("ai.suggest")}</Button>
      {plan && plan.length === 0 && <div className="mt-3"><Alert>{t("ai.nothing")}</Alert></div>}
      {plan && plan.length > 0 && (
        <ul className="mt-3 space-y-2" aria-live="polite" aria-label={t("ai.title")}>
          {plan.map((s, i) => (
            <li key={i} className="flex items-start gap-2 rounded-lg border border-line p-2 text-sm">
              <div className="min-w-0 flex-1">
                <p className="font-medium">{s.title}</p>
                <p className="mt-0.5 flex flex-wrap items-center gap-1 text-xs text-muted">
                  <Badge tone={s.reason === "exam" ? "primary" : s.reason === "weak" ? "warning" : "neutral"}>{t(`ai.reason.${s.reason}`)}</Badge>
                  {s.subjectId && subjectNames[s.subjectId]}{s.dueOn ? ` · ${s.dueOn}` : ""}
                </p>
              </div>
              {added.has(i)
                ? <span className="inline-flex items-center gap-1 text-xs font-medium text-success-ink"><Check className="size-4" />{t("ai.added")}</span>
                : <button onClick={() => add(i, s)} disabled={adding} className="inline-flex items-center gap-1 rounded-full border border-line px-2.5 py-1 text-xs font-medium hover:border-primary hover:text-primary"><Plus className="size-3.5" />{t("add")}</button>}
            </li>
          ))}
        </ul>
      )}
      {plan && plan.length > 0 && <p className="mt-2 text-[11px] text-muted">{usedAi ? t("ai.byAi") : t("ai.byRules")}</p>}
    </Card>
  );
}
