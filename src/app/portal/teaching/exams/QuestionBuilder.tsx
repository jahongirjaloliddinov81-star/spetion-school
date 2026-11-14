"use client";
import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { ArrowDown, ArrowUp, Loader2, Plus, Save, Trash2 } from "lucide-react";
import { Alert, Button, Card, Input, Select, Textarea } from "@/components/ui";
import { Prompt, type QType } from "@/components/exam/Question";
import { TYPES, blanksIn, emptyDraft, letters, toPayload, type Draft } from "@/lib/exam-draft";
import { saveQuestions } from "@/app/portal/exams/actions";

function problem(d: Draft): string | null {
  if (!d.prompt.trim()) return "prompt";
  if ((d.type === "single" || d.type === "multiple") && (d.choices.filter((c) => c.text.trim()).length < 2 || !d.choices.some((c) => c.correct && c.text.trim()))) return "choices";
  if (d.type === "numeric" && Number.isNaN(Number(d.numeric.replace(",", ".")))) return "numeric";
  if (d.type === "short" && !d.accepted.trim()) return "accepted";
  if (d.type === "fill_blank" && (!/__/.test(d.prompt) || d.blanks.slice(0, blanksIn(d.prompt)).some((b) => !b.trim()))) return "blanks";
  if (d.type === "matching" && d.pairs.filter((p) => p.left.trim() && p.right.trim()).length < 2) return "pairs";
  return null;
}

