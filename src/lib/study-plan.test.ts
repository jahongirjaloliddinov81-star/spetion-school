import { describe, expect, it } from "vitest";
import { acceptAiPlan, buildStudyPlan, subjectAverages, type PlanTexts } from "./study-plan";

const texts: PlanTexts = {
  examReview: (e) => `Review ${e}`, examPractice: (e) => `Practice ${e}`,
  weakSubject: (s) => `Extra ${s}`, keepUp: (s) => `Revise ${s}`,
};
const names: Record<string, string> = { m: "Maths", p: "Physics", e: "English" };

describe("subjectAverages", () => {
  it("averages each subject in percent and ignores zero max", () => {
    expect(subjectAverages([
      { subjectId: "m", score: 3, max: 5 }, { subjectId: "m", score: 4, max: 5 }, { subjectId: "p", score: 9, max: 10 }, { subjectId: "p", score: 1, max: 0 },
    ])).toEqual([{ subjectId: "m", percent: 70, count: 2 }, { subjectId: "p", percent: 90, count: 1 }]);
  });
});

describe("buildStudyPlan", () => {
  it("plans review and practice before upcoming exams, soonest first", () => {
    const plan = buildStudyPlan({
      today: "2026-11-15", subjectName: (id) => names[id], texts,
      exams: [{ title: "Physics test", subjectId: "p", date: "2026-11-25" }, { title: "Maths quiz", subjectId: "m", date: "2026-11-17" }],
      averages: [],
    });
    expect(plan.map((p) => [p.title, p.dueOn])).toEqual([
      ["Review Maths quiz", "2026-11-16"], ["Practice Maths quiz", "2026-11-16"],
      ["Review Physics test", "2026-11-22"], ["Practice Physics test", "2026-11-24"],
    ]);
  });

  it("ignores past exams and exams more than 30 days away", () => {
    const plan = buildStudyPlan({
      today: "2026-11-15", subjectName: (id) => names[id], texts, averages: [],
      exams: [{ title: "Old", subjectId: "m", date: "2026-11-01" }, { title: "Far", subjectId: "m", date: "2027-01-30" }],
    });
    expect(plan).toEqual([]);
  });

  it("adds extra practice for weak subjects (with enough marks), weakest first, and caps the list", () => {
    const plan = buildStudyPlan({
      today: "2026-11-15", subjectName: (id) => names[id], texts, exams: [], max: 2,
      averages: [{ subjectId: "m", percent: 60, count: 4 }, { subjectId: "p", percent: 40, count: 3 }, { subjectId: "e", percent: 30, count: 1 }, { subjectId: "x", percent: 78, count: 5 }],
    });
    expect(plan.map((p) => p.title)).toEqual(["Extra Physics", "Extra Maths"]);
  });

  it("an exam on the same day still gets a practice goal due today", () => {
    const plan = buildStudyPlan({ today: "2026-11-15", subjectName: (id) => names[id], texts, averages: [], exams: [{ title: "Today", subjectId: null, date: "2026-11-15" }] });
    expect(plan).toEqual([{ title: "Practice Today", subjectId: null, dueOn: "2026-11-15", reason: "exam" }]);
  });
});

describe("acceptAiPlan", () => {
  const base = buildStudyPlan({ today: "2026-11-15", subjectName: (id) => names[id], texts, exams: [], averages: [{ subjectId: "m", percent: 50, count: 3 }] });
  it("accepts a valid rewrite", () => {
    expect(acceptAiPlan([{ title: "Fractions practice, 20 min", subjectId: "m", dueOn: "2026-11-18", reason: "weak" }], base, "2026-11-15"))
      .toEqual([{ title: "Fractions practice, 20 min", subjectId: "m", dueOn: "2026-11-18", reason: "weak" }]);
  });
  it("rejects invented subjects, bad shapes and drops out-of-range dates", () => {
    expect(acceptAiPlan([{ title: "Chess", subjectId: "chess" }], base, "2026-11-15")).toBeNull();
    expect(acceptAiPlan("not a list", base, "2026-11-15")).toBeNull();
    expect(acceptAiPlan([{ title: "Maths", subjectId: "m", dueOn: "2030-01-01" }], base, "2026-11-15")?.[0].dueOn).toBeNull();
  });
});
