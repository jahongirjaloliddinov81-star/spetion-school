import type { Instrumentation } from "next";

/**
 * Server-side error monitoring: every unhandled error while rendering a page,
 * running a server action or an API route is stored in `error_events`
 * (visible to administrators under Admin → Error log). No personal data:
 * only the message, the error digest and the path without query string.
 */
export const onRequestError: Instrumentation.onRequestError = async (err, request) => {
  try {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    if (!url || !key) return;
    const { cleanReport } = await import("@/lib/report-error");
    const e = err as { message?: string; digest?: string };
    const report = cleanReport({ message: e?.message ?? String(err), digest: e?.digest, path: request.path });
    if (!report) return;
    await fetch(`${url}/rest/v1/error_events`, {
      method: "POST",
      headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json", Prefer: "return=minimal" },
      body: JSON.stringify({ source: "server", message: report.message, digest: report.digest ?? null, path: report.path ?? null }),
      signal: AbortSignal.timeout(3000),
    });
  } catch {
    // never let error reporting itself break a request
  }
};
