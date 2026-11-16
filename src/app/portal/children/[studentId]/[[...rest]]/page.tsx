import { redirect } from "next/navigation";

export const metadata = { title: "My child" };

/** Parent deep links from notifications: /portal/children/<id>/journal?mark=… → /portal/journal?child=<id>&mark=… */
export default async function ChildRedirect({ params, searchParams }: { params: Promise<{ studentId: string; rest?: string[] }>; searchParams: Promise<Record<string, string>> }) {
  const { studentId, rest } = await params;
  const q = new URLSearchParams(await searchParams);
  q.set("child", studentId);
  redirect(`/portal/${(rest ?? []).map(encodeURIComponent).join("/")}?${q}`);
}
