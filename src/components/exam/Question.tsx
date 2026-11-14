"use client";
import ReactMarkdown from "react-markdown";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";

import { blanksIn, type QType } from "@/lib/exam-draft";
export { blanksIn, type QType };
export interface Choice { id: string; text: string }
export interface QuestionData { id: string; type: QType; prompt: string; points: number; options: Choice[] | { left: Choice[]; right: Choice[] } }

export function Prompt({ text }: { text: string }) {
  return <div className="prose-spetion !text-base"><ReactMarkdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]}>{text}</ReactMarkdown></div>;
}


/** Renders one question with the right input for its type. `value` is the stored response. */
export function QuestionInput({ q, value, onChange, disabled, order }: { q: QuestionData; value: unknown; onChange: (v: unknown) => void; disabled?: boolean; order?: (c: Choice[]) => Choice[] }) {
  const t = useTranslations("exams");
  const sort = order ?? ((c: Choice[]) => c);
  const box = "flex cursor-pointer items-center gap-3 rounded-xl border border-line px-4 py-3 text-sm transition-colors hover:border-primary has-[:checked]:border-primary has-[:checked]:bg-primary-soft";
  const field = "h-11 w-full rounded-[10px] border border-line bg-surface px-3 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20";
  switch (q.type) {
    case "single":
      return <div role="radiogroup" className="space-y-2">{sort(q.options as Choice[]).map((c) => (
        <label key={c.id} className={box}><input type="radio" name={q.id} checked={value === c.id} disabled={disabled} onChange={() => onChange(c.id)} className="size-4 accent-[var(--c-primary)]" /><Prompt text={c.text} /></label>
      ))}</div>;
    case "multiple": {
      const arr = Array.isArray(value) ? (value as string[]) : [];
      return <div className="space-y-2"><p className="text-xs text-muted">{t("chooseAll")}</p>{sort(q.options as Choice[]).map((c) => (
        <label key={c.id} className={box}><input type="checkbox" checked={arr.includes(c.id)} disabled={disabled}
          onChange={(e) => onChange(e.target.checked ? [...arr, c.id] : arr.filter((x) => x !== c.id))} className="size-4 accent-[var(--c-primary)]" /><Prompt text={c.text} /></label>
      ))}</div>;
    }
    case "true_false":
      return <div role="radiogroup" className="grid grid-cols-2 gap-2">{[true, false].map((b) => (
        <label key={String(b)} className={box}><input type="radio" name={q.id} checked={value === b} disabled={disabled} onChange={() => onChange(b)} className="size-4 accent-[var(--c-primary)]" />{b ? t("true") : t("false")}</label>
      ))}</div>;
    case "numeric":
      return <input inputMode="decimal" className={cn(field, "max-w-xs")} value={(value as string) ?? ""} disabled={disabled} onChange={(e) => onChange(e.target.value.slice(0, 40))} aria-label={t("yourAnswer")} placeholder="0" />;
    case "short":
      return <input className={field} value={(value as string) ?? ""} disabled={disabled} maxLength={300} onChange={(e) => onChange(e.target.value)} aria-label={t("yourAnswer")} />;
    case "long":
      return <textarea className={cn(field, "h-auto min-h-40 py-2")} value={(value as string) ?? ""} disabled={disabled} maxLength={10000} onChange={(e) => onChange(e.target.value)} aria-label={t("yourAnswer")} />;
    case "fill_blank": {
      const n = blanksIn(q.prompt);
      const arr = Array.isArray(value) ? (value as string[]) : Array(n).fill("");
      return <div className="flex flex-wrap gap-2">{Array.from({ length: n }, (_, i) => (
        <label key={i} className="flex items-center gap-2 text-sm"><span className="text-muted">{i + 1}.</span>
          <input className={cn(field, "w-36")} value={arr[i] ?? ""} disabled={disabled} maxLength={100} aria-label={t("blankN", { n: i + 1 })}
            onChange={(e) => { const next = [...arr]; next[i] = e.target.value; onChange(next); }} /></label>
      ))}</div>;
    }
    case "matching": {
      const o = q.options as { left: Choice[]; right: Choice[] };
      const map = (value && typeof value === "object" && !Array.isArray(value) ? value : {}) as Record<string, string>;
      return <div className="space-y-2">{o.left.map((l) => (
        <div key={l.id} className="grid items-center gap-2 sm:grid-cols-[1fr_1fr]">
          <span className="rounded-lg bg-surface-2 px-3 py-2 text-sm font-medium"><Prompt text={l.text} /></span>
          <select className={field} value={map[l.id] ?? ""} disabled={disabled} aria-label={l.text} onChange={(e) => onChange({ ...map, [l.id]: e.target.value })}>
            <option value="">—</option>{o.right.map((r) => <option key={r.id} value={r.id}>{r.text}</option>)}
          </select>
        </div>
      ))}</div>;
    }
  }
}
