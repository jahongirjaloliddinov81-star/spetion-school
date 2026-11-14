/**
 * Live school clock: works out the current / next lesson from the real
 * timetable and bell schedule, in the school's configured timezone.
 * Pure functions — unit tested in lesson-clock.test.ts.
 */
export const SCHOOL_TZ = "Asia/Tashkent";

export interface BellPeriod { period: number; starts_at: string; ends_at: string } // "08:00" or "08:00:00"
export interface DayLesson { period: number; subject: string; teacher?: string; room?: string | null; cancelled?: boolean }

export interface ZonedNow { isoDate: string; weekday: number; minutes: number; seconds: number }

/** Date parts of `now` in the given IANA timezone. weekday: ISO 1 = Monday … 7 = Sunday. */
export function zonedNow(now: Date, tz = SCHOOL_TZ): ZonedNow {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", weekday: "short", hourCycle: "h23",
  }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  const wd = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(get("weekday")) + 1;
  return {
    isoDate: `${get("year")}-${get("month")}-${get("day")}`,
    weekday: wd,
    minutes: Number(get("hour")) * 60 + Number(get("minute")),
    seconds: Number(get("second")),
  };
}

export const toMinutes = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
};

export type LessonState =
  | { kind: "before_school"; next: DayLesson & { startsIn: number } }
  | { kind: "lesson"; current: DayLesson; remaining: number; next?: DayLesson & { startsIn: number } }
  | { kind: "break"; next: DayLesson & { startsIn: number } }
  | { kind: "after_school" }
  | { kind: "no_lessons" };

/**
 * @param minutes  minutes since midnight in school time
 * @param seconds  seconds within the current minute (for an exact countdown)
 * Returned durations are in seconds.
 */
export function getLessonState(minutes: number, seconds: number, bells: BellPeriod[], lessons: DayLesson[]): LessonState {
  const bellBy = new Map(bells.map((b) => [b.period, b]));
  const day = lessons
    .filter((l) => !l.cancelled && bellBy.has(l.period))
    .map((l) => ({ ...l, start: toMinutes(bellBy.get(l.period)!.starts_at), end: toMinutes(bellBy.get(l.period)!.ends_at) }))
    .sort((a, b) => a.start - b.start);
  if (day.length === 0) return { kind: "no_lessons" };

  const nowSec = minutes * 60 + seconds;
  const strip = (l: (typeof day)[number]): DayLesson => ({ period: l.period, subject: l.subject, teacher: l.teacher, room: l.room, cancelled: l.cancelled });
  const current = day.find((l) => nowSec >= l.start * 60 && nowSec < l.end * 60);
  const next = day.find((l) => l.start * 60 > nowSec);
  const withStart = (l: (typeof day)[number]) => ({ ...strip(l), startsIn: l.start * 60 - nowSec });

  if (current) return { kind: "lesson", current: strip(current), remaining: current.end * 60 - nowSec, next: next ? withStart(next) : undefined };
  if (!next) return { kind: "after_school" };
  if (nowSec < day[0].start * 60) return { kind: "before_school", next: withStart(next) };
  return { kind: "break", next: withStart(next) };
}

export function formatDuration(totalSeconds: number) {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${pad(m)}:${pad(sec)}`;
}
