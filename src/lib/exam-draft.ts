/** Exam question drafts (shared by the server page and the client builder). */
export type QType = "single" | "multiple" | "true_false" | "short" | "long" | "numeric" | "matching" | "fill_blank";
export const blanksIn = (prompt: string) => Math.max(1, (prompt.match(/__+/g) ?? []).length);

export interface Draft {
  type: QType; prompt: string; points: number;
  choices: { text: string; correct: boolean }[];   // single / multiple
  tf: boolean; numeric: string; tolerance: string; accepted: string; blanks: string[];
  pairs: { left: string; right: string }[]; extraRight: string;
}
export const TYPES: QType[] = ["single", "multiple", "true_false", "short", "long", "numeric", "matching", "fill_blank"];
export const emptyDraft = (type: QType = "single"): Draft => ({ type, prompt: "", points: 1, choices: [{ text: "", correct: true }, { text: "", correct: false }],
  tf: true, numeric: "", tolerance: "0", accepted: "", blanks: [""], pairs: [{ left: "", right: "" }, { left: "", right: "" }], extraRight: "" });

export const letters = "abcdefghij";
export function toPayload(d: Draft) {
  const base = { type: d.type, prompt: d.prompt, points: d.points };
  switch (d.type) {
    case "single": case "multiple": {
      const options = d.choices.filter((c) => c.text.trim()).map((c, i) => ({ id: letters[i], text: c.text.trim(), correct: c.correct }));
      return { ...base, options: options.map(({ id, text }) => ({ id, text })),
        answer: d.type === "single" ? { choice: options.find((o) => o.correct)?.id ?? "a" } : { choices: options.filter((o) => o.correct).map((o) => o.id) } };
    }
    case "true_false": return { ...base, options: [], answer: { value: d.tf } };
    case "numeric": return { ...base, options: [], answer: { value: Number(d.numeric.replace(",", ".")), tolerance: Number(d.tolerance.replace(",", ".")) || 0 } };
    case "short": return { ...base, options: [], answer: { accepted: d.accepted.split(/\n|;/).map((s) => s.trim()).filter(Boolean) } };
    case "fill_blank": return { ...base, options: [], answer: { blanks: d.blanks.slice(0, blanksIn(d.prompt)).map((b) => b.split("|").map((s) => s.trim()).filter(Boolean)) } };
    case "matching": {
      const pairs = d.pairs.filter((p) => p.left.trim() && p.right.trim());
      const rights = [...new Set([...pairs.map((p) => p.right.trim()), ...d.extraRight.split(";").map((s) => s.trim()).filter(Boolean)])];
      const left = pairs.map((p, i) => ({ id: `l${i + 1}`, text: p.left.trim() }));
      const right = rights.map((r, i) => ({ id: `r${i + 1}`, text: r }));
      return { ...base, options: { left, right }, answer: { pairs: Object.fromEntries(pairs.map((p, i) => [`l${i + 1}`, right.find((r) => r.text === p.right.trim())!.id])) } };
    }
    default: return { ...base, options: [], answer: {} };
  }
}
