import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { Plus } from "lucide-react";
import { Card, LinkButton, PageHeader } from "@/components/ui";
import { fmtDate } from "@/lib/format";
import { aiStatus } from "@/lib/ai-provider";
import { requireSession } from "@/lib/session";
import { cn } from "@/lib/cn";
import { Chat, type Msg } from "./Chat";

export const metadata = { title: "AI assistant" };

export default async function AssistantPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const t = await getTranslations("assistant");
  const locale = await getLocale();
  const s = await requireSession();
  const ai = await aiStatus();
  const staff = ["teacher", "director", "admin"].includes(s.profile.role);
  const mode = staff && sp.mode !== "learn" ? "teacher" : "learn";
  const { data: convs } = await s.supabase.from("ai_conversations").select("id, title, created_at, mode").order("created_at", { ascending: false }).limit(30);
  const list = (convs ?? []) as { id: string; title: string; created_at: string; mode: string }[];
  const current = list.find((c) => c.id === sp.c);
  const { data: msgs } = current ? await s.supabase.from("ai_messages").select("id, role, content, sources").eq("conversation_id", current.id).order("created_at") : { data: [] };
  return (
    <div>
      <PageHeader title={t("title")} subtitle={mode === "teacher" ? t("teacherSubtitle") : t("subtitle")}
        actions={<LinkButton href={`/portal/assistant${staff ? `?mode=${mode}` : ""}`} variant="secondary"><Plus className="size-4" />{t("newChat")}</LinkButton>} />
      <div className="grid gap-4 lg:grid-cols-[16rem_1fr]">
        <Card className="h-fit !p-2">
          <p className="px-2 py-1 text-xs font-semibold uppercase text-muted">{t("history")}</p>
          <ul className="max-h-[60vh] overflow-y-auto">{list.map((c) => (
            <li key={c.id}><Link href={`/portal/assistant?c=${c.id}${c.mode === "teacher" ? "&mode=teacher" : "&mode=learn"}`} className={cn("block rounded-lg px-2 py-1.5 text-sm hover:bg-surface-2", c.id === current?.id && "bg-primary-soft text-primary")}>
              <span className="block truncate">{c.title || "…"}</span><span className="text-xs text-muted">{fmtDate(c.created_at, locale)}</span></Link></li>
          ))}{list.length === 0 && <li className="px-2 py-2 text-xs text-muted">{t("noHistory")}</li>}</ul>
          {staff && <div className="mt-2 flex gap-1 border-t border-line p-1 pt-2">
            {(["teacher", "learn"] as const).map((m) => <Link key={m} href={`/portal/assistant?mode=${m}`} className={cn("flex-1 rounded-lg px-2 py-1 text-center text-xs font-medium", mode === m ? "bg-primary-soft text-primary" : "text-muted hover:bg-surface-2")}>{t(`mode.${m}`)}</Link>)}
          </div>}
        </Card>
        <Chat key={current?.id ?? `new-${mode}`} conversationId={current?.id} mode={(current?.mode as "learn" | "teacher") ?? mode} configured={ai.provider !== "none"}
          initial={((msgs ?? []) as Msg[])} />
      </div>
    </div>
  );
}
