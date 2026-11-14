import { describe, expect, it } from "vitest";
import { blanksIn, emptyDraft, toPayload } from "./exam-draft";

describe("exam question drafts", () => {
  it("builds answer keys for each type", () => {
    const s = { ...emptyDraft("single"), prompt: "Q", choices: [{ text: "x", correct: false }, { text: "y", correct: true }] };
    expect(toPayload(s)).toMatchObject({ options: [{ id: "a", text: "x" }, { id: "b", text: "y" }], answer: { choice: "b" } });
    const m = { ...emptyDraft("multiple"), prompt: "Q", choices: [{ text: "x", correct: true }, { text: "", correct: true }, { text: "z", correct: true }] };
    expect(toPayload(m).answer).toEqual({ choices: ["a", "b"] });   // empty options are dropped before lettering
    expect(toPayload({ ...emptyDraft("numeric"), prompt: "Q", numeric: "0,75", tolerance: "0.01" }).answer).toEqual({ value: 0.75, tolerance: 0.01 });
    expect(toPayload({ ...emptyDraft("short"), prompt: "Q", accepted: "denominator\n maxraj ;знаменатель" }).answer).toEqual({ accepted: ["denominator", "maxraj", "знаменатель"] });
    expect(toPayload({ ...emptyDraft("fill_blank"), prompt: "2/3 = __/6 = 8/__", blanks: ["4", "12 | twelve"] }).answer).toEqual({ blanks: [["4"], ["12", "twelve"]] });
    const mt = toPayload({ ...emptyDraft("matching"), prompt: "Q", pairs: [{ left: "4/8", right: "1/2" }, { left: "6/9", right: "2/3" }, { left: "10/20", right: "1/2" }], extraRight: "3/4" });
    expect(mt.options).toMatchObject({ left: [{ id: "l1" }, { id: "l2" }, { id: "l3" }], right: [{ text: "1/2" }, { text: "2/3" }, { text: "3/4" }] });
    expect(mt.answer).toEqual({ pairs: { l1: "r1", l2: "r2", l3: "r1" } });
  });
  it("counts blanks", () => { expect(blanksIn("a __ b ___ c")).toBe(2); expect(blanksIn("none")).toBe(1); });
});
