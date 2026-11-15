import { describe, expect, it } from "vitest";
import { cleanReport } from "./report-error";

describe("cleanReport", () => {
  it("drops query strings and replaces ids in the path", () => {
    expect(cleanReport({ message: "  boom\n here ", path: "/portal/children/00000000-0000-4000-a000-000000000001?tab=marks#x" }))
      .toEqual({ message: "boom here", digest: undefined, path: "/portal/children/:id" });
  });
  it("rejects empty messages and trims long ones", () => {
    expect(cleanReport({ message: "   " })).toBeNull();
    expect(cleanReport({ message: "x".repeat(5000) })?.message).toHaveLength(1000);
  });
});
