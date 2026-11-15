// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { NoteMarkdown } from "./NoteMarkdown";

describe("NoteMarkdown (private notes)", () => {
  it("shows private images through the signed link only", () => {
    render(<NoteMarkdown body={"![diagram](personal:u1/a.png)\n\n![other](personal:u2/b.png)"} links={{ "u1/a.png": "https://signed.example/a" }} />);
    expect(screen.getByAltText("diagram")).toHaveAttribute("src", "https://signed.example/a");
    // an image without a link (e.g. someone else's file) gets no address at all
    expect(screen.getByAltText("other")).not.toHaveAttribute("src", expect.stringContaining("u2"));
  });

  it("never renders raw HTML or javascript: links (no script injection)", () => {
    const { container } = render(<NoteMarkdown body={'<img src=x onerror="alert(1)"><script>alert(2)</script>\n\n[click](javascript:alert(3))'} links={{}} />);
    expect(container.querySelector("script")).toBeNull();
    expect(container.querySelector("img[onerror]")).toBeNull();
    expect(container.querySelector("a")?.getAttribute("href") ?? "").not.toContain("javascript:");
  });

  it("renders formulas", () => {
    const { container } = render(<NoteMarkdown body={"$a^2+b^2=c^2$"} links={{}} />);
    expect(container.querySelector(".katex")).not.toBeNull();
  });
});
