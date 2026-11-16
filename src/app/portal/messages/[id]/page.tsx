import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { Check, CheckCheck, FileText } from "lucide-react";
import { Alert, Avatar, PageHeader } from "@/components/ui";
import { fmtDateTime } from "@/lib/format";
import { requireSession } from "@/lib/session";
import { cn } from "@/lib/cn";
import { Reply } from "./Thread";

export const metadata = { title: "Messages" };

export default async function ConversationPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ attach?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const t = await getTranslations();
  const locale = await getLocale();
  const s = await requireSession();
  const { data: conv } = await s.supabase.from("conversations").select("id, subject, conversation_members(user_id, last_read_at, profile:profiles(full_name, role))").eq("id", id).maybeSingle();
  if (!conv) notFound();
  const c = conv as unknown as { subject: string; conversation_members: { user_id: string; last_read_at: string | null; profile: { full_name: string; role: string } }[] };
  const isMember = c.conversation_members.some((m) => m.user_id === s.profile.id);
  if (isMember) await s.supabase.from("conversation_members").update({ last_read_at: new Date().toISOString() }).eq("conversation_id", id).eq("user_id", s.profile.id);
  else {
    // Safeguarding review: record who opened the conversation before showing any message.
    const { error } = await s.supabase.rpc("log_conversation_review", { p_conv: id });
    if (error) notFound();
  }
  const { data } = await s.supabase.from("messages").select("id, body, created_at, author_id").eq("conversation_id", id).order("created_at");
  const msgs = (data ?? []) as { id: string; body: string; created_at: string; author_id: string }[];
  // attachments: short-lived links, created only for files this user may open (storage rules)
  const { data: att } = await s.supabase.from("message_attachments").select("message_id, storage_path, file_name, mime_type").eq("conversation_id", id);
  const files = (att ?? []) as { message_id: string; storage_path: string; file_name: string; mime_type: string }[];
  const { data: signed } = files.length ? await s.supabase.storage.from("message-files").createSignedUrls(files.map((f) => f.storage_path), 1800) : { data: [] };
  const url = new Map((signed ?? []).flatMap((x) => (x.path && x.signedUrl ? [[x.path, x.signedUrl] as const] : [])));
  const filesOf = (mid: string) => files.filter((f) => f.message_id === mid && url.has(f.storage_path));
  const nameOf = (uid: string) => c.conversation_members.find((m) => m.user_id === uid)?.profile.full_name ?? "";
  const others = c.conversation_members.filter((m) => m.user_id !== s.profile.id);
  const readBy = (at: string) => others.every((o) => o.last_read_at && o.last_read_at >= at);
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={c.subject} subtitle={others.map((o) => `${o.profile.full_name} (${t(`roles.${o.profile.role}`)})`).join(", ")} />
      {sp.attach === "failed" && <div className="mb-3"><Alert tone="danger">{t("messages.error.attach")}</Alert></div>}
      {!isMember && <p className="mb-3 rounded-lg bg-warning-soft px-3 py-2 text-sm text-warning-ink">{t("messages.reviewMode")}</p>}
      <ol className="mb-4 space-y-3">
        {msgs.map((m) => {
          const mine = m.author_id === s.profile.id;
          return (
            <li key={m.id} className={cn("flex gap-2", mine && "flex-row-reverse")}>
              <Avatar name={nameOf(m.author_id)} className="size-8" />
              <div className={cn("max-w-[80%] rounded-2xl px-4 py-2.5 text-sm", mine ? "bg-primary-fill text-on-primary" : "border border-line bg-surface")}>
                <p className="whitespace-pre-wrap">{m.body}</p>
                {filesOf(m.id).length > 0 && (
                  <ul className="mt-2 space-y-1.5">
                    {filesOf(m.id).map((f) => (
                      <li key={f.storage_path}>
                        {f.mime_type.startsWith("image/")
                          // eslint-disable-next-line @next/next/no-img-element -- short-lived private link
                          ? <a href={url.get(f.storage_path)} target="_blank" rel="noreferrer"><img src={url.get(f.storage_path)} alt={f.file_name} className="max-h-48 rounded-lg" /></a>
                          : <a href={url.get(f.storage_path)} target="_blank" rel="noreferrer" className={cn("inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs underline", mine ? "bg-white/15" : "bg-surface-2")}><FileText className="size-4" />{f.file_name}</a>}
                      </li>
                    ))}
                  </ul>
                )}
                <p className={cn("mt-1 flex items-center gap-1 text-[0.7rem]", mine ? "justify-end text-on-primary/80" : "text-muted")}>
                  {fmtDateTime(m.created_at, locale)}
                  {mine && (readBy(m.created_at) ? <CheckCheck className="size-3.5" aria-label={t("messages.read")} /> : <Check className="size-3.5" aria-label={t("messages.sent")} />)}
                </p>
              </div>
            </li>
          );
        })}
      </ol>
      {isMember && <Reply conversationId={id} />}
    </div>
  );
}
