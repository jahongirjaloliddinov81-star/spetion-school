// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithIntl } from "@/test/render";

const suggestPlan = vi.fn();
const addGoal = vi.fn();
vi.mock("./actions", () => ({ suggestPlan: () => suggestPlan(), addGoal: (f: FormData) => addGoal(f) }));
const { PlanSuggestions } = await import("./PlanSuggestions");

describe("PlanSuggestions (optional study plan)", () => {
  it("shows suggestions and adds only the one the student picks", async () => {
    suggestPlan.mockResolvedValue({ suggestions: [
      { title: "Review topics for Fractions quiz", subjectId: "m", dueOn: "2026-11-20", reason: "exam" },
      { title: "Extra practice: Physics", subjectId: "p", dueOn: "2026-11-18", reason: "weak" },
    ] });
    addGoal.mockResolvedValue(undefined);
    renderWithIntl(<PlanSuggestions subjectNames={{ m: "Mathematics", p: "Physics" }} />);
    expect(addGoal).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: /Suggest a plan/ }));
    expect(await screen.findByText("Review topics for Fractions quiz")).toBeInTheDocument();
    expect(screen.getByText("Needs practice")).toBeInTheDocument();
    expect(addGoal).not.toHaveBeenCalled();   // nothing is saved automatically

    await userEvent.click(screen.getAllByRole("button", { name: /Add/ })[1]);
    await waitFor(() => expect(addGoal).toHaveBeenCalledTimes(1));
    const form = addGoal.mock.calls[0][0] as FormData;
    expect(form.get("title")).toBe("Extra practice: Physics");
    expect(form.get("dueOn")).toBe("2026-11-18");
    expect(await screen.findByText("Added")).toBeInTheDocument();
  });

  it("says so when there is nothing to suggest", async () => {
    suggestPlan.mockResolvedValue({ suggestions: [] });
    renderWithIntl(<PlanSuggestions subjectNames={{}} />);
    await userEvent.click(screen.getByRole("button", { name: /Suggest a plan/ }));
    expect(await screen.findByText(/No suggestions right now/)).toBeInTheDocument();
  });
});
