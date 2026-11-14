import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

/** Marks one notification read, then opens the exact record it refers to. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data } = await supabase.from("notifications").select("link").eq("id", id).maybeSingle();
  if (data) await supabase.rpc("mark_notifications_read", { p_ids: [id] });
  const link = data?.link?.startsWith("/portal") ? data.link : "/portal/notifications";
  return NextResponse.redirect(new URL(link, request.url));
}
