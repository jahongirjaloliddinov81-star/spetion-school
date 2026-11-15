"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import { Bot, BookMarked, Loader2, Send, Sparkles, ThumbsDown, ThumbsUp } from "lucide-react";
import { Alert, Button, Textarea } from "@/components/ui";
import { cn } from "@/lib/cn";
import { giveFeedback } from "./actions";

export interface Msg { id?: string; role: "user" | "assistant"; content: string; sources?: { kind: string; id: string; title: string }[]; guide?: { href: string; key: string }[] }

export function Chat({ conversationId: initialId, initial, mode, configured }: { conversationId?: string; initial: Msg[]; mode: "learn" | "teacher"; configured: boolean }) {
  const t = useTranslations("assistant");
  const tn = useTranslations("nav");
  const [conv, setConv] = useState(initialId);
  const [msgs, setMsgs] = useState<Msg[]>(initial);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [msgs, busy]);

  const quick = mode === "teacher" ? ["q.questions", "q.worksheet", "q.lesson", "q.rubric"] : ["q.explain", "q.practice", "q.plan", "q.check"];
  async function send(message: string) {
    if (!message.trim() || busy) return;
    setError(null); setBusy(true); setText("");
    setMsgs((m) => [...m, { role: "user", content: message }]);
    try {
      const res = await fetch("/api/assistant", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ conversationId: conv, message, mode }) });
      const j = await res.json();
      if (!res.ok) { setError(t(`error.${j.error === "limit" ? "limit" : j.error === "provider" ? "provider" : "generic"}`)); if (j.conversationId) setConv(j.conversationId); return; }
      if (!conv) { setConv(j.conversationId); window.history.replaceState(null, "", `/portal/assistant?c=${j.conversationId}${mode === "teacher" ? "&mode=teacher" : ""}`); }
      setMsgs((m) => [...m, { role: "assistant", content: j.answer || "", sources: j.sources, guide: j.guide }]);
    } catch { setError(t("error.generic")); } finally { setBusy(false); }
  }

  return (
    <div className="flex min-h-[60vh] flex-col">
      {!configured && <div className="mb-3"><Alert tone="warning">{t("notConfigured")}</Alert></div>}
      <div className="flex-1 space-y-4">
        {msgs.length === 0 && (
          <div className="card text-center">
            <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-gradient-to-br from-primary to-navy text-white"><Sparkles className="size-6" /></span>
            <p className="mt-3 font-semibold">{mode === "teacher" ? t("teacherHello") : t("hello")}</p>
            <p className="mx-auto mt-1 max-w-md text-sm text-muted">{t("scope")}</p>
          </div>
        )}
        {msgs.map((m, i) => (
          <div key={i} className={cn("flex gap-3", m.role === "user" && "flex-row-reverse")}>
            {m.role === "assistant" && <span className="grid size-8 shrink-0 place-items-center rounded-full bg-primary-soft text-primary"><Bot className="size-4" /></span>}
            <div className={cn("max-w-[85%] rounded-2xl px-4 py-3 text-sm", m.role === "user" ? "bg-primary-fill text-on-primary" : "border border-line bg-surface")}>
              {m.role === "user" ? <p className="whitespace-pre-wrap">{m.content}</p> : (
                <>
                  {m.content && <div className="prose-spetion !text-sm"><ReactMarkdown remarkPlugins={[remarkGfm, remarkMath]} rehypePlugins={[rehypeKatex]}>{m.content}</ReactMarkdown></div>}
                  {!!m.sources?.length && (
                    <div className="mt-3 border-t border-line pt-2"><p className="text-xs font-semibold text-muted">{m.content ? t("sources") : t("relatedMaterials")}</p>
                      <ul className="mt-1 space-y-1">{m.sources.map((s, j) => (
                        <li key={s.id}>{s.kind === "note" ? <Link href={`/portal/study-notes/${s.id}`} className="inline-flex items-center gap-1 text-xs text-primary hover:underline"><BookMarked className="size-3.5" />[{j + 1}] {s.title}</Link>
                          : s.kind === "doc" ? <Link href={`/portal/assistant/documents/${s.id}`} className="text-xs text-primary hover:underline">[{j + 1}] {s.title}</Link>
                          : <Link href="/portal/faq" className="text-xs text-primary hover:underline">[{j + 1}] {s.title}</Link>}</li>
                      ))}</ul></div>
                  )}
                  {!!m.guide?.length && (
                    <div className="mt-3 flex flex-wrap gap-2">{m.guide.map((g) => <Link key={g.href} href={g.href} className="rounded-full border border-line px-3 py-1 text-xs font-medium hover:border-primary hover:text-primary">{t("open")}: {tn(g.key)}</Link>)}</div>
                  )}
                  {!m.content && !m.sources?.length && !m.guide?.length && <p className="text-muted">{t("noAnswer")}</p>}
                  {m.content && m.id && <FeedbackButtons id={m.id} />}
                </>
              )}
            </div>
          </div>
        ))}
        {busy && <div className="flex items-center gap-2 text-sm text-muted"><Loader2 className="size-4 animate-spin" />{t("thinking")}</div>}
        {error && <Alert tone="danger">{error}</Alert>}
        <div ref={end} />
      </div>
      <div className="mt-4 flex flex-wrap gap-2">{quick.map((q) => <button key={q} type="button" onClick={() => setText(t(q))} className="rounded-full border border-line bg-surface px-3 py-1.5 text-xs font-medium hover:border-primary">{t(q)}</button>)}</div>
      <form onSubmit={(e) => { e.preventDefault(); void send(text); }} className="glass sticky bottom-20 mt-3 flex items-end gap-2 rounded-[var(--radius)] border border-line p-2 lg:bottom-4">
        <Textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={4000} placeholder={t("placeholder")} aria-label={t("placeholder")} className="min-h-12 flex-1"
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(text); } }} />
        <Button disabled={busy || !text.trim()} aria-label={t("send")}><Send className="size-4" /></Button>
      </form>
      <p className="mt-2 text-center text-xs text-muted">{t("disclaimer")}</p>
    </div>
  );
}

function FeedbackButtons({ id }: { id: string }) {
  const t = useTranslations("assistant");
  const [v, setV] = useState<boolean | null>(null);
  return (
    <div className="mt-2 flex items-center gap-1 text-muted">
      <button type="button" aria-label={t("helpful")} aria-pressed={v === true} onClick={() => { setV(true); void giveFeedback(id, true); }} className={cn("rounded p-1 hover:bg-surface-2", v === true && "text-success-ink")}><ThumbsUp className="size-3.5" /></button>
      <button type="button" aria-label={t("notHelpful")} aria-pressed={v === false} onClick={() => { setV(false); void giveFeedback(id, false); }} className={cn("rounded p-1 hover:bg-surface-2", v === false && "text-danger-ink")}><ThumbsDown className="size-3.5" /></button>
    </div>
  );
}
