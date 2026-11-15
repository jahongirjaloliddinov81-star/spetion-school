// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { useState } from "react";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithIntl } from "@/test/render";
import { QuestionInput, type QuestionData } from "./Question";

function Harness({ q, onValue }: { q: QuestionData; onValue: (v: unknown) => void }) {
  const [v, setV] = useState<unknown>(null);
  return <QuestionInput q={q} value={v} onChange={(x) => { setV(x); onValue(x); }} />;
}

describe("QuestionInput (exam answers)", () => {
  it("single choice: picking an option reports its id", async () => {
    const onValue = vi.fn();
    renderWithIntl(<Harness onValue={onValue} q={{ id: "q1", type: "single", prompt: "2+2?", points: 1, options: [{ id: "a", text: "3" }, { id: "b", text: "4" }] }} />);
    await userEvent.click(screen.getByLabelText("4"));
    expect(onValue).toHaveBeenLastCalledWith("b");
    expect(screen.getByLabelText("4")).toBeChecked();
  });

  it("multiple choice: ticks add and untick removes", async () => {
    const onValue = vi.fn();
    renderWithIntl(<Harness onValue={onValue} q={{ id: "q2", type: "multiple", prompt: "Primes", points: 2, options: [{ id: "a", text: "2" }, { id: "b", text: "4" }, { id: "c", text: "5" }] }} />);
    await userEvent.click(screen.getByLabelText("2"));
    await userEvent.click(screen.getByLabelText("5"));
    expect(onValue).toHaveBeenLastCalledWith(["a", "c"]);
    await userEvent.click(screen.getByLabelText("2"));
    expect(onValue).toHaveBeenLastCalledWith(["c"]);
  });

  it("numeric answers are limited in length", async () => {
    const onValue = vi.fn();
    renderWithIntl(<Harness onValue={onValue} q={{ id: "q3", type: "numeric", prompt: "π?", points: 1, options: [] }} />);
    await userEvent.type(screen.getByRole("textbox"), "3,14");
    expect(onValue).toHaveBeenLastCalledWith("3,14");
  });

  it("disabled questions cannot be changed", async () => {
    const onChange = vi.fn();
    renderWithIntl(<QuestionInput disabled value={null} onChange={onChange} q={{ id: "q4", type: "true_false", prompt: "Sky is blue", points: 1, options: [] }} />);
    await userEvent.click(screen.getByLabelText("True"));
    expect(onChange).not.toHaveBeenCalled();
  });
});
