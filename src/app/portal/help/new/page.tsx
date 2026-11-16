import { getLocale, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/ui";
import { pick } from "@/lib/format";
import { getSubjects } from "@/lib/queries";
import { requireSession } from "@/lib/session";
import type { L10n } from "@/lib/types";
import { TicketForm } from "./TicketForm";

export const metadata = { title: "New help request" };

export default async function NewTicket({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const t = await getTranslations();
  const locale = await getLocale();
  const s = await requireSession();
  const [{ data }, subjects] = await Promise.all([
    s.supabase.from("support_categories").select("id, code, name, is_safeguarding, allows_anonymous").order("sort_order"),
    getSubjects(s.supabase),
  ]);
  const cats = ((data ?? []) as { id: string; code: string; name: L10n; is_safeguarding: boolean; allows_anonymous: boolean }[]).map((c) => ({ ...c, label: pick(c.name, locale) }));
  return (
    <div>
      <PageHeader title={t("help.new")} subtitle={t("help.newSubtitle")} />
      <TicketForm categories={cats} subjects={subjects.map((x) => ({ id: x.id, label: pick(x.name, locale) }))} initialCategory={sp.category} />
    </div>
  );
}
