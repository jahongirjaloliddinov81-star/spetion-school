import type { Role } from "./types";

export const DEFAULT_WIDGETS: Record<Role, string[]> = {
  student: ["clock", "stats", "marks", "homework", "exams", "goals", "quick", "announcements", "notifications"],
  parent: ["clock", "stats", "marks", "homework", "exams", "quick", "announcements", "notifications"],
  teacher: ["today", "stats", "reviews", "consultations", "announcements"],
  director: ["stats", "performance", "tickets", "links"],
  admin: ["stats", "performance", "tickets", "audit"],
};

export interface WidgetPref { id: string; visible: boolean }

/** Saved order first (unknown ids dropped), then any widgets added since the user saved. */
export function orderWidgets(saved: WidgetPref[] | null | undefined, defaults: string[]): WidgetPref[] {
  const known = new Set(defaults);
  const out: WidgetPref[] = [];
  const seen = new Set<string>();
  for (const w of saved ?? []) {
    if (known.has(w.id) && !seen.has(w.id)) { out.push({ id: w.id, visible: w.visible !== false }); seen.add(w.id); }
  }
  for (const id of defaults) if (!seen.has(id)) out.push({ id, visible: true });
  return out;
}
