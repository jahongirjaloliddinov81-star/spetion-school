import { describe, expect, it } from "vitest";
import { orderWidgets } from "./widgets";

describe("orderWidgets", () => {
  const defaults = ["a", "b", "c"];
  it("uses defaults when nothing saved", () => {
    expect(orderWidgets(null, defaults)).toEqual([{ id: "a", visible: true }, { id: "b", visible: true }, { id: "c", visible: true }]);
  });
  it("keeps saved order and visibility, drops unknown, appends new", () => {
    expect(orderWidgets([{ id: "c", visible: false }, { id: "zz", visible: true }, { id: "a", visible: true }], defaults))
      .toEqual([{ id: "c", visible: false }, { id: "a", visible: true }, { id: "b", visible: true }]);
  });
  it("ignores duplicates", () => {
    expect(orderWidgets([{ id: "a", visible: true }, { id: "a", visible: false }], defaults).filter((w) => w.id === "a")).toHaveLength(1);
  });
});
