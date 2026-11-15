import { getTranslations } from "next-intl/server";
import { Bot, MessageSquare, ThumbsDown, ThumbsUp } from "lucide-react";
import { Badge, Card, CardHeader, PageHeader, StatCard } from "@/components/ui";
import { AI_HOURLY_LIMIT } from "@/lib/ai";
import { aiStatus } from "@/lib/ai-provider";
import { requireSession } from "@/lib/session";
import { TestButton } from "./TestButton";

export const metadata = { title: "AI settings" };

/** Administrator view of the AI assistant: connection, models, limits, use and feedback (no message contents). */
export default async function AiAdmin() {
  const t = await getTranslations("aiAdmin");
  const s = await requireSession(["admin"]);
  const ai = await aiStatus();
  const since = new Date(Date.now() - 7 * 864e5).toISOString();
  const [{ data: usage }, { data: feedback }, { count: docs }] = await Promise.all([
    s.supabase.rpc("ai_usage_summary", { p_since: since }),
    s.supabase.from("ai_feedback").select("helpful").gte("created_at", since),
    s.supabase.from("ai_documents").select("id", { count: "exact", head: true }).eq("status", "approved"),
  ]);
  const u = (usage ?? [{}])[0] as { questions?: number; answers?: number; users?: number } | undefined;
  const fb = (feedback ?? []) as { helpful: boolean }[];
  const up = fb.filter((f) => f.helpful).length;
  return (
    <div>
      <PageHeader title={t("title")} subtitle={t("subtitle")} />
      <div className="mb-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard icon={MessageSquare} label={t("questions7")} value={u?.questions ?? 0} hint={t("usersN", { n: u?.users ?? 0 })} />
        <StatCard icon={Bot} label={t("answers7")} value={u?.answers ?? 0} />
        <StatCard icon={ThumbsUp} label={t("helpful")} value={up} tone="success" />
        <StatCard icon={ThumbsDown} label={t("notHelpful")} value={fb.length - up} tone="warning" />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title={t("connection")} />
          <p className="mb-3 text-sm">
            {ai.provider === "none" ? <Badge tone="warning">{t("provider.none")}</Badge>
              : <Badge tone="success">{t(`provider.${ai.provider}`)}</Badge>}
          </p>
          <dl className="mb-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
            <dt className="text-muted">{t("studentModel")}</dt><dd className="font-mono">{ai.model}</dd>
            <dt className="text-muted">{t("teacherModel")}</dt><dd className="font-mono">{ai.teacherModel}</dd>
            <dt className="text-muted">{t("limit")}</dt><dd>{t("limitValue", { n: AI_HOURLY_LIMIT })}</dd>
            <dt className="text-muted">{t("sources")}</dt><dd>{t("sourcesValue", { n: docs ?? 0 })}</dd>
          </dl>
          <div className="flex flex-wrap gap-4">
            <div><p className="mb-1 text-xs text-muted">{t("studentModel")}</p><TestButton purpose="learn" /></div>
            <div><p className="mb-1 text-xs text-muted">{t("teacherModel")}</p><TestButton purpose="teacher" /></div>
          </div>
        </Card>
        <Card>
          <CardHeader title={t("howTitle")} />
          <ul className="list-disc space-y-1.5 pl-5 text-sm text-muted">
            {(["how1", "how2", "how3", "how4", "how5"] as const).map((k) => <li key={k}>{t(k)}</li>)}
          </ul>
        </Card>
      </div>
    </div>
  );
}
