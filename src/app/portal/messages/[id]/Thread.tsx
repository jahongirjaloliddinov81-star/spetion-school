"use client";
import { useActionState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Send } from "lucide-react";
import { Button, Textarea } from "@/components/ui";
import { getBrowserClient } from "@/lib/supabase/client";
import { sendMessage, type MsgState } from "../actions";

/** Reply box + live updates (Supabase Realtime) for one conversation. */
export function Reply({ conversationId }: { conversationId: string }) {
  const t = useTranslations("messages");
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const [, action, pending] = useActionState<MsgState, FormData>(async (p, f) => { const r = await sendMessage(p, f); if (!r.error) { form.current?.reset(); router.refresh(); } return r; }, {});
  useEffect(() => {
    const sb = getBrowserClient();
    const ch = sb.channel(`conv:${conversationId}`).on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter: `conversation_id=eq.${conversationId}` }, () => router.refresh()).subscribe();
    window.scrollTo({ top: document.body.scrollHeight });
    return () => { void sb.removeChannel(ch); };
  }, [conversationId, router]);
  return (
    <form ref={form} action={action} className="glass sticky bottom-20 flex items-end gap-2 rounded-[var(--radius)] border border-line p-2 lg:bottom-4">
      <input type="hidden" name="conversationId" value={conversationId} />
      <Textarea name="body" required maxLength={5000} placeholder={t("typeMessage")} aria-label={t("message")} className="min-h-12 flex-1"
        onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) form.current?.requestSubmit(); }} />
      <Button disabled={pending} aria-label={t("send")}><Send className="size-4" /></Button>
    </form>
  );
}
