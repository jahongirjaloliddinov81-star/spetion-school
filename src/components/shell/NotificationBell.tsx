"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Bell } from "lucide-react";
import { getBrowserClient } from "@/lib/supabase/client";

/** Live unread counter via Supabase Realtime (RLS limits rows to the signed-in user). */
export function NotificationBell({ userId, initialUnread }: { userId: string; initialUnread: number }) {
  const t = useTranslations("nav");
  const router = useRouter();
  const [unread, setUnread] = useState(initialUnread);
  const [toast, setToast] = useState<{ title: string; link: string | null } | null>(null);
  useEffect(() => { setUnread(initialUnread); }, [initialUnread]);

  useEffect(() => {
    const supabase = getBrowserClient();
    const channel = supabase
      .channel(`notifications:${userId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${userId}` },
        (payload: { new: Record<string, unknown> }) => {
          const row = payload.new as unknown as { title: string; link: string | null };
          setUnread((u) => u + 1);
          setToast(row);
          router.refresh();
          setTimeout(() => setToast(null), 6000);
        })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [userId, router]);

  return (
    <>
      <Link href="/portal/notifications" className="relative grid size-10 place-items-center rounded-full border border-line bg-surface hover:border-line-strong">
        <Bell className="size-[18px]" aria-hidden /><span className="sr-only">{t("notifications")}</span>
        {unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 grid min-w-5 place-items-center rounded-full bg-primary-fill px-1 text-[0.65rem] font-bold text-white ring-2 ring-surface">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </Link>
      {toast && (
        <div role="status" aria-live="polite" className="card animate-rise fixed bottom-20 right-4 z-50 w-80 shadow-lift lg:bottom-6">
          <p className="text-xs font-semibold text-primary">{t("notifications")}</p>
          {toast.link ? <Link href={toast.link} className="mt-1 block text-sm font-medium hover:underline" onClick={() => setToast(null)}>{toast.title}</Link>
            : <p className="mt-1 text-sm font-medium">{toast.title}</p>}
        </div>
      )}
    </>
  );
}
