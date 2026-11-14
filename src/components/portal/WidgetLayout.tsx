import type { ReactNode } from "react";
import { orderWidgets, type WidgetPref } from "@/lib/widgets";

/** Renders dashboard widgets in the user's saved order, hiding those they switched off. */
export function WidgetLayout({ saved, defaults, items, full = [] }: { saved?: WidgetPref[] | null; defaults: string[]; items: Record<string, ReactNode>; full?: string[] }) {
  const visible = orderWidgets(saved, defaults).filter((w) => w.visible && items[w.id]);
  const wide = new Set(full);
  const out: ReactNode[] = [];
  let group: ReactNode[] = [];
  const flush = () => { if (group.length) out.push(<div key={`g${out.length}`} className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{group}</div>); group = []; };
  for (const w of visible) {
    if (wide.has(w.id)) { flush(); out.push(<section key={w.id}>{items[w.id]}</section>); }
    else group.push(<section key={w.id}>{items[w.id]}</section>);
  }
  flush();
  return <>{out}</>;
}
