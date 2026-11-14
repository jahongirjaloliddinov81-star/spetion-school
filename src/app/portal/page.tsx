import { getTranslations } from "next-intl/server";
import { Alert } from "@/components/ui";
import { requireSession, resolveStudent } from "@/lib/session";
import { StudentDashboard } from "./_dashboards/StudentDashboard";
import { TeacherDashboard } from "./_dashboards/TeacherDashboard";
import { LeadershipDashboard } from "./_dashboards/LeadershipDashboard";

export const metadata = { title: "Dashboard" };

export default async function PortalHome({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const s = await requireSession();
  const t = await getTranslations("common");
  const denied = sp.denied ? <div className="mb-4"><Alert tone="warning">{t("denied")}</Alert></div> : null;
  const role = s.profile.role;
  if (role === "student" || role === "parent") {
    if (role === "parent" && sp.nochild) return <Alert tone="warning">{t("noChildren")}</Alert>;
    const r = await resolveStudent(sp.child);
    return <>{denied}<StudentDashboard supabase={r.supabase} profile={r.profile} prefs={r.prefs} studentId={r.studentId} linkedChildren={r.children} /></>;
  }
  if (role === "teacher") return <>{denied}<TeacherDashboard supabase={s.supabase} profile={s.profile} prefs={s.prefs} /></>;
  return <>{denied}<LeadershipDashboard supabase={s.supabase} profile={s.profile} prefs={s.prefs} /></>;
}
