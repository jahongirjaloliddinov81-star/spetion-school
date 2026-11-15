import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { Badge, Button, Card, CardHeader, Input, PageHeader, Select } from "@/components/ui";
import { className, fmtDate, pick } from "@/lib/format";
import { requireSession } from "@/lib/session";
import { cn } from "@/lib/cn";
import type { L10n } from "@/lib/types";
import { DeleteClassButton } from "../logins/DeleteButtons";
import { DeleteButton } from "@/components/ui/DeleteButton";
import { addClass, addTerm, addYear, saveBells, saveSettings, saveSubject, setCurrentYear, setSupervisor } from "./actions";

export const metadata = { title: "School setup" };
const TABS = ["years", "subjects", "classes", "bells", "settings"] as const;

export default async function SchoolSetup({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const t = await getTranslations();
  const locale = await getLocale();
  const s = await requireSession(["admin", "director"]);
  const isAdmin = s.profile.role === "admin";
  const tab = (TABS as readonly string[]).includes(sp.tab ?? "") ? sp.tab! : isAdmin ? "years" : "settings";
  const visible = isAdmin ? TABS : (["settings"] as const);
  let body: React.ReactNode = null;

  if (tab === "years") {
    const { data } = await s.supabase.from("academic_years").select("id, name, starts_on, ends_on, is_current, academic_terms(id, name, starts_on, ends_on)").order("starts_on", { ascending: false });
    const years = (data ?? []) as { id: string; name: string; starts_on: string; ends_on: string; is_current: boolean; academic_terms: { id: string; name: string; starts_on: string; ends_on: string }[] }[];
    body = (
      <div className="space-y-4">
        {years.map((y) => (
          <Card key={y.id}>
            <div className="flex flex-wrap items-center gap-2"><p className="font-semibold">{y.name}</p><span className="text-sm text-muted">{fmtDate(y.starts_on, locale)} – {fmtDate(y.ends_on, locale)}</span>
              {y.is_current ? <Badge tone="success">{t("setup.current")}</Badge> : <form action={setCurrentYear.bind(null, y.id)} className="ml-auto"><Button size="sm" variant="secondary">{t("setup.makeCurrent")}</Button></form>}
              <DeleteButton kind="year" id={y.id} name={y.name} warning={t("deleting.warn.year")} confirmWord={y.name} className={y.is_current ? "ml-auto" : undefined} /></div>
            <ul className="mt-2 flex flex-wrap gap-2 text-sm">{y.academic_terms.sort((a, b) => a.starts_on.localeCompare(b.starts_on)).map((tm) => <li key={tm.id} className="flex items-center gap-0.5"><Badge>{tm.name}: {fmtDate(tm.starts_on, locale)} – {fmtDate(tm.ends_on, locale)}</Badge><DeleteButton kind="term" id={tm.id} name={tm.name} /></li>)}</ul>
            <form action={addTerm} className="mt-3 flex flex-wrap gap-2"><input type="hidden" name="yearId" value={y.id} />
              <Input name="name" placeholder={t("setup.termName")} required className="w-32" aria-label={t("setup.termName")} />
              <Input name="starts" type="date" required className="w-40" aria-label={t("setup.starts")} /><Input name="ends" type="date" required className="w-40" aria-label={t("setup.ends")} />
              <Button size="sm" variant="secondary">{t("setup.addTerm")}</Button></form>
          </Card>
        ))}
        <Card><CardHeader title={t("setup.newYear")} />
          <form action={addYear} className="flex flex-wrap gap-2"><Input name="name" placeholder="2027–2028" required className="w-36" aria-label={t("setup.yearName")} />
            <Input name="starts" type="date" required className="w-40" aria-label={t("setup.starts")} /><Input name="ends" type="date" required className="w-40" aria-label={t("setup.ends")} /><Button>{t("setup.add")}</Button></form></Card>
      </div>
    );
  }
  if (tab === "subjects") {
    const { data } = await s.supabase.from("subjects").select("id, code, name, color, is_active").order("code");
    const subs = (data ?? []) as { id: string; code: string; name: L10n; color: string; is_active: boolean }[];
    const row = (x?: (typeof subs)[number]) => (
      <form key={x?.id ?? "new"} action={saveSubject} className="grid items-center gap-2 border-b border-line py-2 sm:grid-cols-[7rem_1fr_1fr_1fr_3rem_5rem_auto_2rem]">
        <input type="hidden" name="id" value={x?.id ?? ""} />
        <Input name="code" defaultValue={x?.code} placeholder="code" required aria-label={t("setup.code")} />
        <Input name="uz" defaultValue={x?.name.uz} placeholder="O‘zbekcha" required aria-label="uz" />
        <Input name="ru" defaultValue={x?.name.ru} placeholder="Русский" required aria-label="ru" />
        <Input name="en" defaultValue={x?.name.en} placeholder="English" required aria-label="en" />
        <input name="color" type="color" defaultValue={x?.color ?? "#EF233C"} className="h-10 w-12 rounded border border-line" aria-label={t("setup.color")} />
        <label className="flex items-center gap-1 text-xs"><input type="checkbox" name="active" defaultChecked={x?.is_active ?? true} />{t("setup.active")}</label>
        <Button size="sm" variant={x ? "secondary" : "primary"}>{x ? t("common.save") : t("setup.add")}</Button>
        {x ? <DeleteButton kind="subject" id={x.id} name={pick(x.name, locale)} warning={t("deleting.warn.subject")} /> : <span />}
      </form>
    );
    body = <Card>{subs.map((x) => row(x))}{row()}</Card>;
  }
  if (tab === "classes") {
    const [{ data: cls }, { data: teachers }, { data: year }] = await Promise.all([
      s.supabase.from("classes").select("id, grade, letter, home_room, academic_years!inner(is_current), class_supervisors(teacher_id), class_students(count)").eq("academic_years.is_current", true).order("grade").order("letter"),
      s.supabase.from("profiles").select("id, full_name").eq("role", "teacher").eq("is_active", true).order("full_name"),
      s.supabase.from("academic_years").select("id").eq("is_current", true).maybeSingle(),
    ]);
    const rows = (cls ?? []) as unknown as { id: string; grade: number; letter: string; home_room: string | null; class_supervisors: { teacher_id: string } | { teacher_id: string }[] | null; class_students: { count: number }[] }[];
    const sup = (c: (typeof rows)[number]) => (Array.isArray(c.class_supervisors) ? c.class_supervisors[0] : c.class_supervisors)?.teacher_id ?? "";
    body = (
      <div className="space-y-4">
        {!year && (
          <Card className="flex flex-wrap items-center gap-4 !border-[#f59e0b]/40 !p-5">
            <div className="min-w-0 flex-1"><p className="font-semibold">{t("setup.needYearTitle")}</p><p className="mt-1 text-sm text-muted">{t("setup.needYearText")}</p></div>
            <Link href="?tab=years" className="inline-flex h-10 items-center rounded-full bg-primary-fill px-5 text-sm font-medium text-on-primary">{t("setup.needYearButton")}</Link>
          </Card>
        )}
        {year && rows.length === 0 && <p className="text-sm text-muted">{t("setup.noClassesYet")}</p>}
        {rows.length > 0 && <Card className="!p-0"><ul className="divide-y divide-line">{rows.map((c) => (
          <li key={c.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
            <span className="w-16 font-semibold">{className(c)}</span><span className="text-sm text-muted">{t("setup.room")} {c.home_room ?? "—"} · {t("setup.students", { n: c.class_students[0]?.count ?? 0 })}</span>
            <form action={setSupervisor.bind(null, c.id)} className="ml-auto flex gap-2">
              <Select name="teacherId" defaultValue={sup(c)} className="w-56" aria-label={t("setup.supervisor")}><option value="">{t("setup.noSupervisor")}</option>{((teachers ?? []) as { id: string; full_name: string }[]).map((x) => <option key={x.id} value={x.id}>{x.full_name}</option>)}</Select>
              <Button size="sm" variant="secondary">{t("common.save")}</Button></form>
            <DeleteClassButton classId={c.id} label={className(c)} students={c.class_students[0]?.count ?? 0} />
          </li>
        ))}</ul></Card>}
        {year && <Card><CardHeader title={t("setup.newClass")} />
          <form action={addClass} className="flex flex-wrap gap-2"><input type="hidden" name="yearId" value={year.id} />
            <Select name="grade" className="w-24" aria-label={t("setup.grade")}>{Array.from({ length: 11 }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}</Select>
            <Input name="letter" placeholder="A" required maxLength={3} className="w-20" aria-label={t("setup.letter")} />
            <Input name="room" placeholder={t("setup.room")} maxLength={20} className="w-28" aria-label={t("setup.room")} /><Button>{t("setup.add")}</Button></form>
          <p className="mt-2 text-xs text-muted">{t("setup.studentsHint")}</p></Card>}
      </div>
    );
  }
  if (tab === "bells") {
    const { data } = await s.supabase.from("bell_periods").select("period, starts_at, ends_at").order("period");
    const by = new Map(((data ?? []) as { period: number; starts_at: string; ends_at: string }[]).map((b) => [b.period, b]));
    body = <Card><form action={saveBells} className="space-y-2">
      {Array.from({ length: 8 }, (_, i) => i + 1).map((p) => (
        <div key={p} className="flex items-center gap-2"><span className="w-20 text-sm font-medium">{t("timetable.period", { n: p })}</span>
          <Input name={`s${p}`} type="time" defaultValue={by.get(p)?.starts_at.slice(0, 5)} className="w-32" aria-label={`${p} start`} /><span>–</span>
          <Input name={`e${p}`} type="time" defaultValue={by.get(p)?.ends_at.slice(0, 5)} className="w-32" aria-label={`${p} end`} />
          {by.has(p) && <DeleteButton kind="bell" id={p} name={t("timetable.period", { n: p })} warning={t("deleting.warn.bell")} />}</div>
      ))}
      <Button>{t("common.save")}</Button><p className="text-xs text-muted">{t("setup.bellsHint")}</p></form></Card>;
  }
  if (tab === "settings") {
    const { data } = await s.supabase.from("school_settings").select("ranking_visibility, ranking_weights, notify_parents_on_absence").eq("id", 1).single();
    const w = (data?.ranking_weights ?? {}) as Record<string, number>;
    body = <Card><form action={saveSettings} className="space-y-4">
      <div><label htmlFor="rank-vis" className="mb-1 block text-sm font-medium">{t("setup.rankingVisibility")}</label>
        <Select id="rank-vis" name="visibility" defaultValue={data?.ranking_visibility} className="w-72">{["anonymous", "hidden", "full"].map((v) => <option key={v} value={v}>{t(`setup.vis.${v}`)}</option>)}</Select></div>
      <div><p className="mb-1 text-sm font-medium">{t("setup.weights")}</p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{["daily", "homework", "classwork", "quiz", "monthly", "midterm", "final"].map((k) => (
          <label key={k} className="flex items-center gap-2 text-sm"><span className="w-24">{t(`assessmentKind.${k}`)}</span><Input name={`w_${k}`} type="number" step="0.5" min={0} max={10} defaultValue={w[k] ?? 1} className="w-20" /></label>
        ))}</div></div>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="notifyParents" defaultChecked={data?.notify_parents_on_absence} className="size-4" />{t("setup.notifyParents")}</label>
      <Button>{t("common.save")}</Button></form></Card>;
  }
  return (
    <div>
      <PageHeader title={t("nav.schoolSetup")} subtitle={t("setup.subtitle")} />
      <nav className="mb-4 flex flex-wrap gap-1 rounded-xl bg-surface-2 p-1" aria-label={t("setup.sections")}>
        {visible.map((x) => <Link key={x} href={`?tab=${x}`} className={cn("rounded-lg px-4 py-1.5 text-sm font-medium", tab === x ? "bg-surface shadow-sm" : "text-muted")}>{t(`setup.tab.${x}`)}</Link>)}
        {isAdmin && <Link href="/portal/admin/timetable" className="rounded-lg px-4 py-1.5 text-sm font-medium text-muted">{t("nav.timetableEditor")}</Link>}
      </nav>
      {body}
    </div>
  );
}
