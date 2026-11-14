import { getTranslations } from "next-intl/server";
import { BarChart3 } from "lucide-react";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui";
import { className } from "@/lib/format";
import { requireSession } from "@/lib/session";
import { cn } from "@/lib/cn";

export const metadata = { title: "Classes" };

export default async function ClassesPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const t = await getTranslations();
  const s = await requireSession(["director", "admin"]);
  const { data } = await s.supabase.from("classes").select("id, grade, letter, home_room, academic_years!inner(is_current), class_supervisors(teacher:profiles(full_name)), class_students(count)")
    .eq("academic_years.is_current", true).order("grade").order("letter");
  const classes = (data ?? []) as unknown as { id: string; grade: number; letter: string; home_room: string | null; class_supervisors: { teacher: { full_name: string } }[] | { teacher: { full_name: string } } | null; class_students: { count: number }[] }[];
  const selected = classes.find((c) => c.id === sp.class) ?? classes[0];
  const { data: ranking } = selected ? await s.supabase.rpc("class_ranking", { p_class: selected.id }) : { data: [] };
  const rows = (ranking ?? []) as { student_id: string; full_name: string; rank_position: number; overall: number | null; subjects: number }[];
  const sup = (c: (typeof classes)[number]) => { const v = c.class_supervisors; const x = Array.isArray(v) ? v[0] : v; return x?.teacher.full_name ?? "—"; };

  return (
    <div>
      <PageHeader title={t("nav.classes")} subtitle={t("director.classesSubtitle")} />
      {classes.length === 0 ? <EmptyState icon={BarChart3} title={t("common.noData")} /> : (
        <div className="grid gap-4 lg:grid-cols-[18rem_1fr]">
          <Card className="h-fit !p-2"><ul>
            {classes.map((c) => (
              <li key={c.id}><a href={`?class=${c.id}`} className={cn("flex items-center justify-between rounded-lg px-3 py-2 text-sm", c.id === selected?.id ? "bg-primary-soft text-primary" : "hover:bg-surface-2")}>
                <span><span className="font-semibold">{className(c)}</span><span className="block text-xs text-muted">{sup(c)}</span></span>
                <Badge>{c.class_students[0]?.count ?? 0}</Badge>
              </a></li>
            ))}
          </ul></Card>
          <Card className="!p-0">
            <div className="border-b border-line p-4"><h2 className="font-semibold">{t("director.rankingOf", { klass: selected ? className(selected) : "" })}</h2>
              <p className="text-xs text-muted">{t("journal.rankFormula")}</p>
              {selected && <div className="mt-2 flex flex-wrap gap-3 text-sm"><a href={`/portal/export/ranking?class=${selected.id}`} className="text-primary hover:underline">{t("reports.excelRanking")}</a>
                <a href={`/portal/export/attendance?class=${selected.id}`} className="text-primary hover:underline">{t("reports.excelAttendance")}</a></div>}</div>
            <div className="overflow-x-auto"><table className="w-full text-sm">
              <thead className="bg-surface-2 text-left text-xs uppercase text-muted"><tr><th className="px-4 py-2">#</th><th className="px-4 py-2">{t("gradebook.student")}</th><th className="px-4 py-2">{t("dashboard.average")}</th><th className="px-4 py-2">{t("director.subjectsMarked")}</th></tr></thead>
              <tbody className="divide-y divide-line">
                {rows.map((r) => (
                  <tr key={r.student_id}><td className="px-4 py-2 font-semibold">{r.overall === null ? "—" : r.rank_position}</td><td className="px-4 py-2">{r.full_name}</td>
                    <td className="px-4 py-2 tabular-nums">{r.overall === null ? "—" : Number(r.overall).toFixed(2)}</td><td className="px-4 py-2">{r.subjects}</td></tr>
                ))}
              </tbody>
            </table></div>
          </Card>
        </div>
      )}
    </div>
  );
}