export function QuestionBuilder({ examId, initial, locked }: { examId: string; initial: Draft[]; locked: boolean }) {
  const t = useTranslations("examBuilder");
  const [list, setList] = useState<Draft[]>(initial.length ? initial : [emptyDraft()]);
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const set = (i: number, patch: Partial<Draft>) => { setMsg(null); setList((l) => l.map((d, j) => (j === i ? { ...d, ...patch } : d))); };
  const move = (i: number, dir: -1 | 1) => setList((l) => { const n = [...l]; const j = i + dir; if (j < 0 || j >= n.length) return l; [n[i], n[j]] = [n[j], n[i]]; return n; });
  const total = list.reduce((s, d) => s + (Number(d.points) || 0), 0);
  const issues = list.map(problem);

  if (locked) return <Alert tone="neutral">{t("locked")}</Alert>;
  return (
    <div className="space-y-4">
      {list.map((d, i) => (
        <Card key={i} className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold">{t("question", { n: i + 1 })}</span>
            <Select value={d.type} onChange={(e) => set(i, { type: e.target.value as QType })} className="w-auto" aria-label={t("type")}>
              {TYPES.map((x) => <option key={x} value={x}>{t(`types.${x}`)}</option>)}
            </Select>
            <label className="flex items-center gap-1 text-sm">{t("points")}<Input type="number" min={0.5} max={100} step={0.5} value={d.points} onChange={(e) => set(i, { points: Number(e.target.value) })} className="w-20" /></label>
            <span className="ml-auto flex gap-1">
              <Button type="button" size="sm" variant="ghost" onClick={() => move(i, -1)} aria-label={t("moveUp")}><ArrowUp className="size-4" /></Button>
              <Button type="button" size="sm" variant="ghost" onClick={() => move(i, 1)} aria-label={t("moveDown")}><ArrowDown className="size-4" /></Button>
              <Button type="button" size="sm" variant="ghost" onClick={() => setList((l) => l.filter((_, j) => j !== i))} aria-label={t("delete")}><Trash2 className="size-4 text-danger-ink" /></Button>
            </span>
          </div>
          <Textarea value={d.prompt} onChange={(e) => set(i, { prompt: e.target.value })} placeholder={d.type === "fill_blank" ? t("blankPrompt") : t("promptPlaceholder")} className="min-h-20" aria-label={t("prompt")} />
          {d.prompt.includes("$") && <div className="rounded-lg bg-surface-2 px-3 py-2 text-sm"><Prompt text={d.prompt} /></div>}

          {(d.type === "single" || d.type === "multiple") && (
            <div className="space-y-2">
              <p className="text-xs text-muted">{d.type === "single" ? t("markOne") : t("markAll")}</p>
              {d.choices.map((c, j) => (
                <div key={j} className="flex items-center gap-2">
                  <input type={d.type === "single" ? "radio" : "checkbox"} name={`c${i}`} checked={c.correct} aria-label={t("correct")}
                    onChange={(e) => set(i, { choices: d.choices.map((x, k) => ({ ...x, correct: d.type === "single" ? k === j : k === j ? e.target.checked : x.correct })) })} className="size-4 accent-[var(--c-primary)]" />
                  <Input value={c.text} onChange={(e) => set(i, { choices: d.choices.map((x, k) => (k === j ? { ...x, text: e.target.value } : x)) })} placeholder={`${t("option")} ${letters[j].toUpperCase()}`} />
                  <Button type="button" size="sm" variant="ghost" disabled={d.choices.length <= 2} onClick={() => set(i, { choices: d.choices.filter((_, k) => k !== j) })} aria-label={t("delete")}><Trash2 className="size-4" /></Button>
                </div>
              ))}
              {d.choices.length < 10 && <Button type="button" size="sm" variant="secondary" onClick={() => set(i, { choices: [...d.choices, { text: "", correct: false }] })}><Plus className="size-4" />{t("addOption")}</Button>}
            </div>
          )}
          {d.type === "true_false" && <Select value={String(d.tf)} onChange={(e) => set(i, { tf: e.target.value === "true" })} className="w-40" aria-label={t("correct")}><option value="true">{t("true")}</option><option value="false">{t("false")}</option></Select>}
          {d.type === "numeric" && <div className="flex gap-2"><Input value={d.numeric} onChange={(e) => set(i, { numeric: e.target.value })} placeholder={t("correctNumber")} className="w-40" aria-label={t("correctNumber")} />
            <Input value={d.tolerance} onChange={(e) => set(i, { tolerance: e.target.value })} placeholder="±" className="w-28" aria-label={t("tolerance")} /></div>}
          {d.type === "short" && <Textarea value={d.accepted} onChange={(e) => set(i, { accepted: e.target.value })} placeholder={t("acceptedPlaceholder")} className="min-h-16" aria-label={t("accepted")} />}
          {d.type === "fill_blank" && <div className="grid gap-2 sm:grid-cols-2">{Array.from({ length: blanksIn(d.prompt) }, (_, j) => (
            <Input key={j} value={d.blanks[j] ?? ""} onChange={(e) => { const b = [...d.blanks]; b[j] = e.target.value; set(i, { blanks: b }); }} placeholder={t("blankAnswer", { n: j + 1 })} aria-label={t("blankAnswer", { n: j + 1 })} />
          ))}</div>}
          {d.type === "matching" && (
            <div className="space-y-2">
              {d.pairs.map((p, j) => (
                <div key={j} className="grid grid-cols-[1fr_auto_1fr_auto] items-center gap-2">
                  <Input value={p.left} onChange={(e) => set(i, { pairs: d.pairs.map((x, k) => (k === j ? { ...x, left: e.target.value } : x)) })} placeholder={t("left")} aria-label={t("left")} />
                  <span className="text-muted">→</span>
                  <Input value={p.right} onChange={(e) => set(i, { pairs: d.pairs.map((x, k) => (k === j ? { ...x, right: e.target.value } : x)) })} placeholder={t("right")} aria-label={t("right")} />
                  <Button type="button" size="sm" variant="ghost" disabled={d.pairs.length <= 2} onClick={() => set(i, { pairs: d.pairs.filter((_, k) => k !== j) })} aria-label={t("delete")}><Trash2 className="size-4" /></Button>
                </div>
              ))}
              <Button type="button" size="sm" variant="secondary" onClick={() => set(i, { pairs: [...d.pairs, { left: "", right: "" }] })}><Plus className="size-4" />{t("addPair")}</Button>
              <Input value={d.extraRight} onChange={(e) => set(i, { extraRight: e.target.value })} placeholder={t("distractors")} aria-label={t("distractors")} />
            </div>
          )}
          {d.type === "long" && <p className="text-xs text-muted">{t("longNote")}</p>}
          {issues[i] && <p className="text-xs text-warning-ink">{t(`problem.${issues[i]}`)}</p>}
        </Card>
      ))}
      <div className="glass sticky bottom-20 z-20 flex flex-wrap items-center gap-3 rounded-[var(--radius)] border border-line p-3 lg:bottom-4">
        <Button type="button" variant="secondary" onClick={() => setList((l) => [...l, emptyDraft(l[l.length - 1]?.type ?? "single")])}><Plus className="size-4" />{t("addQuestion")}</Button>
        <Button type="button" disabled={pending || issues.some(Boolean) || list.length === 0} onClick={() => start(async () => {
          const r = await saveQuestions(examId, list.map(toPayload));
          setMsg(r.ok ? { ok: true, text: t("saved") } : { ok: false, text: t(`error.${r.error === "locked" ? "locked" : "generic"}`) });
        })}>{pending ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}{t("save")}</Button>
        <span className="text-sm text-muted">{t("total", { n: list.length, points: total })}</span>
        {msg && <span className={msg.ok ? "text-sm text-success-ink" : "text-sm text-danger-ink"} role="status">{msg.text}</span>}
      </div>
    </div>
  );
}
