import { getLocale, getTranslations } from "next-intl/server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { Alert, Badge, Button, Card, CardHeader, Input, PageHeader, Select, Textarea } from "@/components/ui";
import { DeleteButton } from "@/components/ui/DeleteButton";
import { fmtDate, pick } from "@/lib/format";
import { requireSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import type { L10n } from "@/lib/types";

export const metadata = { title: "Website content" };
const KEYS = ["hero.headline", "hero.intro", "about.history", "about.mission", "about.vision"] as const;
const PLAIN = ["contact.address", "contact.phone", "contact.email", "contact.telegram"] as const;

async function saveContent(form: FormData) {
  "use server";
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const rows = [
    ...KEYS.map((k) => ({ key: k, value: { uz: String(form.get(`${k}.uz`) ?? "").slice(0, 4000), ru: String(form.get(`${k}.ru`) ?? "").slice(0, 4000), en: String(form.get(`${k}.en`) ?? "").slice(0, 4000) } })),
    ...PLAIN.map((k) => ({ key: k, value: k === "contact.address" ? { uz: String(form.get(`${k}.uz`) ?? ""), ru: String(form.get(`${k}.ru`) ?? ""), en: String(form.get(`${k}.en`) ?? "") } : String(form.get(k) ?? "").slice(0, 200) })),
  ].map((r) => ({ ...r, updated_by: user?.id, updated_at: new Date().toISOString() }));
  const { error } = await supabase.from("site_content").upsert(rows);
  revalidatePath("/", "layout");
  redirect(`/portal/admin/content?${error ? "error" : "saved"}=1`);
}
async function addNews(form: FormData) {
  "use server";
  const p = z.object({ kind: z.enum(["news", "achievement", "competition", "project", "event"]), t_uz: z.string().trim().min(2).max(200), b_uz: z.string().trim().min(2).max(5000), t_ru: z.string().max(200), b_ru: z.string().max(5000), t_en: z.string().max(200), b_en: z.string().max(5000) }).safeParse(Object.fromEntries(form));
  if (!p.success) return;
  const d = p.data;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  await supabase.from("public_news").insert({ slug: `${Date.now()}`, kind: d.kind, title: { uz: d.t_uz, ru: d.t_ru || d.t_uz, en: d.t_en || d.t_uz }, body: { uz: d.b_uz, ru: d.b_ru || d.b_uz, en: d.b_en || d.b_uz }, is_published: true, published_at: new Date().toISOString(), created_by: user?.id });
  revalidatePath("/"); revalidatePath("/portal/admin/content");
}
async function toggleNews(id: string, on: boolean) {
  "use server";
  const supabase = await createClient();
  await supabase.from("public_news").update({ is_published: on, published_at: on ? new Date().toISOString() : null }).eq("id", id);
  revalidatePath("/"); revalidatePath("/portal/admin/content");
}

export default async function ContentPage({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  const sp = await searchParams;
  const t = await getTranslations();
  const locale = await getLocale();
  const s = await requireSession(["admin", "director"]);
  const [{ data: content }, { data: news }, { data: messages }] = await Promise.all([
    s.supabase.from("site_content").select("key, value"),
    s.supabase.from("public_news").select("id, title, kind, is_published, published_at").order("published_at", { ascending: false, nullsFirst: true }).limit(30),
    s.supabase.from("contact_messages").select("id, name, contact, message, created_at").order("created_at", { ascending: false }).limit(20),
  ]);
  const map = new Map(((content ?? []) as { key: string; value: unknown }[]).map((r) => [r.key, r.value]));
  const v = (k: string, l: string) => { const x = map.get(k); return typeof x === "object" && x ? ((x as Record<string, string>)[l] ?? "") : ""; };
  return (
    <div className="space-y-6">
      <PageHeader title={t("nav.siteContent")} subtitle={t("content.subtitle")} />
      {sp.saved && <Alert tone="success">{t("common.saved")}</Alert>}
      {sp.error && <Alert tone="danger">{t("common.error")}</Alert>}
      <Card><CardHeader title={t("content.pages")} />
        <form action={saveContent} className="space-y-4">
          {[...KEYS, "contact.address" as const].map((k) => (
            <fieldset key={k} className="space-y-2"><legend className="text-sm font-medium">{t(`content.key.${k.replace(".", "_")}`)}</legend>
              <div className="grid gap-2 md:grid-cols-3">{(["uz", "ru", "en"] as const).map((l) => (
                k.startsWith("about") ? <Textarea key={l} name={`${k}.${l}`} defaultValue={v(k, l)} placeholder={l.toUpperCase()} className="min-h-24" aria-label={`${k} ${l}`} />
                  : <Input key={l} name={`${k}.${l}`} defaultValue={v(k, l)} placeholder={l.toUpperCase()} aria-label={`${k} ${l}`} />
              ))}</div></fieldset>
          ))}
          <div className="grid gap-2 md:grid-cols-3">{(["contact.phone", "contact.email", "contact.telegram"] as const).map((k) => (
            <label key={k} className="text-sm"><span className="mb-1 block font-medium">{t(`content.key.${k.replace(".", "_")}`)}</span><Input name={k} defaultValue={typeof map.get(k) === "string" ? (map.get(k) as string) : ""} /></label>
          ))}</div>
          <p className="text-xs text-muted">{t("content.verifiedOnly")}</p>
          <Button>{t("common.save")}</Button>
        </form></Card>
      <Card><CardHeader title={t("content.news")} />
        <ul className="mb-4 divide-y divide-line">{((news ?? []) as { id: string; title: L10n; kind: string; is_published: boolean; published_at: string | null }[]).map((n) => (
          <li key={n.id} className="row-y flex items-center gap-2 text-sm"><Badge>{t(`public.news.kind.${n.kind}`)}</Badge><span className="flex-1">{pick(n.title, locale)}</span>
            {n.published_at && <span className="text-xs text-muted">{fmtDate(n.published_at, locale)}</span>}
            <form action={toggleNews.bind(null, n.id, !n.is_published)}><Button size="sm" variant="secondary">{n.is_published ? t("content.unpublish") : t("content.publish")}</Button></form>
            <DeleteButton kind="news" id={n.id} name={pick(n.title, locale)} /></li>
        ))}</ul>
        <form action={addNews} className="space-y-2">
          <Select name="kind" className="w-48" aria-label={t("content.kind")}>{["news", "achievement", "competition", "project", "event"].map((k) => <option key={k} value={k}>{t(`public.news.kind.${k}`)}</option>)}</Select>
          {(["uz", "ru", "en"] as const).map((l) => (
            <div key={l} className="grid gap-2 md:grid-cols-[1fr_2fr]"><Input name={`t_${l}`} placeholder={`${t("content.newsTitle")} (${l.toUpperCase()})`} required={l === "uz"} aria-label={`title ${l}`} />
              <Textarea name={`b_${l}`} placeholder={`${t("content.newsText")} (${l.toUpperCase()})`} required={l === "uz"} className="min-h-10" aria-label={`text ${l}`} /></div>
          ))}
          <Button>{t("content.addNews")}</Button></form></Card>
      <Card><CardHeader title={t("content.messages")} />
        {((messages ?? []) as { id: string; name: string; contact: string; message: string; created_at: string }[]).length === 0 ? <p className="text-sm text-muted">{t("content.noMessages")}</p> : (
          <ul className="divide-y divide-line">{((messages ?? []) as { id: string; name: string; contact: string; message: string; created_at: string }[]).map((m) => (
            <li key={m.id} className="row-y flex items-start gap-2 text-sm"><div className="min-w-0 flex-1"><p><b>{m.name}</b> · {m.contact} · <span className="text-xs text-muted">{fmtDate(m.created_at, locale)}</span></p><p className="text-muted">{m.message}</p></div>
              <DeleteButton kind="contact" id={m.id} name={m.name} /></li>
          ))}</ul>)}</Card>
    </div>
  );
}
