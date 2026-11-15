"use client";
import { useActionState, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Alert, Button, Field, Input, Select, Textarea } from "@/components/ui";
import { submitKeepingInput } from "@/lib/submit";
import { attachFiles, startConversation, type MsgState } from "../actions";
import { checkFiles, uploadAttachments } from "../attachments";
import { FilePicker } from "../FilePicker";

export function NewForm({ contacts, to }: { contacts: { id: string; label: string; group: string }[]; to?: string }) {
  const t = useTranslations("messages");
  const router = useRouter();
  const [files, setFiles] = useState<File[]>([]);
  const [state, action, pending] = useActionState<MsgState, FormData>(async (p, f) => {
    const bad = checkFiles(files);
    if (bad) return { error: bad };
    if (files.length) f.set("hasFiles", "1");
    const r = await startConversation(p, f);   // redirects when there are no files
    if (r.error || !r.conversationId || !r.messageId) return r;
    const up = await uploadAttachments(r.conversationId, files);
    const saved = up ? await attachFiles(r.conversationId, r.messageId, up) : { error: "attach" };
    router.push(`/portal/messages/${r.conversationId}${saved.error ? "?attach=failed" : ""}`);
    return {};
  }, {});
  const groups = [...new Set(contacts.map((c) => c.group))];
  return (
    <form onSubmit={submitKeepingInput(action)} className="card max-w-2xl space-y-4">
      {state.error && <Alert tone="danger">{t(`error.${["notAllowed", "rate", "tooMany", "tooBig", "type"].includes(state.error) ? state.error : "generic"}`)}</Alert>}
      <Field label={t("to")} htmlFor="m-to">
        <Select id="m-to" name="recipient" required defaultValue={to ?? ""}>
          <option value="" disabled>{t("choose")}</option>
          {groups.map((g) => <optgroup key={g} label={g}>{contacts.filter((c) => c.group === g).map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</optgroup>)}
        </Select>
      </Field>
      <Field label={t("subject")} htmlFor="m-s"><Input id="m-s" name="subject" required maxLength={200} /></Field>
      <Field label={t("message")} htmlFor="m-b"><Textarea id="m-b" name="body" required maxLength={5000} rows={6} /></Field>
      <FilePicker files={files} onChange={setFiles} />
      <p className="text-xs text-muted">{t("attachHint")}</p>
      <Button disabled={pending}>{t("send")}</Button>
    </form>
  );
}
