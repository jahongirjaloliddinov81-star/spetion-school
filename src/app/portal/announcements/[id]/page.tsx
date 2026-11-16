import { notFound } from "next/navigation";
import { DeleteButton } from "@/components/ui/DeleteButton";
import { getLocale, getTranslations } from "next-intl/server";
import { Badge, Card } from "@/components/ui";
import { fmtDateTime } from "@/lib/format";
import { requireSession } from "@/lib/session";

export const metadata = { title: "Announcement" };

export default async function AnnouncementPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const t = await getTranslations();
  const locale = await getLocale();
  const s = await requireSession();
  const { data } = await s.supabase.from("announcements").select("title, body, audience, is_emergency, published_at, author_id, author:profiles(full_name)").eq("id", id).maybeSingle();
  if (!data) notFound();
  const a = data as unknown as { title: string; body: string; audience: string; is_emergency: boolean; published_at: string; author_id: string; author: { full_name: string } | null };
  const canDelete = a.author_id === s.profile.id || ["director", "admin"].includes(s.profile.role);
  return (
    <article className="mx-auto max-w-2xl">
      <Card className="!p-8">
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
          {a.is_emergency && <Badge tone="danger">{t("announcements.emergency")}</Badge>}<Badge>{t(`audience.${a.audience}`)}</Badge>{fmtDateTime(a.published_at, locale)}
          {canDelete && <DeleteButton kind="announcement" id={id} name={a.title} redirectTo="/portal/announcements" className="ml-auto" />}
        </div>
        <h1 className="mt-3 text-2xl font-bold">{a.title}</h1>
        <p className="mt-1 text-sm text-muted">{a.author?.full_name}</p>
        <div className="mt-6 whitespace-pre-wrap leading-relaxed">{a.body}</div>
      </Card>
    </article>
  );
}
