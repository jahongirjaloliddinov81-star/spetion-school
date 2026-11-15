"use client";
import { useReportError } from "./ErrorReporter";

/** Last-resort error page (the whole layout failed), so it cannot use translations or the design system. */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useReportError(error);
  return (
    <html lang="uz">
      <body style={{ fontFamily: "system-ui, sans-serif", display: "grid", placeItems: "center", minHeight: "100dvh", margin: 0, background: "#F7F9FC", color: "#172B4D" }}>
        <main style={{ maxWidth: 420, padding: 24, textAlign: "center" }}>
          <h1 style={{ fontSize: 20 }}>Xatolik yuz berdi · Something went wrong · Произошла ошибка</h1>
          {error.digest && <p style={{ fontFamily: "monospace", fontSize: 12, color: "#64748B" }}>{error.digest}</p>}
          <button onClick={reset} style={{ marginTop: 16, padding: "10px 18px", borderRadius: 10, border: 0, background: "#D7102F", color: "#fff", fontWeight: 600, cursor: "pointer" }}>
            Qayta urinish · Try again · Повторить
          </button>
        </main>
      </body>
    </html>
  );
}
