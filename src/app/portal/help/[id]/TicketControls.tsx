"use client";
import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Alert, Button, Select, Textarea } from "@/components/ui";
import { replyTicket, updateTicket, type HelpState } from "../actions";

const STATUSES = ["submitted", "under_review", "assigned", "in_progress", "waiting_for_student", "resolved", "closed"];

export function ReplyForm({ ticketId, staff }: { ticketId: string; staff: boolean }) {
  const t = useTranslations("help");
  const [state, action, pending] = useActionState<HelpState, FormData>(async (p, f) => {
    const r = await replyTicket(p, f);
    if (r.ok) (document.getElementById("reply-body") as HTMLTextAreaElement | null)?.form?.reset();
    return r;
  }, {});
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="ticketId" value={ticketId} />
      <Textarea id="reply-body" name="body" required maxLength={5000} placeholder={t("replyPlaceholder")} aria-label={t("reply")} />
      {state.error && <Alert tone="danger">{t("error")}</Alert>}
      <div className="flex flex-wrap items-center gap-3">
        <Button disabled={pending}>{t("reply")}</Button>
        {staff && <label className="flex items-center gap-2 text-sm text-muted"><input type="checkbox" name="internal" className="size-4" />{t("internalNote")}</label>}
      </div>
    </form>
  );
}

export function StatusForm({ ticketId, status, assignedToMe, requesterOnly }: { ticketId: string; status: string; assignedToMe: boolean; requesterOnly: boolean }) {
  const t = useTranslations();
  const [state, action, pending] = useActionState<HelpState, FormData>(updateTicket, {});
  if (requesterOnly) {
    if (status === "closed") return null;
    return (
      <form action={action}><input type="hidden" name="ticketId" value={ticketId} /><input type="hidden" name="status" value="closed" />
        <Button variant="secondary" size="sm" disabled={pending}>{t("help.closeMine")}</Button></form>
    );
  }
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="ticketId" value={ticketId} />
      <Select name="status" defaultValue={status} aria-label={t("help.status")}>
        {STATUSES.map((s) => <option key={s} value={s}>{t(`ticketStatus.${s}`)}</option>)}
      </Select>
      {!assignedToMe && <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="assignToMe" className="size-4" />{t("help.assignToMe")}</label>}
      {state.error && <Alert tone="danger">{t("help.error")}</Alert>}
      {state.ok && <Alert tone="success">{t("common.saved")}</Alert>}
      <Button size="sm" disabled={pending}>{t("common.save")}</Button>
    </form>
  );
}
