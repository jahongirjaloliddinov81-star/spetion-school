import { describe, expect, it } from "vitest";
import en from "../../messages/en.json";
import uz from "../../messages/uz.json";
import ru from "../../messages/ru.json";

type Tree = { [k: string]: string | Tree };
const flat = (t: Tree, p = ""): Record<string, string> =>
  Object.entries(t).reduce((acc, [k, v]) => (typeof v === "string" ? { ...acc, [p + k]: v } : { ...acc, ...flat(v, `${p}${k}.`) }), {});
const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe("translations", () => {
  const base = flat(en as Tree);
  for (const [name, msgs] of Object.entries({ uz, ru })) {
    const f = flat(msgs as Tree);
    it(`${name} has exactly the same keys as English`, () => {
      expect(Object.keys(f).filter((k) => !(k in base))).toEqual([]);
      expect(Object.keys(base).filter((k) => !(k in f))).toEqual([]);
    });
    it(`${name} has no empty strings`, () => {
      expect(Object.entries(f).filter(([, v]) => v.trim() === "").map(([k]) => k)).toEqual([]);
    });
    it(`${name} uses the same {placeholders}`, () => {
      const bad = Object.keys(base).filter((k) => k in f && placeholders(base[k]).join() !== placeholders(f[k]).join());
      expect(bad).toEqual([]);
    });
    it(`${name} avoids ASCII apostrophes (ICU escape character)`, () => {
      expect(Object.entries(f).filter(([, v]) => v.includes("'")).map(([k]) => k)).toEqual([]);
    });
  }
});
