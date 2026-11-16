import { getTranslations } from "next-intl/server";
import { Alert, PageHeader } from "@/components/ui";
import { requireSession } from "@/lib/session";
import { NewForm } from "./NewForm";

export const metadata = { title: "New message" };

export default async function NewMessage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const t = await getTranslations();
  const s = await requireSession();
  const { data } = await s.supabase.rpc("my_contacts");
  const contacts = ((data ?? []) as { id: string; full_name: string; role: string }[]).map((c) => ({ id: c.id, label: c.full_name, group: t(`roles.${c.role}`) }));
  return (
    <div>
      <PageHeader title={t("messages.new")} subtitle={t("messages.newSubtitle")} />
      {contacts.length === 0 ? <Alert tone="neutral">{t("messages.noContacts")}</Alert> : <NewForm contacts={contacts} to={sp.to} />}
    </div>
  );
}
