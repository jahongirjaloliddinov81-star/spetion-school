import { describe, expect, it } from "vitest";
import { isStaticMedia, staticMediaUrl } from "./media";

describe("static media", () => {
  it("accepts only bundled demo files", () => {
    expect(isStaticMedia("demo/gallery-sports.svg")).toBe(true);
    expect(isStaticMedia("demo/worksheet-motion.pdf")).toBe(true);
    expect(isStaticMedia("3f0c2a7e-1111-4222-8333-444455556666.jpg")).toBe(false);
    expect(isStaticMedia("demo/../secret.pdf")).toBe(false);
    expect(isStaticMedia("https://evil.example/x.svg")).toBe(false);
    expect(isStaticMedia(null)).toBe(false);
  });
  it("maps to the public folder", () => {
    expect(staticMediaUrl("demo/news-sports-day.svg")).toBe("/demo/news-sports-day.svg");
  });
});
