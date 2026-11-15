import { getTranslations } from "next-intl/server";
import { revalidatePath } from "next/cache";
import { Card, PageHeader, Button } from "@/components/ui";
import { requireSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/cn";

export const metadata = { title: "Staff permissions" };
const PERMS = ["safeguarding", "support_triage", "facilities", "content_review", "award_achievements"] as const;

async function toggle(userId: string, perm: string, on: boolean) {
  "use server";
  if (!(PERMS as readonly string[]).includes(perm)) return;
  const supabase = await createClient();
  if (on) await supabase.from("staff_permissions").upsert({ user_id: userId, permission: perm });
  else await supabase.from("staff_permissions").delete().eq("user_id", userId).eq("permission", perm);
  revalidatePath("/portal/admin/permissions");
}

export default async function PermissionsPage() {
  const t = await getTranslations();
  const s = await requireSession(["admin"]);
  const [{ data: staff }, { data: perms }] = await Promise.all([
    s.supabase.from("profiles").select("id, full_name, role").in("role", ["teacher", "director", "admin"]).eq("is_active", true).order("role").order("full_name"),
    s.supabase.from("staff_permissions").select("user_id, permission"),
  ]);
  const has = new Set(((perms ?? []) as { user_id: string; permission: string }[]).map((p) => `${p.user_id}:${p.permission}`));
  return (
    <div>
      <PageHeader title={t("nav.permissions")} subtitle={t("perms.subtitle")} />
      <Card className="!p-0 overflow-x-auto">
        <table className="w-full min-w-[44rem] text-sm">
          <thead className="bg-surface-2 text-left text-xs uppercase text-muted"><tr><th className="px-4 py-2">{t("admin.fullName")}</th>{PERMS.map((p) => <th key={p} className="px-2 py-2 text-center">{t(`perms.${p}`)}</th>)}</tr></thead>
          <tbody className="divide-y divide-line">{((staff ?? []) as { id: string; full_name: string; role: string }[]).map((u) => (
            <tr key={u.id}><td className="px-4 py-2"><p className="font-medium">{u.full_name}</p><p className="text-xs text-muted">{t(`roles.${u.role}`)}</p></td>
              {PERMS.map((p) => { const on = has.has(`${u.id}:${p}`); return (
                <td key={p} className="px-2 py-2 text-center"><form action={toggle.bind(null, u.id, p, !on)}>
                  <Button bare role="switch" aria-checked={on} aria-label={`${u.full_name}: ${t(`perms.${p}`)}`} className={cn("relative h-6 w-11 rounded-full transition-colors", on ? "bg-primary" : "bg-line-strong")}>
                    <span className={cn("absolute top-0.5 size-5 rounded-full bg-white shadow transition-[left]", on ? "left-[22px]" : "left-0.5")} /></Button></form></td>); })}
            </tr>
          ))}</tbody>
        </table>
      </Card>
      <p className="mt-3 text-xs text-muted">{t("perms.note")}</p>
    </div>
  );
}
