import { getLocale, getTranslations } from "next-intl/server";
import { DeleteButton } from "@/components/ui/DeleteButton";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { FolderKanban } from "lucide-react";
import { Badge, Button, Card, CardHeader, EmptyState, Field, Input, PageHeader, Progress, Select, Textarea, type Tone } from "@/components/ui";
import { isStaticMedia, staticMediaUrl } from "@/lib/media";
import { fmtDate } from "@/lib/format";
import { requireSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "School projects" };
const STATUS = ["planned", "in_progress", "completed", "cancelled"] as const;
const tone: Record<string, Tone> = { planned: "neutral", in_progress: "warning", completed: "success", cancelled: "danger" };

async function createProject(form: FormData) {
  "use server";
  const p = z.object({ name: z.string().trim().min(2).max(200), description: z.string().max(3000), responsibleId: z.guid().or(z.literal("")), participants: z.string().max(500), deadline: z.string() }).safeParse(Object.fromEntries(form));
  if (!p.success) return;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;
  await supabase.from("school_projects").insert({ name: p.data.name, description: p.data.description, responsible_id: p.data.responsibleId || null, participants: p.data.participants, deadline: p.data.deadline || null, created_by: user.id });
  revalidatePath("/portal/school/projects");
}
async function updateProject(id: string, form: FormData) {
  "use server";
  const status = String(form.get("status"));
  if (!(STATUS as readonly string[]).includes(status)) return;
  const supabase = await createClient();
  await supabase.from("school_projects").update({ status, results: String(form.get("results") ?? "").slice(0, 3000) }).eq("id", id);
  revalidatePath("/portal/school/projects");
}

export default async function ProjectsPage() {
  const t = await getTranslations();
  const locale = await getLocale();
  const s = await requireSession(["teacher", "director", "admin"]);
  const leader = s.profile.role !== "teacher";
  const [{ data }, { data: teachers }] = await Promise.all([
    s.supabase.from("school_projects").select("id, name, description, participants, deadline, status, results, cover_path, progress, responsible_id, responsible:profiles!school_projects_responsible_id_fkey(full_name)").order("deadline", { nullsFirst: false }),
    s.supabase.from("profiles").select("id, full_name").eq("role", "teacher").order("full_name"),
  ]);
  const rows = (data ?? []) as unknown as { id: string; name: string; description: string; participants: string; deadline: string | null; status: string; results: string; cover_path: string | null; progress: number; responsible_id: string | null; responsible: { full_name: string } | null }[];
  return (
    <div>
      <PageHeader title={t("nav.projects")} subtitle={t("projects.subtitle")} />
      <div className={leader ? "grid gap-4 lg:grid-cols-[1fr_20rem]" : ""}>
        {rows.length === 0 ? <EmptyState icon={FolderKanban} title={t("projects.empty")} /> : (
          <ul className="space-y-3">{rows.map((p) => (
            <li key={p.id}><Card className="sm:flex sm:gap-4">
              {isStaticMedia(p.cover_path) && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={staticMediaUrl(p.cover_path)} alt="" width={200} height={130} loading="lazy" className="mb-3 aspect-[40/26] w-full shrink-0 rounded-xl border border-line object-cover sm:mb-0 sm:w-48" />
              )}
              <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2"><p className="font-semibold">{p.name}</p><Badge tone={tone[p.status]}>{t(`projects.status.${p.status}`)}</Badge>
                {p.deadline && <span className="ml-auto text-xs text-muted">{t("projects.deadline")}: {fmtDate(p.deadline, locale, { day: "numeric", month: "long" })}</span>}
                {(leader || p.responsible_id === s.profile.id) && <DeleteButton kind="project" id={p.id} name={p.name} className={p.deadline ? undefined : "ml-auto"} />}</div>
              {p.description && <p className="mt-1 text-sm text-muted">{p.description}</p>}
              <div className="mt-3 flex items-center gap-3"><Progress value={p.progress} label={t("projects.progress")} /><span className="w-10 text-right text-xs font-semibold tabular-nums">{p.progress}%</span></div>
              <p className="mt-2 text-xs text-muted">{t("projects.responsible")}: {p.responsible?.full_name ?? "—"} · {t("projects.participants")}: {p.participants || "—"}</p>
              {(leader || p.responsible_id === s.profile.id) ? (
                <form action={updateProject.bind(null, p.id)} className="mt-3 flex flex-wrap items-end gap-2 border-t border-line pt-3">
                  <Select name="status" defaultValue={p.status} className="w-auto" aria-label={t("projects.statusLabel")}>{STATUS.map((x) => <option key={x} value={x}>{t(`projects.status.${x}`)}</option>)}</Select>
                  <Input name="results" defaultValue={p.results} placeholder={t("projects.results")} className="min-w-48 flex-1" aria-label={t("projects.results")} />
                  <Button size="sm">{t("common.save")}</Button>
                </form>
              ) : p.results && <p className="mt-2 text-sm">{p.results}</p>}
              </div>
            </Card></li>
          ))}</ul>
        )}
        {leader && <Card className="h-fit"><CardHeader title={t("projects.new")} />
          <form action={createProject} className="space-y-3">
            <Field label={t("projects.name")} htmlFor="p-n"><Input id="p-n" name="name" required maxLength={200} /></Field>
            <Field label={t("projects.description")} htmlFor="p-d"><Textarea id="p-d" name="description" maxLength={3000} className="min-h-16" /></Field>
            <Field label={t("projects.responsible")} htmlFor="p-r"><Select id="p-r" name="responsibleId" defaultValue=""><option value="">—</option>{((teachers ?? []) as { id: string; full_name: string }[]).map((x) => <option key={x.id} value={x.id}>{x.full_name}</option>)}</Select></Field>
            <Field label={t("projects.participants")} htmlFor="p-p"><Input id="p-p" name="participants" maxLength={500} /></Field>
            <Field label={t("projects.deadline")} htmlFor="p-dl"><Input id="p-dl" name="deadline" type="date" /></Field>
            <Button>{t("projects.create")}</Button>
          </form></Card>}
      </div>
    </div>
  );
}
