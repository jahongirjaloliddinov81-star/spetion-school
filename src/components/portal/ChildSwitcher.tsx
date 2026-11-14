"use client";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { Avatar } from "@/components/ui";
import { cn } from "@/lib/cn";

export function ChildSwitcher({ items, current }: { items: { id: string; full_name: string }[]; current: string }) {
  const t = useTranslations("parent");
  const router = useRouter();
  const path = usePathname();
  const sp = useSearchParams();
  if (items.length < 2) return null;
  return (
    <div role="tablist" aria-label={t("chooseChild")} className="mb-6 flex flex-wrap gap-2">
      {items.map((c) => (
        <button key={c.id} role="tab" aria-selected={c.id === current}
          onClick={() => { const q = new URLSearchParams(sp); q.set("child", c.id); router.push(`${path}?${q}`); }}
          className={cn("flex items-center gap-2 rounded-full border py-1 pl-1 pr-4 text-sm font-medium transition-colors",
            c.id === current ? "border-primary bg-primary-soft text-primary" : "border-line bg-surface hover:border-line-strong")}>
          <Avatar name={c.full_name} className="size-7" />{c.full_name}
        </button>
      ))}
    </div>
  );
}
