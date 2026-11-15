/** Shared rules for error reports (used on the server and in the browser). */
export interface ErrorReport { message: string; digest?: string; path?: string }

/** Keeps only the path (no query string or hash, which may contain personal data) and trims everything. */
export function cleanReport(r: Partial<ErrorReport>): ErrorReport | null {
  const message = String(r.message ?? "").replace(/\s+/g, " ").trim().slice(0, 1000);
  if (!message) return null;
  const digest = r.digest ? String(r.digest).slice(0, 100) : undefined;
  let path = r.path ? String(r.path) : undefined;
  if (path) {
    path = path.split(/[?#]/)[0].slice(0, 300);
    // hide ids in the path: /portal/children/1234-... -> /portal/children/:id
    path = path.replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, ":id");
  }
  return { message, digest, path };
}
