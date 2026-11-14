import { describe, expect, it } from "vitest";
import { buildSystemPrompt, siteGuide } from "./ai";

describe("AI assistant prompt", () => {
  const src = [{ kind: "note" as const, id: "1", title: "Adding fractions", excerpt: "Find the LCM…", grade: 5 }];
  it("adapts to the grade and lists only approved sources", () => {
    const p = buildSystemPrompt({ role: "student", grade: 5, locale: "uz", mode: "learn" }, src);
    expect(p).toContain("Grade 5");
    expect(p).toContain("[1] Study note: Adding fractions");
    expect(p).toContain("Uzbek (Latin script)");
    expect(p).toMatch(/Never invent textbooks/);
    expect(p).toMatch(/no access to marks/);
  });
  it("says when nothing approved matched", () => {
    expect(buildSystemPrompt({ role: "student", grade: 9, locale: "en", mode: "learn" }, [])).toContain("do not cite school materials");
  });
  it("teacher mode asks for review before use", () => {
    expect(buildSystemPrompt({ role: "teacher", grade: null, locale: "ru", mode: "teacher" }, [])).toMatch(/reviewed by the teacher/);
  });
});

describe("site guide", () => {
  it("finds pages in all three languages", () => {
    expect(siteGuide("Where can I find my marks?")[0].href).toBe("/portal/journal");
    expect(siteGuide("Uy vazifasini qanday topshiraman?")[0].href).toBe("/portal/homework");
    expect(siteGuide("Где расписание?")[0].href).toBe("/portal/timetable");
    expect(siteGuide("hello")).toEqual([]);
  });
});
