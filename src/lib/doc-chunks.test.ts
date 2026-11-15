import { describe, expect, it } from "vitest";
import { CHUNK_SIZE, chunkText, normaliseText } from "./doc-chunks";

describe("document chunking", () => {
  it("normalises whitespace and line endings", () => {
    expect(normaliseText("a\r\n\r\n\r\n\r\nb   c\t d")).toBe("a\n\nb c d");
  });
  it("keeps short documents in one chunk", () => {
    expect(chunkText("Photosynthesis.\n\nPlants make glucose.")).toEqual(["Photosynthesis.\n\nPlants make glucose."]);
  });
  it("never exceeds the chunk size and keeps every word", () => {
    const para = "The cell is the basic unit of life. ".repeat(120);
    const text = `${para}\n\n${"Short paragraph.\n\n".repeat(40)}${"x".repeat(5000)}`;
    const chunks = chunkText(text);
    expect(chunks.every((c) => c.length <= CHUNK_SIZE)).toBe(true);
    expect(chunks.join(" ").replace(/\s+/g, "")).toBe(normaliseText(text).replace(/\s+/g, ""));
  });
  it("returns nothing for empty text", () => {
    expect(chunkText("   \n\n  ")).toEqual([]);
  });
});
