// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { useState } from "react";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithIntl } from "@/test/render";
import { FilePicker } from "./FilePicker";
import { checkFiles } from "./attachments";

vi.mock("@/lib/supabase/client", () => ({ getBrowserClient: vi.fn() }));

function Harness() {
  const [files, setFiles] = useState<File[]>([]);
  return <FilePicker files={files} onChange={setFiles} />;
}

describe("message attachments", () => {
  it("adds chosen files and removes them again", async () => {
    renderWithIntl(<Harness />);
    const input = screen.getByLabelText("Attach files", { selector: "input" });
    await userEvent.upload(input, [new File(["a"], "homework.pdf", { type: "application/pdf" }), new File(["b"], "photo.png", { type: "image/png" })]);
    expect(screen.getByText("homework.pdf")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Remove homework.pdf" }));
    expect(screen.queryByText("homework.pdf")).not.toBeInTheDocument();
    expect(screen.getByText("photo.png")).toBeInTheDocument();
  });

  it("checks count, size and type before uploading", () => {
    const pdf = (size = 1) => new File(["x".repeat(size)], "a.pdf", { type: "application/pdf" });
    expect(checkFiles([pdf()])).toBeNull();
    expect(checkFiles([pdf(), pdf(), pdf(), pdf()])).toBe("tooMany");
    expect(checkFiles([new File(["x"], "a.exe", { type: "application/x-msdownload" })])).toBe("type");
    const big = pdf();
    Object.defineProperty(big, "size", { value: 11 * 1024 * 1024 });
    expect(checkFiles([big])).toBe("tooBig");
  });
});
