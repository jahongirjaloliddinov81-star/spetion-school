import { Shell } from "@/components/shell/Shell";
import { redirect } from "next/navigation";
import { requireSession } from "@/lib/session";

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const s = await requireSession();
  // accounts handed out by the school: the student fills in their details on first sign-in
  if (s.profile.role === "student" && s.profile.profile_completed === false) redirect("/welcome");
  const { count } = await s.supabase.from("notifications").select("id", { count: "exact", head: true }).is("read_at", null);
  return (
    <Shell role={s.profile.role} userId={s.profile.id} fullName={s.profile.full_name}
      collapsed={s.prefs?.sidebar_collapsed ?? false} unread={count ?? 0}>
      {children}
    </Shell>
  );
}
