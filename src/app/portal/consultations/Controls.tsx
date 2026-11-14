"use client";
import { useActionState, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Loader2 } from "lucide-react";
import { Alert, Button, Field, Input, Select } from "@/components/ui";
import { book, cancelBooking, cancelSlot, createSlot, type ConsultState } from "./actions";

export function BookButton({ slotId, booked, full }: { slotId: string; booked: boolean; full: boolean }) {
  const t = useTranslations("consultations");
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <div className="flex flex-col items-end gap-1">
      {booked
        ? <Button size="sm" variant="secondary" disabled={pending} onClick={() => start(async () => { const r = await cancelBooking(slotId); setMsg(r.error ? t(`error.${r.error}`) : null); })}>{pending && <Loader2 className="size-3.5 animate-spin" />}{t("cancel")}</Button>
        : <Button size="sm" disabled={pending || full} onClick={() => start(async () => { const r = await book(slotId); setMsg(r.error ? t(`error.${r.error}`) : null); })}>{pending && <Loader2 className="size-3.5 animate-spin" />}{full ? t("full") : t("book")}</Button>}
      {msg && <span role="alert" className="text-xs text-danger-ink">{msg}</span>}
    </div>
  );
}

export function CancelSlotButton({ slotId }: { slotId: string }) {
  const t = useTranslations("consultations");
  const [confirm, setConfirm] = useState(false);
  const [pending, start] = useTransition();
  if (!confirm) return <Button size="sm" variant="ghost" onClick={() => setConfirm(true)}>{t("cancelSession")}</Button>;
  return <span className="flex gap-1"><Button size="sm" variant="danger" disabled={pending} onClick={() => start(() => cancelSlot(slotId))}>{t("confirmCancel")}</Button><Button size="sm" variant="ghost" onClick={() => setConfirm(false)}>{t("keep")}</Button></span>;
}

export function SlotForm({ subjects, today }: { subjects: { id: string; label: string }[]; today: string }) {
  const t = useTranslations("consultations");
  const [state, action, pending] = useActionState<ConsultState, FormData>(createSlot, {});
  return (
    <form action={action} className="space-y-3">
      {state.ok && <Alert tone="success">{t("created")}</Alert>}
      {state.error && <Alert tone="danger">{t(`error.${state.error}`)}</Alert>}
      <div className="grid grid-cols-3 gap-2">
        <Field label={t("date")} htmlFor="s-d"><Input id="s-d" name="date" type="date" min={today} defaultValue={today} required /></Field>
        <Field label={t("start")} htmlFor="s-s"><Input id="s-s" name="start" type="time" defaultValue="14:00" required /></Field>
        <Field label={t("end")} htmlFor="s-e"><Input id="s-e" name="end" type="time" defaultValue="14:45" required /></Field>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Field label={t("subject")} htmlFor="s-sub"><Select id="s-sub" name="subjectId" defaultValue=""><option value="">—</option>{subjects.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</Select></Field>
        <Field label={t("capacity")} htmlFor="s-c"><Input id="s-c" name="capacity" type="number" min={1} max={40} defaultValue={4} required /></Field>
      </div>
      <Field label={t("location")} htmlFor="s-l"><Input id="s-l" name="location" maxLength={120} /></Field>
      <Field label={t("grades")} hint={t("gradesHint")} htmlFor="s-g"><Input id="s-g" name="grades" maxLength={40} placeholder="5, 6" /></Field>
      <Field label={t("description")} htmlFor="s-desc"><Input id="s-desc" name="description" maxLength={500} /></Field>
      <Button disabled={pending}>{t("publish")}</Button>
    </form>
  );
}
