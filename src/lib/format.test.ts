import { describe, expect, it } from "vitest";
import { avg5, className, markTone, pick, schoolToday } from "./format";

describe("format helpers", () => {
  it("picks a translation with fallback", () => {
    expect(pick({ en: "Maths", uz: "Matematika" }, "ru")).toBe("Matematika");
    expect(pick({ en: "Maths", uz: "Matematika" }, "en")).toBe("Maths");
    expect(pick(null, "en")).toBe("");
  });
  it("normalises averages to a 5-point scale", () => {
    expect(avg5([{ score: 5, max_score: 5 }, { score: 8, max_score: 10 }])).toBe(4.5);
    expect(avg5([])).toBeNull();
  });
  it("chooses a mark tone", () => {
    expect(markTone(5)).toBe("success");
    expect(markTone(4)).toBe("primary");
    expect(markTone(3)).toBe("warning");
    expect(markTone(2)).toBe("danger");
  });
  it("formats class names and school date", () => {
    expect(className({ grade: 5, letter: "A" })).toBe("5-A");
    expect(schoolToday(new Date("2026-11-15T20:00:00Z"))).toBe("2026-11-16");
  });
});
