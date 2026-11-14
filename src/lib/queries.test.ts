import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { weekDates } from "./queries";

describe("weekDates", () => {
  it("returns Monday–Saturday of the week", () => {
    expect(weekDates("2026-11-18")).toEqual(["2026-11-16", "2026-11-17", "2026-11-18", "2026-11-19", "2026-11-20", "2026-11-21"]);
    expect(weekDates("2026-11-22")[0]).toBe("2026-11-16"); // Sunday belongs to the same week
  });
});
