"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { LogOut, PanelLeftClose, PanelLeftOpen, Search } from "lucide-react";
import { cn } from "@/lib/cn";
import type { Role } from "@/lib/types";
import { Avatar } from "@/components/ui";
import { navFor, type NavItem } from "./nav";
import { NotificationBell } from "./NotificationBell";
import { LanguageSwitcher } from "./LanguageSwitcher";
import { InstallAppButton } from "./InstallApp";
import { Logo } from "./Logo";
import { Backdrop } from "./Backdrop";
import { setSidebarCollapsed, signOut } from "@/app/actions";

interface Props {
  role: Role; userId: string; fullName: string; collapsed: boolean; unread: number; children: React.ReactNode;
}

const isActive = (path: string, href: string) => (href === "/portal" ? path === "/portal" : path === href || path.startsWith(href + "/"));

export function Shell({ role, userId, fullName, collapsed: initialCollapsed, unread, children }: Props) {
  const t = useTranslations();
  const path = usePathname();
  const items = useMemo(() => navFor(role), [role]);
  const [collapsed, setCollapsed] = useState(initialCollapsed);
  // between 768 and 1024 px (tablets, zoomed-in windows) the side menu stays, icon-only
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 1023.98px)");
    const on = () => setNarrow(mq.matches);
    on(); mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  const compactSide = collapsed || narrow;
  const [mobileOpen, setMobileOpen] = useState(false);
  useEffect(() => { setMobileOpen(false); }, [path]);
  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setMobileOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mobileOpen]);

  const toggle = () => {
    setCollapsed((c) => { void setSidebarCollapsed(!c); return !c; });
  };
  const current = items.filter((i) => isActive(path, i.href)).sort((a, b) => b.href.length - a.href.length)[0];
  const groups: NavItem["group"][] = ["main", "learning", "school", "admin", "account"];

  const nav = (compact: boolean) => (
    <nav aria-label={t("nav.primary")} className="flex-1 space-y-5 overflow-y-auto px-3 pb-4">
      {groups.map((g) => {
        const list = items.filter((i) => i.group === g);
        if (!list.length) return null;
        return (
          <div key={g}>
            {!compact && <p className="px-3 pb-1.5 text-[0.7rem] font-semibold uppercase tracking-wider text-muted">{t(`nav.group.${g}`)}</p>}
            <ul className="space-y-0.5">
              {list.map((i) => {
                const active = current?.href === i.href;
                return (
                  <li key={i.href}>
                    <Link
                      href={i.href}
                      title={compact ? t(`nav.${i.key}`) : undefined}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "group relative flex items-center gap-3 rounded-[12px] px-3 py-2 text-sm font-medium transition-colors",
                        active ? "bg-primary-soft text-fg shadow-[inset_0_0_0_1px_rgb(239_35_60/0.25)] before:absolute before:-left-3 before:top-1.5 before:bottom-1.5 before:w-[3px] before:rounded-full before:bg-[var(--brand-red)]" : "text-muted hover:bg-white/[0.04] hover:text-fg",
                        compact && "justify-center px-0",
                      )}
                    >
                      <i.icon className={cn("size-[18px] shrink-0", active && "text-primary")} aria-hidden />
                      {!compact && <span className="truncate">{t(`nav.${i.key}`)}</span>}
                      {!compact && i.key === "notifications" && unread > 0 && (
                        <span className="ml-auto rounded-full bg-primary-fill px-1.5 text-[0.7rem] text-on-primary">{unread}</span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </nav>
  );

  return (
    <div className="flex min-h-dvh">
      <Backdrop />
      {/* Desktop sidebar */}
      <aside className={cn("glass sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-line transition-[width] duration-200 md:flex", compactSide ? "w-[76px]" : "w-64")}>
        <div className={cn("flex h-16 items-center px-4", compactSide && "justify-center px-0")}>
          {/* the logo opens / hides the menu at every width: on desktop it collapses the
              side menu, on tablets (icon-only menu) it opens the full menu over the page */}
          <LogoToggle compact={compactSide} expanded={!compactSide}
            label={compactSide ? t("nav.expand") : t("nav.collapse")}
            onClick={narrow ? () => setMobileOpen(true) : toggle} />
        </div>
        {nav(compactSide)}
        <div className="border-t border-line p-3">
          <UserMenu name={fullName} role={role} placement="sidebar" compact={compactSide} />
        </div>
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label={t("nav.primary")}>
          <div className="absolute inset-0 bg-navy/40 backdrop-blur-sm" onClick={() => setMobileOpen(false)} />
          <aside className="animate-rise absolute inset-y-0 left-0 flex w-[min(20rem,85vw)] flex-col border-r border-line bg-surface shadow-lift">
            <div className="flex h-16 items-center px-4">
              <LogoToggle compact={false} expanded label={t("nav.collapse")} onClick={() => setMobileOpen(false)} />
            </div>
            {nav(false)}
            <div className="border-t border-line p-3"><UserMenu name={fullName} role={role} placement="sidebar" /></div>
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="glass sticky top-0 z-40 border-b border-line">
          <div className="flex h-16 items-center gap-3 px-4 sm:px-6">
            <button type="button" onClick={() => setMobileOpen(true)} aria-expanded={mobileOpen} aria-label={t("nav.open")} title={t("nav.open")}
              className="rounded-[12px] transition-opacity hover:opacity-85 md:hidden"><Logo compact /></button>
            <nav aria-label={t("nav.breadcrumbs")} className="hidden min-w-0 text-sm md:block">
              <ol className="flex items-center gap-1.5 text-muted">
                <li><Link href="/portal" className="hover:text-fg">Spetion</Link></li>
                {current && current.href !== "/portal" && (<><li aria-hidden>/</li><li className="truncate font-medium text-fg">{t(`nav.${current.key}`)}</li></>)}
              </ol>
            </nav>
            <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
              <QuickSearch items={items} />
              <LanguageSwitcher />
              <InstallAppButton variant="icon" />
              <NotificationBell userId={userId} initialUnread={unread} />
            </div>
          </div>
        </header>
        <main id="main" className="mx-auto w-full max-w-[1400px] flex-1 px-4 pb-24 pt-6 sm:px-6 md:pb-10">{children}</main>
      </div>

      {/* Mobile bottom bar */}
      <nav aria-label={t("nav.quick")} className="glass fixed inset-x-0 bottom-0 z-40 border-t border-line pb-[env(safe-area-inset-bottom)] md:hidden">
        <ul className="grid grid-cols-5">
          <li className="grid place-items-center"><UserMenu name={fullName} role={role} placement="bar" /></li>
          {items.filter((i) => i.group === "main").slice(0, 3).concat(items.filter((i) => i.key === "notifications")).map((i) => (
            <li key={i.href}>
              <Link href={i.href} className={cn("flex flex-col items-center gap-0.5 py-2 text-[0.68rem] font-medium", current?.href === i.href ? "text-primary" : "text-muted")}>
                <i.icon className="size-5" aria-hidden />
                <span className="max-w-full truncate px-1">{t(`nav.${i.key}`)}</span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}

/** The Spetion logo as the one control that opens and hides the menu. */
function LogoToggle({ compact, expanded, label, onClick }: { compact: boolean; expanded: boolean; label: string; onClick: () => void }) {
  return (
    // accessible name = visible logo text + what the click does (WCAG "label in name")
    <button type="button" onClick={onClick} aria-expanded={expanded} title={label}
      className={cn("group/logo flex items-center gap-2 rounded-[14px] p-1 transition-colors hover:bg-white/[0.05]", !compact && "w-full justify-between")}>
      <span className="relative">
        <Logo compact={compact} /><span className="sr-only"> — {label}</span>
        {compact && (
          <span className="absolute inset-y-0 left-0 grid size-9 place-items-center rounded-[11px] bg-surface-2 text-fg opacity-0 transition-opacity group-hover/logo:opacity-100 group-focus-visible/logo:opacity-100" aria-hidden>
            <PanelLeftOpen className="size-5" />
          </span>
        )}
      </span>
      {!compact && <PanelLeftClose className="size-[18px] shrink-0 text-muted transition-colors group-hover/logo:text-fg" aria-hidden />}
    </button>
  );
}

function QuickSearch({ items }: { items: NavItem[] }) {
  const t = useTranslations();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setOpen(true); }
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  useEffect(() => { if (open) setTimeout(() => ref.current?.focus(), 10); else setQ(""); }, [open]);
  const results = items.filter((i) => t(`nav.${i.key}`).toLowerCase().includes(q.toLowerCase()));
  return (
    <>
      <button onClick={() => setOpen(true)} className="flex h-10 items-center gap-2 rounded-full border border-line bg-white/[0.03] px-3 text-sm text-muted hover:border-line-strong">
        <Search className="size-4" aria-hidden /><span className="sr-only xl:hidden">{t("search.open")}</span><span className="hidden xl:inline">{t("search.placeholder")}</span>
        <kbd className="hidden rounded border border-line px-1.5 text-[0.65rem] xl:inline" aria-hidden>Ctrl K</kbd>
      </button>
      {open && (
        <div className="fixed inset-0 z-50 grid place-items-start bg-navy/30 px-4 pt-[12vh] backdrop-blur-sm" onClick={() => setOpen(false)} role="dialog" aria-modal="true" aria-label={t("search.open")}>
          <div className="card animate-rise mx-auto w-full max-w-lg !p-2 shadow-lift" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-2 border-b border-line px-2 pb-2">
              <Search className="size-4 text-muted" />
              <input ref={ref} value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("search.placeholder")}
                className="h-10 flex-1 bg-transparent text-sm outline-none" aria-label={t("search.placeholder")}
                onKeyDown={(e) => { if (e.key === "Enter" && results[0]) { router.push(results[0].href); setOpen(false); } }} />
            </div>
            <ul className="max-h-80 overflow-y-auto py-1">
              {results.map((i) => (
                <li key={i.href}>
                  <Link href={i.href} onClick={() => setOpen(false)} className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm hover:bg-surface-2">
                    <i.icon className="size-4 text-primary" />{t(`nav.${i.key}`)}
                  </Link>
                </li>
              ))}
              {results.length === 0 && <li className="px-3 py-6 text-center text-sm text-muted">{t("search.none")}</li>}
            </ul>
          </div>
        </div>
      )}
    </>
  );
}

function UserMenu({ name, role, placement = "header", compact = false }: { name: string; role: Role; placement?: "header" | "sidebar" | "bar"; compact?: boolean }) {
  const t = useTranslations();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const side = placement === "sidebar";
  const bar = placement === "bar";
  return (
    <div className="relative">
      <button onClick={() => setOpen((o) => !o)} title={compact ? name : undefined} aria-haspopup="menu" aria-expanded={open}
        aria-label={bar ? name : undefined}
        className={side ? cn("flex w-full items-center gap-3 rounded-[12px] p-2 text-left hover:bg-white/[0.05]", compact && "justify-center p-1.5") : bar ? "grid place-items-center py-1.5" : "flex items-center gap-2 rounded-full p-0.5 pr-2 hover:bg-surface-2"}>
        <Avatar name={name} className={bar ? "size-8 text-[0.7rem]" : undefined} />
        {!bar && (!side || !compact) && (
          <span className={cn("min-w-0 text-left leading-tight", !side && "hidden md:block")}>
            <span className={cn("block truncate text-sm font-medium", side ? "max-w-[10.5rem]" : "max-w-36")}>{name}</span>
            <span className="block text-xs text-muted">{t(`roles.${role}`)}</span>
          </span>
        )}
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div role="menu" className={cn("card animate-rise absolute z-50 w-56 !p-1.5 shadow-lift", side || bar ? "bottom-full left-0 mb-2" : "right-0 mt-2")}>
            <Link role="menuitem" href="/portal/settings" onClick={() => setOpen(false)} className="block rounded-lg px-3 py-2 text-sm hover:bg-surface-2">{t("nav.settings")}</Link>
            <button role="menuitem" disabled={pending} onClick={() => start(() => signOut())} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-danger-ink hover:bg-danger-soft">
              <LogOut className="size-4" />{t("auth.signOut")}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
