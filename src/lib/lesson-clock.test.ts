import { describe, expect, it } from "vitest";
import { formatDuration, getLessonState, zonedNow } from "./lesson-clock";

const bells = [
  { period: 1, starts_at: "08:00", ends_at: "08:45" },
  { period: 2, starts_at: "08:55:00", ends_at: "09:40:00" },
  { period: 3, starts_at: "09:50", ends_at: "10:35" },
];
const lessons = [
  { period: 1, subject: "Math" },
  { period: 2, subject: "English" },
  { period: 3, subject: "History" },
];
const at = (hm: string, s = 0) => { const [h, m] = hm.split(":").map(Number); return [h * 60 + m, s] as const; };

describe("getLessonState", () => {
  it("before first lesson", () => {
    const st = getLessonState(...at("07:30"), bells, lessons);
    expect(st).toMatchObject({ kind: "before_school", next: { subject: "Math", startsIn: 1800 } });
  });
  it("during a lesson, with remaining time and next lesson", () => {
    const st = getLessonState(...at("08:10", 30), bells, lessons);
    expect(st).toMatchObject({ kind: "lesson", current: { subject: "Math" }, remaining: 34 * 60 + 30, next: { subject: "English" } });
  });
  it("lesson end boundary is exclusive (break starts)", () => {
    expect(getLessonState(...at("08:45"), bells, lessons)).toMatchObject({ kind: "break", next: { subject: "English", startsIn: 600 } });
  });
  it("lesson start boundary is inclusive", () => {
    expect(getLessonState(...at("08:55"), bells, lessons)).toMatchObject({ kind: "lesson", current: { subject: "English" } });
  });
  it("skips cancelled lessons", () => {
    const st = getLessonState(...at("08:50"), bells, [lessons[0], { ...lessons[1], cancelled: true }, lessons[2]]);
    expect(st).toMatchObject({ kind: "break", next: { subject: "History" } });
  });
  it("after school", () => {
    expect(getLessonState(...at("15:00"), bells, lessons).kind).toBe("after_school");
  });
  it("no lessons (e.g. Sunday)", () => {
    expect(getLessonState(...at("09:00"), bells, []).kind).toBe("no_lessons");
  });
  it("ignores lessons without a bell period", () => {
    expect(getLessonState(...at("09:00"), bells, [{ period: 9, subject: "X" }]).kind).toBe("no_lessons");
  });
});

describe("zonedNow", () => {
  it("converts UTC to Tashkent time (UTC+5) and ISO weekday", () => {
    const z = zonedNow(new Date("2026-11-16T03:10:20Z")); // Monday 08:10:20 in Tashkent
    expect(z).toEqual({ isoDate: "2026-11-16", weekday: 1, minutes: 8 * 60 + 10, seconds: 20 });
  });
  it("handles the date rollover", () => {
    const z = zonedNow(new Date("2026-11-15T20:30:00Z")); // Monday 01:30 in Tashkent, still Sunday in UTC
    expect(z.weekday).toBe(1);
    expect(z.isoDate).toBe("2026-11-16");
  });
});

describe("formatDuration", () => {
  it("formats minutes and hours", () => {
    expect(formatDuration(65)).toBe("01:05");
    expect(formatDuration(3725)).toBe("1:02:05");
    expect(formatDuration(-5)).toBe("00:00");
  });
});
