"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Clock, Coffee, MoonStar, Sunrise } from "lucide-react";
import { formatDuration, getLessonState, SCHOOL_TZ, zonedNow, type BellPeriod, type DayLesson } from "@/lib/lesson-clock";
import { intlTag, type Locale } from "@/i18n/config";

export function LiveClock({ bells, lessons, isoDate }: { bells: BellPeriod[]; lessons: DayLesson[]; isoDate: string }) {
  const t = useTranslations("clock");
  const locale = useLocale() as Locale;
  const router = useRouter();
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  const z = now ? zonedNow(now) : null;
  useEffect(() => { if (z && z.isoDate !== isoDate) router.refresh(); }, [z?.isoDate, isoDate, router, z]);

  const state = z ? getLessonState(z.minutes, z.seconds, bells, lessons) : null;
  const time = now ? new Intl.DateTimeFormat(intlTag[locale], { timeZone: SCHOOL_TZ, hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).format(now) : "--:--:--";
  const date = !now || !z ? "" : locale === "uz" ? uzDate(z.isoDate, z.weekday)
    : new Intl.DateTimeFormat(intlTag[locale], { timeZone: SCHOOL_TZ, weekday: "long", day: "numeric", month: "long" }).format(now);

  return (
    <div className="relative overflow-hidden rounded-[var(--radius)] bg-gradient-to-br from-primary to-navy p-5 text-white shadow-card">
      <div className="pointer-events-none absolute -right-16 -top-16 size-56 rounded-full bg-white/10 blur-2xl" />
      <div className="relative flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm capitalize text-white/80">{date}</p>
          <p className="font-display text-4xl font-extrabold tabular-nums" aria-live="off">{time}</p>
          <p className="mt-0.5 text-xs text-white/70">{t("timezone")}</p>
        </div>
        <span className="grid size-11 place-items-center rounded-xl bg-white/15">
          {state?.kind === "lesson" ? <Clock className="size-5" /> : state?.kind === "break" ? <Coffee className="size-5" /> : state?.kind === "before_school" ? <Sunrise className="size-5" /> : <MoonStar className="size-5" />}
        </span>
      </div>
      <div className="relative mt-5 grid gap-3 sm:grid-cols-2">
        {state?.kind === "lesson" && (
          <>
            <Panel label={t("now")} title={state.current.subject} meta={[state.current.teacher, state.current.room].filter(Boolean).join(" · ")}
              extra={<><span className="tabular-nums">{formatDuration(state.remaining)}</span> {t("left")}</>} />
            {state.next ? <Panel label={t("next")} title={state.next.subject} meta={`${t("in")} ${formatDuration(state.next.startsIn)}`} /> : <Panel label={t("next")} title={t("lastLesson")} />}
          </>
        )}
        {state?.kind === "break" && (
          <>
            <Panel label={t("status")} title={t("break")} />
            <Panel label={t("next")} title={state.next.subject} meta={`${t("in")} ${formatDuration(state.next.startsIn)}`} />
          </>
        )}
        {state?.kind === "before_school" && <Panel label={t("first")} title={state.next.subject} meta={`${t("in")} ${formatDuration(state.next.startsIn)}`} />}
        {state?.kind === "after_school" && <Panel label={t("status")} title={t("done")} />}
        {state?.kind === "no_lessons" && <Panel label={t("status")} title={t("noLessons")} />}
        {!state && <div className="h-16 rounded-xl bg-white/10" />}
      </div>
    </div>
  );
}

function Panel({ label, title, meta, extra }: { label: string; title: string; meta?: string; extra?: React.ReactNode }) {
  return (
    <div className="rounded-xl bg-white/12 p-3 ring-1 ring-white/15 backdrop-blur" style={{ background: "rgb(255 255 255 / 0.1)" }}>
      <p className="text-[0.7rem] font-semibold uppercase tracking-wider text-white/80">{label}</p>
      <p className="mt-0.5 truncate text-lg font-semibold">{title}</p>
      {meta && <p className="truncate text-xs text-white/80">{meta}</p>}
      {extra && <p className="mt-1 text-sm font-medium">{extra}</p>}
    </div>
  );
}

// Some browsers ship without Uzbek (Latin) date names, so format them ourselves.
const UZ_DAYS = ["dushanba", "seshanba", "chorshanba", "payshanba", "juma", "shanba", "yakshanba"];
const UZ_MONTHS = ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avgust", "sentabr", "oktabr", "noyabr", "dekabr"];
function uzDate(iso: string, weekday: number) {
  const [, m, d] = iso.split("-").map(Number);
  return `${Number(d)}-${UZ_MONTHS[m - 1]}, ${UZ_DAYS[weekday - 1]}`;
}
