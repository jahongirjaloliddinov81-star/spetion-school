"use client";
import { useActionState, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Send } from "lucide-react";
import { Alert, Button, Textarea } from "@/components/ui";
import { submitKeepingInput } from "@/lib/submit";
import { getBrowserClient } from "@/lib/supabase/client";
import { attachFiles, sendMessage, type MsgState } from "../actions";
import { checkFiles, uploadAttachments } from "../attachments";
import { FilePicker } from "../FilePicker";

/** Reply box + live updates (Supabase Realtime) for one conversation. */
export function Reply({ conversationId }: { conversationId: string }) {
  const t = useTranslations("messages");
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [state, action, pending] = useActionState<MsgState, FormData>(async (p, f) => {
    const bad = checkFiles(files);
    if (bad) return { error: bad };
    const r = await sendMessage(p, f);
    if (r.error) return r;
    if (files.length && r.messageId) {
      const up = await uploadAttachments(conversationId, files);
      const saved = up ? await attachFiles(conversationId, r.messageId, up) : { error: "attach" };
      if (saved.error) { router.refresh(); return { error: "attach" }; }
    }
    setFiles([]);
    form.current?.reset();
    router.refresh();
    return {};
  }, {});
  useEffect(() => {
    const sb = getBrowserClient();
    const ch = sb.channel(`conv:${conversationId}`).on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter: `conversation_id=eq.${conversationId}` }, () => router.refresh()).subscribe();
    window.scrollTo({ top: document.body.scrollHeight });
    return () => { void sb.removeChannel(ch); };
  }, [conversationId, router]);
  return (
    <form ref={form} onSubmit={submitKeepingInput(action)} className="glass sticky bottom-20 space-y-2 rounded-[var(--radius)] border border-line p-2 lg:bottom-4">
      {state.error && <Alert tone="danger">{t(`error.${["rate", "attach", "tooMany", "tooBig", "type"].includes(state.error) ? state.error : "generic"}`)}</Alert>}
      <input type="hidden" name="conversationId" value={conversationId} />
      <div className="flex items-end gap-2">
        <Textarea name="body" required maxLength={5000} placeholder={t("typeMessage")} aria-label={t("message")} className="min-h-12 flex-1"
          onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) form.current?.requestSubmit(); }} />
        <Button disabled={pending} aria-label={t("send")}><Send className="size-4" /></Button>
      </div>
      <FilePicker files={files} onChange={setFiles} />
    </form>
  );
}
