import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { HelpCircle, Search, Trash2 } from "lucide-react";
import { Button, Card, CardHeader, EmptyState, Input, PageHeader, Textarea } from "@/components/ui";
import { pick } from "@/lib/format";
import { requireSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import type { L10n } from "@/lib/types";

export const metadata = { title: "FAQ" };

async function addFaq(form: FormData) {
  "use server";
  const get = (k: string) => String(form.get(k) ?? "").trim().slice(0, 2000);
  if (!get("q_uz") || !get("a_uz")) return;
  const supabase = await createClient();
  await supabase.from("faqs").insert({ question: { uz: get("q_uz"), ru: get("q_ru") || get("q_uz"), en: get("q_en") || get("q_uz") },
    answer: { uz: get("a_uz"), ru: get("a_ru") || get("a_uz"), en: get("a_en") || get("a_uz") }, link: get("link").startsWith("/portal") ? get("link") : null });
  revalidatePath("/portal/faq");
}
async function removeFaq(id: string) {
  "use server";
  const supabase = await createClient();
  await supabase.from("faqs").delete().eq("id", id);
  revalidatePath("/portal/faq");
}

export default async function FaqPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const t = await getTranslations();
  const locale = await getLocale();
  const s = await requireSession();
  const leader = ["director", "admin"].includes(s.profile.role);
  const { data } = await s.supabase.from("faqs").select("id, question, answer, link").order("sort_order");
  const q = (sp.q ?? "").toLowerCase();
  const rows = ((data ?? []) as { id: string; question: L10n; answer: L10n; link: string | null }[])
    .filter((f) => !q || JSON.stringify([f.question, f.answer]).toLowerCase().includes(q));
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={t("nav.faq")} subtitle={t("faq.subtitle")} />
      <form className="relative mb-4"><Search className="absolute left-3 top-3 size-4 text-muted" />
        <input name="q" defaultValue={sp.q} placeholder={t("faq.search")} aria-label={t("faq.search")} className="h-10 w-full rounded-[10px] border border-line bg-surface pl-9 pr-3 text-sm" /></form>
      {rows.length === 0 ? <EmptyState icon={HelpCircle} title={t("faq.empty")} /> : (
        <div className="space-y-2">{rows.map((f) => (
          <details key={f.id} className="card group !p-0">
            <summary className="flex cursor-pointer list-none items-center gap-3 p-4 font-medium [&::-webkit-details-marker]:hidden"><HelpCircle className="size-4 shrink-0 text-primary" />{pick(f.question, locale)}</summary>
            <div className="border-t border-line px-4 py-3 text-sm">
              <p className="whitespace-pre-wrap text-muted">{pick(f.answer, locale)}</p>
              <div className="mt-2 flex items-center gap-3">{f.link && <Link href={f.link} className="text-primary hover:underline">{t("faq.open")}</Link>}
                {leader && <form action={removeFaq.bind(null, f.id)} className="ml-auto"><Button bare className="text-muted hover:text-danger-ink" aria-label={t("faq.delete")}><Trash2 className="size-4" /></Button></form>}</div>
            </div>
          </details>
        ))}</div>
      )}
      <p className="mt-4 text-sm text-muted">{t("faq.notFound")} <Link href="/portal/assistant" className="text-primary hover:underline">{t("nav.assistant")}</Link> · <Link href="/portal/help/new" className="text-primary hover:underline">{t("help.new")}</Link></p>
      {leader && (
        <Card className="mt-6"><CardHeader title={t("faq.add")} />
          <form action={addFaq} className="grid gap-2">
            {(["uz", "ru", "en"] as const).map((l) => (
              <div key={l} className="grid gap-2 sm:grid-cols-2">
                <Input name={`q_${l}`} placeholder={`${t("faq.question")} (${l.toUpperCase()})`} required={l === "uz"} aria-label={`${t("faq.question")} ${l}`} />
                <Textarea name={`a_${l}`} placeholder={`${t("faq.answer")} (${l.toUpperCase()})`} required={l === "uz"} className="min-h-10" aria-label={`${t("faq.answer")} ${l}`} />
              </div>
            ))}
            <Input name="link" placeholder="/portal/…" aria-label={t("faq.link")} />
            <Button>{t("faq.addButton")}</Button>
          </form>
        </Card>
      )}
    </div>
  );
}
