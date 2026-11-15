import { getLocale, getTranslations } from "next-intl/server";
import { DeleteButton } from "@/components/ui/DeleteButton";
import { CalendarClock, MapPin, Users } from "lucide-react";
import { Badge, Card, CardHeader, EmptyState, PageHeader } from "@/components/ui";
import { fmtDate, fmtDateTime, pick, schoolToday } from "@/lib/format";
import { getStudentClass, getSubjects } from "@/lib/queries";
import { requireSession } from "@/lib/session";
import type { L10n } from "@/lib/types";
import { BookButton, CancelSlotButton, SlotForm } from "./Controls";

export const metadata = { title: "Consultations" };
type Slot = { id: string; starts_at: string; ends_at: string; capacity: number; location: string | null; description: string | null; for_grades: number[]; is_cancelled: boolean;
  subject: { name: L10n } | null; teacher: { full_name: string } | null; consultation_bookings: { student_id: string; student?: { full_name: string } }[] };

export default async function ConsultationsPage() {
  const t = await getTranslations();
  const locale = await getLocale();
  const s = await requireSession(["student", "teacher"]);
  const isTeacher = s.profile.role === "teacher";
  const horizon = new Date(Date.now() + 30 * 864e5).toISOString();
  const select = isTeacher
    ? "id, starts_at, ends_at, capacity, location, description, for_grades, is_cancelled, subject:subjects(name), teacher:profiles!consultation_slots_teacher_id_fkey(full_name), consultation_bookings(student_id, student:profiles(full_name))"
    : "id, starts_at, ends_at, capacity, location, description, for_grades, is_cancelled, subject:subjects(name), teacher:profiles!consultation_slots_teacher_id_fkey(full_name), consultation_bookings(student_id)";
  let q = s.supabase.from("consultation_slots").select(select).gte("ends_at", new Date().toISOString()).lte("starts_at", horizon).order("starts_at");
  if (isTeacher) q = q.eq("teacher_id", s.profile.id);
  const [{ data }, myClass, subjects] = await Promise.all([q, isTeacher ? Promise.resolve(null) : getStudentClass(s.supabase, s.profile.id), getSubjects(s.supabase)]);
  let slots = (data ?? []) as unknown as Slot[];
  const { data: seats } = slots.length ? await s.supabase.rpc("consultation_seats", { p_slots: slots.map((x) => x.id) }) : { data: [] };
  const taken = new Map(((seats ?? []) as { slot_id: string; taken: number }[]).map((r) => [r.slot_id, r.taken]));
  if (!isTeacher) slots = slots.filter((x) => !x.is_cancelled && (x.for_grades.length === 0 || (myClass && x.for_grades.includes(myClass.grade))));

  const card = (x: Slot) => {
    const mine = x.consultation_bookings.some((b) => b.student_id === s.profile.id);
    return (
      <li key={x.id}><Card className={x.is_cancelled ? "opacity-60" : ""}>
        <div className="flex items-start gap-3">
          <span className="grid w-14 shrink-0 place-items-center rounded-xl bg-primary-soft py-2 text-primary">
            <span className="text-xl font-bold leading-none">{fmtDate(x.starts_at, locale, { day: "numeric" })}</span>
            <span className="text-[0.65rem] uppercase">{fmtDate(x.starts_at, locale, { month: "short" })}</span>
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-semibold">{x.subject ? pick(x.subject.name, locale) : t("consultations.general")}{!isTeacher && x.teacher && <span className="font-normal text-muted"> · {x.teacher.full_name}</span>}</p>
            <p className="text-sm text-muted">{fmtDateTime(x.starts_at, locale)}–{new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Tashkent", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(x.ends_at))}</p>
            {x.location && <p className="mt-1 flex items-center gap-1 text-xs text-muted"><MapPin className="size-3.5" />{x.location}</p>}
            {x.description && <p className="mt-1 text-sm">{x.description}</p>}
            {isTeacher && x.consultation_bookings.length > 0 && <p className="mt-2 text-xs"><Users className="mr-1 inline size-3.5" />{x.consultation_bookings.map((b) => b.student?.full_name).join(", ")}</p>}
          </div>
          <div className="flex flex-col items-end gap-2">
            <Badge tone={mine ? "success" : "primary"}>{mine ? t("consultations.booked") : t("consultations.seats", { taken: taken.get(x.id) ?? 0, capacity: x.capacity })}</Badge>
            {x.is_cancelled ? <Badge tone="danger">{t("timetable.cancelled")}</Badge>
              : isTeacher ? <><CancelSlotButton slotId={x.id} /><DeleteButton kind="slot" id={x.id} name={fmtDateTime(x.starts_at, locale)} warning={t("deleting.warn.slot")} /></> : <BookButton slotId={x.id} booked={mine} full={!mine && (taken.get(x.id) ?? 0) >= x.capacity} />}
          </div>
        </div>
      </Card></li>
    );
  };

  return (
    <div>
      <PageHeader title={t("nav.consultations")} subtitle={isTeacher ? t("consultations.teacherSubtitle") : t("consultations.studentSubtitle")} />
      <div className={isTeacher ? "grid gap-4 lg:grid-cols-[1fr_22rem]" : ""}>
        <div>
          {!isTeacher && slots.some((x) => x.consultation_bookings.length) && (
            <section className="mb-6"><h2 className="mb-2 font-semibold">{t("consultations.myBookings")}</h2>
              <ul className="space-y-3">{slots.filter((x) => x.consultation_bookings.some((b) => b.student_id === s.profile.id)).map(card)}</ul></section>
          )}
          <h2 className="mb-2 font-semibold">{isTeacher ? t("consultations.mySessions") : t("consultations.available")}</h2>
          {slots.length === 0 ? <EmptyState icon={CalendarClock} title={isTeacher ? t("consultations.noneTeacher") : t("consultations.none")} /> : <ul className="space-y-3">{slots.filter((x) => isTeacher || !x.consultation_bookings.length).map(card)}</ul>}
        </div>
        {isTeacher && <Card className="h-fit"><CardHeader title={t("consultations.newSession")} /><SlotForm today={schoolToday()} subjects={subjects.map((x) => ({ id: x.id, label: pick(x.name, locale) }))} /></Card>}
      </div>
    </div>
  );
}
