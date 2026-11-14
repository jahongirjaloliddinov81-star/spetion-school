"use client";
import { Printer } from "lucide-react";
export function PrintButton({ label }: { label: string }) {
  return <button onClick={() => window.print()} className="inline-flex items-center gap-1.5 rounded-full border border-line px-3 py-1 text-xs font-medium hover:bg-surface-2"><Printer className="size-3.5" />{label}</button>;
}
