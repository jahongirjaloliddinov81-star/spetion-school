import { getLocale, getTranslations } from "next-intl/server";
import { DeleteButton } from "@/components/ui/DeleteButton";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { PackageSearch } from "lucide-react";
import { Badge, Button, Card, CardHeader, EmptyState, Field, Input, PageHeader, Select, Textarea } from "@/components/ui";
import { fmtDate, schoolToday } from "@/lib/format";
import { requireSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/cn";

import { isStaticMedia, staticMediaUrl } from "@/lib/media";

export const metadata = { title: "Lost & found" };

async function report(form: FormData) {
  "use server";
  const p = z.object({ kind: z.enum(["lost", "found"]), title: z.string().trim().min(2).max(120), description: z.string().max(1000), location: z.string().max(120), occurredOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }).safeParse(Object.fromEntries(form));
  if (!p.success) return;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;
  await supabase.from("lost_found_items").insert({ kind: p.data.kind, title: p.data.title, description: p.data.description, location: p.data.location || null, occurred_on: p.data.occurredOn, reported_by: user.id });
  revalidatePath("/portal/lost-found");
}
async function setStatus(id: string, status: string) {
  "use server";
  if (!["open", "claimed", "returned"].includes(status)) return;
  const supabase = await createClient();
  await supabase.from("lost_found_items").update({ status }).eq("id", id);
  revalidatePath("/portal/lost-found");
}

export default async function LostFound({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const t = await getTranslations();
  const locale = await getLocale();
  const s = await requireSession();
  const staff = ["director", "admin", "teacher"].includes(s.profile.role);
  const kind = sp.kind === "lost" || sp.kind === "found" ? sp.kind : undefined;
  let q = s.supabase.from("lost_found_items").select("id, kind, title, description, location, occurred_on, image_path, status, reported_by").order("created_at", { ascending: false }).limit(100);
  if (kind) q = q.eq("kind", kind);
  if (!sp.all) q = q.neq("status", "returned");
  const { data } = await q;
  const items = (data ?? []) as { id: string; kind: string; title: string; description: string; location: string | null; occurred_on: string; image_path: string | null; status: string; reported_by: string }[];
  return (
    <div>
      <PageHeader title={t("nav.lostFound")} subtitle={t("lostFound.subtitle")} />
      <div className="grid gap-4 lg:grid-cols-[1fr_20rem]">
        <div>
          <div className="mb-3 flex flex-wrap gap-1.5">
            {[undefined, "lost", "found"].map((k) => <a key={k ?? "all"} href={k ? `?kind=${k}` : "?"} className={cn("rounded-full border px-3 py-1 text-xs font-medium", kind === k ? "border-primary bg-primary-soft text-primary" : "border-line")}>{k ? t(`lostFound.${k}`) : t("common.all")}</a>)}
            <a href={sp.all ? "?" : "?all=1"} className="ml-auto text-xs text-primary hover:underline">{sp.all ? t("lostFound.hideReturned") : t("lostFound.showReturned")}</a>
          </div>
          {items.length === 0 ? <EmptyState icon={PackageSearch} title={t("lostFound.empty")} /> : (
            <ul className="grid gap-3 md:grid-cols-2">{items.map((i) => (
              <li key={i.id}><Card className="h-full">
                {isStaticMedia(i.image_path) && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={staticMediaUrl(i.image_path)} alt="" width={400} height={260} loading="lazy" className="-mx-[var(--card-pad)] -mt-[var(--card-pad)] mb-3 aspect-[40/26] w-[calc(100%+2*var(--card-pad))] max-w-none rounded-t-[var(--radius)] object-cover" />
                )}
                <div className="flex items-start justify-between gap-2"><Badge tone={i.kind === "lost" ? "warning" : "success"}>{t(`lostFound.${i.kind}`)}</Badge><div className="flex items-center gap-1"><Badge>{t(`lostFound.status.${i.status}`)}</Badge>{(i.reported_by === s.profile.id || staff) && <DeleteButton kind="lostFound" id={i.id} name={i.title} />}</div></div>
                <p className="mt-2 font-semibold">{i.title}</p>
                {i.description && <p className="text-sm text-muted">{i.description}</p>}
                <p className="mt-2 text-xs text-muted">{[i.location, fmtDate(i.occurred_on, locale)].filter(Boolean).join(" · ")}</p>
                {(i.reported_by === s.profile.id || staff) && i.status !== "returned" && (
                  <form action={setStatus.bind(null, i.id, i.status === "open" ? "claimed" : "returned")} className="mt-2"><Button bare className="text-xs font-medium text-primary hover:underline">{i.status === "open" ? t("lostFound.markClaimed") : t("lostFound.markReturned")}</Button></form>
                )}
              </Card></li>
            ))}</ul>
          )}
          <p className="mt-4 text-xs text-muted">{t("lostFound.procedure")}</p>
        </div>
        <Card className="h-fit"><CardHeader title={t("lostFound.report")} />
          <form action={report} className="space-y-3">
            <Field label={t("lostFound.type")} htmlFor="lf-k"><Select id="lf-k" name="kind"><option value="lost">{t("lostFound.iLost")}</option><option value="found">{t("lostFound.iFound")}</option></Select></Field>
            <Field label={t("lostFound.item")} htmlFor="lf-t"><Input id="lf-t" name="title" required minLength={2} maxLength={120} /></Field>
            <Field label={t("lostFound.description")} hint={t("lostFound.noPersonal")} htmlFor="lf-d"><Textarea id="lf-d" name="description" maxLength={1000} className="min-h-16" /></Field>
            <Field label={t("lostFound.where")} htmlFor="lf-l"><Input id="lf-l" name="location" maxLength={120} /></Field>
            <Field label={t("lostFound.when")} htmlFor="lf-o"><Input id="lf-o" name="occurredOn" type="date" defaultValue={schoolToday()} max={schoolToday()} required /></Field>
            <Button>{t("lostFound.submit")}</Button>
          </form>
        </Card>
      </div>
    </div>
  );
}
