import { getLocale, getTranslations } from "next-intl/server";
import { KeyRound, Shuffle, Terminal, UserPlus, Users } from "lucide-react";
import { Badge, Card, CardHeader, EmptyState, PageHeader } from "@/components/ui";
import { className, fmtDateTime } from "@/lib/format";
import { requireSession } from "@/lib/session";
import { cn } from "@/lib/cn";
import { CreatePool, PrintClass, RevealPassword, TakeFree } from "./PoolTools";
import { DeleteAccountButton, DeleteClassButton } from "./DeleteButtons";

export const metadata = { title: "Student logins" };

type Row = { user_id: string; login: string | null; full_name: string; profile_completed: boolean; has_password: boolean; handed_out_at: string | null; password_changed_by_user: boolean; is_active: boolean };

export default async function LoginsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const t = await getTranslations();
  const locale = await getLocale();
  const s = await requireSession(["admin"]);
  const { data: cls } = await s.supabase.from("classes").select("id, grade, letter, academic_years!inner(is_current)").eq("academic_years.is_current", true).order("grade").order("letter");
  const classes = ((cls ?? []) as { id: string; grade: number; letter: string }[]).map((c) => ({ id: c.id, label: className(c) }));
  const selected = classes.find((c) => c.id === sp.class) ?? classes[0];
  const { data } = selected ? await s.supabase.rpc("login_pool", { p_class: selected.id }) : { data: [] };
  const rows = (data ?? []) as Row[];
  const free = rows.filter((r) => r.has_password && !r.handed_out_at && !r.profile_completed).length;
  const status = (r: Row) => r.profile_completed ? { tone: "success" as const, key: "active" } : r.handed_out_at ? { tone: "warning" as const, key: "given" } : { tone: "neutral" as const, key: "free" };

  return (
    <div>
      <PageHeader title={t("logins.title")} subtitle={t("logins.subtitle")} />
      {classes.length === 0 ? <EmptyState icon={Users} title={t("logins.noClasses")} /> : (
        <div className="grid gap-4 lg:grid-cols-[1fr_22rem]">
          <Card className="!p-0">
            <div className="flex flex-wrap items-center gap-2 border-b border-line p-3">
              <nav className="flex flex-wrap gap-1.5" aria-label={t("logins.class")}>
                {classes.map((c) => <a key={c.id} href={`?class=${c.id}`} aria-current={c.id === selected?.id ? "page" : undefined}
                  className={cn("rounded-full border px-3 py-1 text-sm font-medium", c.id === selected?.id ? "border-primary bg-primary-soft text-primary" : "border-line hover:border-primary")}>{c.label}</a>)}
              </nav>
              {selected && <div className="ml-auto flex items-center gap-3"><span className="text-sm text-muted">{t("logins.freeN", { n: free })}</span><PrintClass classId={selected.id} label={selected.label} /><DeleteClassButton classId={selected.id} label={selected.label} students={rows.length} /></div>}
            </div>
            {rows.length === 0 ? <div className="p-6"><EmptyState icon={KeyRound} title={t("logins.empty")} /></div> : (
              <div className="overflow-x-auto"><table className="w-full text-sm">
                <thead className="bg-surface-2 text-left text-xs uppercase text-muted"><tr>
                  <th className="px-4 py-2">{t("logins.login")}</th><th className="px-4 py-2">{t("logins.name")}</th>
                  <th className="px-4 py-2">{t("logins.status")}</th><th className="px-4 py-2">{t("logins.password")}</th><th className="px-2 py-2"><span className="sr-only">{t("deleting.deleteAccount")}</span></th></tr></thead>
                <tbody className="divide-y divide-line">
                  {rows.map((r) => { const st = status(r); return (
                    <tr key={r.user_id} className={cn(!r.is_active && "opacity-60")}>
                      <td className="px-4 py-2 font-mono font-semibold">{r.login ?? "—"}</td>
                      <td className="px-4 py-2">{r.full_name}</td>
                      <td className="px-4 py-2"><Badge tone={st.tone}>{t(`logins.state.${st.key}`)}</Badge>
                        {r.handed_out_at && !r.profile_completed && <span className="block text-xs text-muted">{fmtDateTime(r.handed_out_at, locale)}</span>}</td>
                      <td className="px-4 py-2">{!r.has_password ? <span className="text-xs text-muted" title={t("logins.notStored")}>{t("logins.notStoredShort")}</span>
                        : <>{<RevealPassword userId={r.user_id} />}{r.password_changed_by_user && <span className="block text-xs text-warning-ink">{t("logins.changed")}</span>}</>}</td>
                      <td className="px-2 py-2 text-right"><DeleteAccountButton userId={r.user_id} name={r.full_name} compact /></td>
                    </tr>); })}
                </tbody>
              </table></div>
            )}
          </Card>
          <div className="space-y-4">
            <Card><CardHeader title={t("logins.takeTitle")} icon={Shuffle} /><p className="mb-3 text-sm text-muted">{t("logins.takeText")}</p><TakeFree classes={classes} /></Card>
            <Card><CardHeader title={t("logins.createTitle")} icon={UserPlus} /><p className="mb-3 text-sm text-muted">{t("logins.createText")}</p><CreatePool classes={classes} /></Card>
            <Card><CardHeader title={t("logins.sqlTitle")} icon={Terminal} />
              <p className="mb-2 text-sm text-muted">{t("logins.sqlText")}</p>
              <pre className="overflow-x-auto rounded-lg bg-surface-2 p-3 text-xs leading-relaxed"><code>{`-- ${t("logins.sqlCreate")}
select * from create_student_logins('8-B', 25);

-- ${t("logins.sqlTake")}
select * from take_free_login('8-B');

-- ${t("logins.sqlClass")}
select login, password, full_name, class_name
  from find_logins('8-B');

-- ${t("logins.sqlSearch")}
select * from find_logins(p_search => 'Karimov');`}</code></pre>
              <p className="mt-2 text-xs text-muted">{t("logins.sqlSafety")}</p>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
