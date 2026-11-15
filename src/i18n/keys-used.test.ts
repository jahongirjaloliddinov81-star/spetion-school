import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import en from "../../messages/en.json";

/**
 * Every translation key used in the code must exist in the message files.
 * (messages.test.ts already checks that en, uz and ru have the same keys.)
 *
 * Finds `const x = useTranslations("ns")` / `await getTranslations("ns")` (or no namespace)
 * and then every `x("literal.key")` / `x.rich("…")` call with a plain string literal.
 * Template-literal keys like t(`kind.${k}`) are dynamic and checked by their own tests.
 */
function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) return files(p);
    return /\.(tsx?)$/.test(f) && !/\.test\./.test(f) ? [p] : [];
  });
}

function has(obj: unknown, path: string): boolean {
  let cur: unknown = obj;
  for (const part of path.split(".")) {
    if (cur && typeof cur === "object" && part in (cur as Record<string, unknown>)) cur = (cur as Record<string, unknown>)[part];
    else return false;
  }
  return typeof cur === "string";
}

describe("translation keys used in code", () => {
  it("all exist in messages/en.json", () => {
    const missing: string[] = [];
    for (const file of files(join(__dirname, ".."))) {
      const src = readFileSync(file, "utf8");
      // one variable name can be declared in several components of the same file with different namespaces
      const vars = new Map<string, Set<string>>();
      const decl = /(?:const|let)\s+(\w+)\s*=\s*(?:await\s+)?(?:useTranslations|getTranslations)\(\s*(?:"([\w.]*)")?\s*\)/g;
      for (const m of src.matchAll(decl)) vars.set(m[1], (vars.get(m[1]) ?? new Set()).add(m[2] ?? ""));
      for (const [v, namespaces] of vars) {
        const call = new RegExp(`\\b${v}(?:\\.rich|\\.markup)?\\(\\s*"([\\w.]+)"`, "g");
        for (const m of src.matchAll(call)) {
          const keys = [...namespaces].map((ns) => (ns ? `${ns}.${m[1]}` : m[1]));
          if (!keys.some((k) => has(en, k))) missing.push(`${file.replace(/.*\/src\//, "src/")}: ${keys.join(" | ")}`);
        }
      }
    }
    expect([...new Set(missing)].sort()).toEqual([]);
  });
});
