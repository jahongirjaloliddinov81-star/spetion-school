import { getTranslations } from "next-intl/server";
import { Alert, Badge, Card, CardHeader, PageHeader, Button } from "@/components/ui";
import { className } from "@/lib/format";
import { requireSession } from "@/lib/session";
import { cn } from "@/lib/cn";
import type { Role } from "@/lib/types";
import { CreateUserForm } from "./CreateUserForm";
import { setActive } from "./actions";
import { ResetPassword } from "./ResetPassword";
import { DeleteAccountButton } from "../logins/DeleteButtons";

export const metadata = { title: "Users" };
const ROLES: Role[] = ["student", "teacher", "parent", "director", "admin"];

export default async function UsersPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const t = await getTranslations();
  const s = await requireSession(["admin"]);
  const role = ROLES.includes(sp.role as Role) ? (sp.role as Role) : undefined;
  let q = s.supabase.from("profiles").select("id, full_name, role, student_code, login, is_active, created_at").order("role").order("full_name").limit(500);
  if (role) q = q.eq("role", role);
  if (sp.q) { const term = sp.q.replace(/[%_,()]/g, ""); q = q.or(`full_name.ilike.%${term}%,login.ilike.%${term}%`); }
  const [{ data }, { data: classes }, { data: students }] = await Promise.all([
    q,
    s.supabase.from("classes").select("id, grade, letter, academic_years!inner(is_current)").eq("academic_years.is_current", true).order("grade").order("letter"),
    s.supabase.from("profiles").select("id, full_name, student_code").eq("role", "student").order("full_name"),
  ]);
  const users = (data ?? []) as { id: string; full_name: string; role: Role; student_code: string | null; login: string | null; is_active: boolean }[];
  const configured = Boolean(process.env.SUPABASE_SECRET_KEY);

  return (
    <div>
      <PageHeader title={t("nav.users")} subtitle={t("admin.usersSubtitle")} />
      <div className="grid gap-4 lg:grid-cols-[1fr_22rem]">
        <Card className="!p-0">
          <form className="flex flex-wrap gap-2 border-b border-line p-3">
            <input name="q" defaultValue={sp.q} placeholder={t("admin.searchName")} className="h-9 flex-1 rounded-[10px] border border-line bg-surface px-3 text-sm" aria-label={t("admin.searchName")} />
            <select name="role" defaultValue={role ?? ""} className="h-9 rounded-[10px] border border-line bg-surface px-3 text-sm" aria-label={t("admin.role")}>
              <option value="">{t("common.all")}</option>{ROLES.map((r) => <option key={r} value={r}>{t(`roles.${r}`)}</option>)}
            </select>
            <button className="h-9 rounded-[10px] border border-line px-3 text-sm">{t("common.filter")}</button>
          </form>
          <div className="overflow-x-auto"><table className="w-full text-sm">
            <thead className="bg-surface-2 text-left text-xs uppercase text-muted"><tr><th className="px-4 py-2">{t("admin.fullName")}</th><th className="px-4 py-2">{t("admin.role")}</th><th className="px-4 py-2">{t("admin.status")}</th><th className="px-4 py-2" /></tr></thead>
            <tbody className="divide-y divide-line">
              {users.map((u) => (
                <tr key={u.id} className={cn(!u.is_active && "opacity-60")}>
                  <td className="px-4 py-2"><p className="font-medium">{u.full_name}</p>{u.login && <p className="font-mono text-xs text-muted">{t("admin.credLogin")}: {u.login}</p>}{u.student_code && <p className="font-mono text-xs text-muted">{u.student_code}</p>}</td>
                  <td className="px-4 py-2"><Badge tone="primary">{t(`roles.${u.role}`)}</Badge></td>
                  <td className="px-4 py-2"><Badge tone={u.is_active ? "success" : "danger"}>{u.is_active ? t("admin.active") : t("admin.disabled")}</Badge></td>
                  <td className="px-4 py-2 text-right">{u.id !== s.profile.id && configured && (
                    <div className="flex flex-col items-end gap-1">
                      <ResetPassword userId={u.id} name={u.full_name} login={u.login} />
                      <form action={setActive.bind(null, u.id, !u.is_active)}><Button bare className="text-xs font-medium text-primary hover:underline">{u.is_active ? t("admin.disable") : t("admin.enable")}</Button></form>
                      <DeleteAccountButton userId={u.id} name={u.full_name} />
                    </div>
                  )}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
        </Card>
        <Card className="h-fit">
          <CardHeader title={t("admin.createUser")} />
          {configured ? <CreateUserForm classes={((classes ?? []) as { id: string; grade: number; letter: string }[]).map((c) => ({ id: c.id, label: className(c) }))}
            students={((students ?? []) as { id: string; full_name: string; student_code: string | null }[]).map((x) => ({ id: x.id, label: `${x.full_name}${x.student_code ? ` (${x.student_code})` : ""}` }))} />
            : <Alert tone="warning">{t("admin.secretMissing")}</Alert>}
        </Card>
      </div>
    </div>
  );
}
