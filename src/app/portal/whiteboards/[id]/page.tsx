import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { Card, CardHeader, PageHeader, Button } from "@/components/ui";
import { className, fmtDateTime, pick } from "@/lib/format";
import { requireSession } from "@/lib/session";
import type { L10n } from "@/lib/types";
import type { BoardData } from "@/components/whiteboard/Board";
import { BoardClient, NoteBox } from "../BoardClient";
import { restoreVersion, setShared } from "../actions";

export const metadata = { title: "Whiteboard" };

export default async function BoardPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const t = await getTranslations();
  const locale = await getLocale();
  const s = await requireSession();
  const { data } = await s.supabase.from("whiteboards").select("id, title, topic, owner_id, is_shared, klass:classes(grade, letter), subject:subjects(name)").eq("id", id).maybeSingle();
  if (!data) notFound();
  const b = data as unknown as { id: string; title: string; topic: string | null; owner_id: string; is_shared: boolean; klass: { grade: number; letter: string } | null; subject: { name: L10n } | null };
  const owner = b.owner_id === s.profile.id;
  const [{ data: versions }, { data: note }] = await Promise.all([
    s.supabase.from("whiteboard_versions").select("version, data, created_at").eq("board_id", id).order("version", { ascending: false }).limit(10),
    s.supabase.from("whiteboard_notes").select("body").eq("board_id", id).eq("user_id", s.profile.id).maybeSingle(),
  ]);
  const vs = (versions ?? []) as { version: number; data: BoardData; created_at: string }[];
  return (
    <div>
      <PageHeader title={b.title} subtitle={[b.klass && className(b.klass), b.subject && pick(b.subject.name, locale), b.topic].filter(Boolean).join(" · ")}
        actions={owner ? <form action={setShared.bind(null, id, !b.is_shared)}><Button bare className="h-10 rounded-[10px] border border-line bg-surface px-4 text-sm font-medium">{b.is_shared ? t("whiteboard.unshare") : t("whiteboard.share")}</Button></form> : undefined} />
      <BoardClient boardId={id} title={b.title} readOnly={!owner} data={vs[0]?.data ?? { pages: [{ bg: "grid", items: [] }] }} />
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <Card><CardHeader title={t("whiteboard.myNotes")} /><NoteBox boardId={id} initial={note?.body ?? ""} /></Card>
        {owner && <Card><CardHeader title={t("whiteboard.versions")} />
          <ul className="space-y-1 text-sm">{vs.map((v, i) => (
            <li key={v.version} className="flex items-center justify-between gap-2"><span>v{v.version} · {fmtDateTime(v.created_at, locale)}</span>
              {i > 0 && <form action={restoreVersion.bind(null, id, v.version)}><Button bare className="text-xs font-medium text-primary hover:underline">{t("whiteboard.restore")}</Button></form>}</li>
          ))}</ul></Card>}
      </div>
    </div>
  );
}
