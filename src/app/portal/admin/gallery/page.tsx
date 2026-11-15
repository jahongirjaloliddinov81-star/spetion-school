import { getLocale, getTranslations } from "next-intl/server";
import { Images, PlayCircle, Trash2 } from "lucide-react";
import { Badge, Button, Card, CardHeader, EmptyState, PageHeader } from "@/components/ui";
import { fmtDate, pick } from "@/lib/format";
import { requireSession } from "@/lib/session";
import type { L10n } from "@/lib/types";
import { AddItem } from "./AddItem";
import { confirmConsent, deleteGalleryItem, setPublished } from "./actions";

export const metadata = { title: "Gallery" };

export default async function GalleryAdmin() {
  const t = await getTranslations();
  const locale = await getLocale();
  const s = await requireSession(["admin", "director"]);
  const { data } = await s.supabase.from("gallery_items").select("id, kind, storage_path, video_url, caption, taken_on, shows_students, consent_confirmed, is_published, created_at").order("created_at", { ascending: false }).limit(100);
  const items = (data ?? []) as { id: string; kind: string; storage_path: string | null; video_url: string | null; caption: L10n; taken_on: string | null; shows_students: boolean; consent_confirmed: boolean; is_published: boolean; created_at: string }[];
  const paths = items.flatMap((i) => (i.storage_path ? [i.storage_path] : []));
  const { data: signed } = paths.length ? await s.supabase.storage.from("gallery").createSignedUrls(paths, 1800) : { data: [] };
  const url = new Map((signed ?? []).flatMap((x) => (x.path && x.signedUrl ? [[x.path, x.signedUrl] as const] : [])));
  return (
    <div>
      <PageHeader title={t("nav.gallery")} subtitle={t("gallery.subtitle")} />
      <div className="grid gap-4 lg:grid-cols-[1fr_22rem]">
        <div>
          {items.length === 0 ? <EmptyState icon={Images} title={t("gallery.empty")} /> : (
            <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {items.map((i) => (
                <li key={i.id}><Card className="flex h-full flex-col !p-0 overflow-hidden">
                  {i.storage_path && url.get(i.storage_path)
                    // eslint-disable-next-line @next/next/no-img-element -- short-lived private link
                    ? <img src={url.get(i.storage_path)} alt={pick(i.caption, locale) || t("gallery.photo")} className="aspect-video w-full object-cover" />
                    : <a href={i.video_url ?? "#"} target="_blank" rel="noreferrer" className="grid aspect-video place-items-center bg-surface-2 text-primary"><PlayCircle className="size-10" /><span className="sr-only">{t("gallery.video")}</span></a>}
                  <div className="flex flex-1 flex-col gap-2 p-3">
                    <div className="flex flex-wrap gap-1">
                      <Badge tone={i.is_published ? "success" : "neutral"}>{i.is_published ? t("gallery.published") : t("gallery.hidden")}</Badge>
                      {i.shows_students && <Badge tone={i.consent_confirmed ? "primary" : "warning"}>{i.consent_confirmed ? t("gallery.consentOk") : t("gallery.consentMissing")}</Badge>}
                    </div>
                    <p className="text-sm">{pick(i.caption, locale) || "—"}</p>
                    <p className="text-xs text-muted">{fmtDate(i.taken_on ?? i.created_at, locale)}</p>
                    <div className="mt-auto flex flex-wrap gap-2">
                      {i.shows_students && !i.consent_confirmed && <form action={confirmConsent.bind(null, i.id)}><Button size="sm" variant="secondary">{t("gallery.confirmConsent")}</Button></form>}
                      {(!i.shows_students || i.consent_confirmed) && <form action={setPublished.bind(null, i.id, !i.is_published)}><Button size="sm" variant={i.is_published ? "secondary" : "primary"}>{i.is_published ? t("gallery.unpublish") : t("gallery.publish")}</Button></form>}
                      <form action={deleteGalleryItem.bind(null, i.id)} className="ml-auto"><Button size="sm" variant="ghost" aria-label={t("gallery.delete")}><Trash2 className="size-4" /></Button></form>
                    </div>
                  </div>
                </Card></li>
              ))}
            </ul>
          )}
        </div>
        <Card className="h-fit"><CardHeader title={t("gallery.addTitle")} /><AddItem /><p className="mt-3 text-xs text-muted">{t("gallery.rule")}</p></Card>
      </div>
    </div>
  );
}
