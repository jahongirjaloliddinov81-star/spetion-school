import { NextResponse, type NextRequest } from "next/server";
import { cleanReport } from "@/lib/report-error";
import { createClient } from "@/lib/supabase/server";

/** Receives error reports from the browser and stores them for administrators (rate limited in the database). */
export async function POST(req: NextRequest) {
  const report = cleanReport((await req.json().catch(() => ({}))) as Record<string, string>);
  if (!report) return NextResponse.json({ ok: false }, { status: 400 });
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  await supabase.from("error_events").insert({
    source: "client", message: report.message, digest: report.digest ?? null, path: report.path ?? null,
    user_id: user?.id ?? null, user_agent: (req.headers.get("user-agent") ?? "").slice(0, 300),
  });
  return NextResponse.json({ ok: true });
}
