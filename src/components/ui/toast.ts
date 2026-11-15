/** Fire a short confirmation message (shown by <Toaster />). */
export type ToastKind = "saved" | "done";
export function toast(kind: ToastKind) {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("spetion:toast", { detail: kind }));
}
