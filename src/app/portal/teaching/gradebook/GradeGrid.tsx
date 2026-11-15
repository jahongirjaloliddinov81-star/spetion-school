"use client";
import { useMemo, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { AlertTriangle, Check, Loader2, Save } from "lucide-react";
import { Alert, Button } from "@/components/ui";
import { cn } from "@/lib/cn";
import { DeleteButton } from "@/components/ui/DeleteButton";
import { saveGrades } from "../actions";

interface Assessment { id: string; title: string; kind: string; held_on: string; max_score: number; label: string }
interface Student { id: string; full_name: string }

/** Spreadsheet-style marking. Edits are kept locally and saved per assessment in one transaction. */
export function GradeGrid({ students, assessments, initial }: { students: Student[]; assessments: Assessment[]; initial: Record<string, number> }) {
  const t = useTranslations("gradebook");
  const tDel = useTranslations("deleting");
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(Object.entries(initial).map(([k, v]) => [k, String(Number(v))])));
  const [pending, start] = useTransition();
  const [result, setResult] = useState<{ tone: "success" | "danger"; text: string } | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const key = (a: string, s: string) => `${a}:${s}`;

  const dirty = useMemo(() => {
    const out: { assessment: string; student: string; value: string }[] = [];
    for (const a of assessments) for (const s of students) {
      const k = key(a.id, s.id);
      const before = initial[k] !== undefined ? String(Number(initial[k])) : "";
      const now = values[k] ?? "";
      if (before !== now) out.push({ assessment: a.id, student: s.id, value: now });
    }
    return out;
  }, [values, initial, assessments, students]);

  const invalid = dirty.filter((d) => {
    if (d.value === "") return false;
    const max = assessments.find((a) => a.id === d.assessment)!.max_score;
    const n = Number(d.value.replace(",", "."));
    return Number.isNaN(n) || n < 0 || n > max;
  });
  const clearing = dirty.filter((d) => d.value === "" ).length;

  function save() {
    if (invalid.length) return;
    if (clearing && !confirmClear) { setConfirmClear(true); return; }
    setConfirmClear(false);
    start(async () => {
      const byAssessment = new Map<string, { student_id: string; score: number | null }[]>();
      for (const d of dirty) {
        const list = byAssessment.get(d.assessment) ?? [];
        list.push({ student_id: d.student, score: d.value === "" ? null : Number(d.value.replace(",", ".")) });
        byAssessment.set(d.assessment, list);
      }
      let saved = 0;
      for (const [id, rows] of byAssessment) {
        const r = await saveGrades(id, rows);
        if (r.error) { setResult({ tone: "danger", text: t(`error.${r.error}`) }); return; }
        saved += rows.length;
      }
      setResult({ tone: "success", text: t("saved", { n: saved }) });
    });
  }

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto rounded-[var(--radius)] border border-line bg-surface">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="bg-surface-2">
              <th className="sticky left-0 z-10 min-w-48 bg-surface-2 px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-muted">{t("student")}</th>
              {assessments.map((a) => (
                <th key={a.id} className="min-w-20 border-l border-line px-2 py-2 text-center align-bottom" title={a.title}>
                  <span className="block text-[0.7rem] font-semibold text-muted">{a.label}</span>
                  <span className="block truncate text-xs font-medium">{t(`kind.${a.kind}`)}</span>
                  <span className="block text-[0.65rem] text-muted">/{Number(a.max_score)}</span>
                  <DeleteButton kind="assessment" id={a.id} name={a.title || t(`kind.${a.kind}`)} warning={tDel("warn.assessment")} className="mx-auto mt-1 !size-6" />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {students.map((s, row) => (
              <tr key={s.id} className="border-t border-line">
                <th scope="row" className="sticky left-0 z-10 bg-surface px-3 py-1.5 text-left font-medium">
                  <span className="mr-2 text-xs text-muted">{row + 1}</span>{s.full_name}
                </th>
                {assessments.map((a, col) => {
                  const k = key(a.id, s.id);
                  const v = values[k] ?? "";
                  const changed = (initial[k] !== undefined ? String(Number(initial[k])) : "") !== v;
                  const bad = invalid.some((d) => d.assessment === a.id && d.student === s.id);
                  return (
                    <td key={a.id} className="border-l border-line p-0.5 text-center">
                      <input
                        inputMode="decimal" value={v} aria-label={`${s.full_name} — ${a.title}`}
                        data-cell={`${row}:${col}`}
                        onChange={(e) => { setResult(null); setValues((x) => ({ ...x, [k]: e.target.value.trim().slice(0, 5) })); }}
                        onKeyDown={(e) => {
                          const move = { ArrowDown: [1, 0], Enter: [1, 0], ArrowUp: [-1, 0], ArrowRight: [0, 1], ArrowLeft: [0, -1] }[e.key];
                          if (!move || (e.key.startsWith("Arrow") && e.key !== "ArrowUp" && e.key !== "ArrowDown" && (e.currentTarget.selectionStart ?? 0) !== (e.key === "ArrowLeft" ? 0 : v.length))) return;
                          e.preventDefault();
                          (document.querySelector(`[data-cell="${row + move[0]}:${col + move[1]}"]`) as HTMLInputElement | null)?.focus();
                        }}
                        className={cn("h-9 w-full rounded-md bg-transparent text-center font-semibold tabular-nums outline-none focus:bg-primary-soft focus:ring-2 focus:ring-primary",
                          changed && "bg-warning-soft", bad && "bg-danger-soft text-danger-ink")}
                      />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {invalid.length > 0 && <Alert tone="danger">{t("invalid", { n: invalid.length })}</Alert>}
      {confirmClear && (
        <Alert tone="warning"><span className="flex flex-wrap items-center gap-3"><AlertTriangle className="size-4" />{t("confirmClear", { n: clearing })}
          <Button size="sm" variant="danger" onClick={save}>{t("confirm")}</Button>
          <Button size="sm" variant="secondary" onClick={() => setConfirmClear(false)}>{t("cancel")}</Button></span></Alert>
      )}
      {result && <Alert tone={result.tone}>{result.text}</Alert>}
      <div className="flex items-center gap-3">
        <Button onClick={save} disabled={pending || dirty.length === 0 || invalid.length > 0}>
          {pending ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}{t("save", { n: dirty.length })}
        </Button>
        {dirty.length === 0 && !pending && <span className="flex items-center gap-1 text-sm text-muted"><Check className="size-4" />{t("upToDate")}</span>}
        <span className="text-xs text-muted">{t("keyboardHint")}</span>
      </div>
    </div>
  );
}
