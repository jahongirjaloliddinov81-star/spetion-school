// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { Inbox } from "lucide-react";
import { Alert, Button, EmptyState, Field, Input, Progress } from "./index";

describe("UI kit", () => {
  it("alerts are announced to screen readers", () => {
    render(<Alert tone="success">Saved</Alert>);
    expect(screen.getByRole("status")).toHaveTextContent("Saved");
  });
  it("fields connect their label to the input", () => {
    render(<Field label="Title" htmlFor="t"><Input id="t" /></Field>);
    expect(screen.getByLabelText("Title")).toBeInstanceOf(HTMLInputElement);
  });
  it("progress exposes its value", () => {
    render(<Progress value={40} label="Read" />);
    expect(screen.getByRole("progressbar", { name: "Read" })).toHaveAttribute("aria-valuenow", "40");
  });
  it("empty states show title and text; disabled buttons are disabled", () => {
    render(<><EmptyState icon={Inbox} title="Nothing here" text="Add something" /><Button disabled>Go</Button></>);
    expect(screen.getByText("Nothing here")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Go" })).toBeDisabled();
  });
});
