"use client";
import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { CheckCheck, Loader2, Save } from "lucide-react";
import { Alert, Button } from "@/components/ui";
import { cn } from "@/lib/cn";
import type { AttendanceStatus } from "@/lib/types";
import { saveAttendance } from "../actions";

const STATUSES: AttendanceStatus[] = ["present", "absent", "late", "excused", "sick"];
const style: Record<AttendanceStatus, string> = {
  present: "bg-success text-white border-success", absent: "bg-danger text-white border-danger",
  late: "bg-warning text-white border-warning", excused: "bg-primary-fill text-on-primary border-primary-fill", sick: "bg-navy text-white border-navy",
};

export function AttendanceSheet({ entryId, date, students, initial }: { entryId: string; date: string; students: { id: string; full_name: string }[]; initial: Record<string, AttendanceStatus> }) {
  const t = useTranslations();
  const [marks, setMarks] = useState<Record<string, AttendanceStatus>>(initial);
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const missing = students.filter((s) => !marks[s.id]).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="secondary" onClick={() => setMarks(Object.fromEntries(students.map((s) => [s.id, marks[s.id] ?? "present"])))}>
          <CheckCheck className="size-4" />{t("teacher.markRestPresent")}
        </Button>
        <span className="text-sm text-muted">{t("teacher.unmarked", { n: missing })}</span>
      </div>
      <ul className="divide-y divide-line rounded-[var(--radius)] border border-line bg-surface">
        {students.map((s, i) => (
          <li key={s.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
            <span className="w-5 text-xs text-muted">{i + 1}</span>
            <span className="min-w-40 flex-1 font-medium">{s.full_name}</span>
            <div role="radiogroup" aria-label={s.full_name} className="flex flex-wrap gap-1">
              {STATUSES.map((st) => (
                <button key={st} type="button" role="radio" aria-checked={marks[s.id] === st}
                  onClick={() => { setMsg(null); setMarks((m) => ({ ...m, [s.id]: st })); }}
                  className={cn("h-8 rounded-full border px-3 text-xs font-medium transition-colors", marks[s.id] === st ? style[st] : "border-line hover:border-line-strong")}>
                  {t(`attendanceStatus.${st}`)}
                </button>
              ))}
            </div>
          </li>
        ))}
      </ul>
      {msg && <Alert tone={msg.ok ? "success" : "danger"}>{msg.text}</Alert>}
      <Button disabled={pending || missing > 0} onClick={() => start(async () => {
        const r = await saveAttendance(entryId, date, students.map((s) => ({ student_id: s.id, status: marks[s.id] })));
        setMsg(r.ok ? { ok: true, text: t("teacher.attendanceSaved", { n: r.count ?? 0 }) } : { ok: false, text: t(`gradebook.error.${r.error ?? "generic"}`) });
      })}>
        {pending ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}{t("teacher.saveAttendance")}
      </Button>
    </div>
  );
}
