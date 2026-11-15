"use client";
import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Loader2, Save, Trash2 } from "lucide-react";
import { Alert, Button } from "@/components/ui";
import { cn } from "@/lib/cn";
import { saveTimetable, type TTResult } from "./actions";

type Cell = { subjectId: string; teacherId: string; room: string };
export function Grid({ classId, periods, days, initial, subjects, teachers }: {
  classId: string; periods: { period: number; label: string }[]; days: { n: number; label: string }[];
  initial: Record<string, Cell>; subjects: { id: string; label: string }[]; teachers: { id: string; label: string }[];
}) {
  const t = useTranslations("ttEditor");
  const [cells, setCells] = useState<Record<string, Cell>>(initial);
  const [res, setRes] = useState<TTResult | null>(null);
  const [pending, start] = useTransition();
  const set = (k: string, patch: Partial<Cell>) => { setRes(null); setCells((c) => ({ ...c, [k]: { ...(c[k] ?? { subjectId: "", teacherId: "", room: "" }), ...patch } })); };
  const sel = "h-8 w-full rounded-md border border-line bg-surface px-1 text-xs";
  const conflicts = new Set(res?.conflicts ?? []);
  return (
    <div className="space-y-3">
      <div className="overflow-x-auto rounded-[var(--radius)] border border-line bg-surface">
        <table className="w-full min-w-[60rem] border-collapse text-sm">
          <thead><tr className="bg-surface-2"><th className="w-24 px-2 py-2 text-left text-xs text-muted">{t("period")}</th>{days.map((d) => <th key={d.n} className="px-2 py-2 text-left text-xs font-semibold capitalize">{d.label}</th>)}</tr></thead>
          <tbody>{periods.map((p) => (
            <tr key={p.period} className="border-t border-line align-top">
              <th className="px-2 py-2 text-left text-xs font-medium text-muted">{p.period}<span className="block font-normal">{p.label}</span></th>
              {days.map((d) => {
                const k = `${d.n}:${p.period}`; const c = cells[k] ?? { subjectId: "", teacherId: "", room: "" };
                return (
                  <td key={k} className={cn("space-y-1 border-l border-line p-1.5", conflicts.has(k) && "bg-danger-soft")}>
                    <div className="flex gap-1">
                      <select className={sel} value={c.subjectId} onChange={(e) => set(k, { subjectId: e.target.value })} aria-label={`${d.label} ${p.period} ${t("subject")}`}><option value="">—</option>{subjects.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select>
                      {c.subjectId && <button type="button" onClick={() => set(k, { subjectId: "", teacherId: "", room: "" })} title={t("removeLesson")} aria-label={`${t("removeLesson")}: ${d.label} ${p.period}`}
                        className="grid size-8 shrink-0 place-items-center rounded-md text-muted hover:bg-danger-soft hover:text-danger-ink"><Trash2 className="size-3.5" /></button>}
                    </div>
                    {c.subjectId && <>
                      <select className={sel} value={c.teacherId} onChange={(e) => set(k, { teacherId: e.target.value })} aria-label={`${d.label} ${p.period} ${t("teacher")}`}><option value="">{t("chooseTeacher")}</option>{teachers.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select>
                      <input className={sel} value={c.room} maxLength={20} placeholder={t("room")} onChange={(e) => set(k, { room: e.target.value })} aria-label={`${d.label} ${p.period} ${t("room")}`} />
                    </>}
                  </td>
                );
              })}
            </tr>
          ))}</tbody>
        </table>
      </div>
      {res?.error === "conflict" && <Alert tone="danger">{t("conflict", { n: res.conflicts?.length ?? 0 })}</Alert>}
      {res?.error && res.error !== "conflict" && <Alert tone="danger">{t("error")}</Alert>}
      {res?.ok && <Alert tone="success">{t("saved", { n: res.changed ?? 0 })}</Alert>}
      <div className="flex items-center gap-3">
        <Button disabled={pending || Object.values(cells).some((c) => c.subjectId && !c.teacherId)} onClick={() => start(async () => {
          const list = days.flatMap((d) => periods.map((p) => { const c = cells[`${d.n}:${p.period}`] ?? { subjectId: "", teacherId: "", room: "" }; return { weekday: d.n, period: p.period, ...c }; }));
          setRes(await saveTimetable(classId, list));
        })}>{pending ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}{t("save")}</Button>
        <span className="text-xs text-muted">{t("removeHint")} {t("historyNote")}</span>
      </div>
    </div>
  );
}
