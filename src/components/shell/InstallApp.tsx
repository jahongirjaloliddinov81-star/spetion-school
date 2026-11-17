"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { useTranslations } from "next-intl";
import { Download, MoreVertical, Share, SquarePlus, X, MonitorDown, CheckCircle2 } from "lucide-react";
import { LogoMark } from "./Logo";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";

/* The browser's install event (Chrome, Edge, Samsung Internet, Opera). Not in the TS DOM types yet. */
type InstallPromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };
declare global {
  interface Window { __spetionInstall?: InstallPromptEvent | null }
}

/* Tiny store so every install button on the page shares one prompt and one "installed" state. */
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
const getPrompt = () => (typeof window === "undefined" ? null : window.__spetionInstall ?? null);
const isStandalone = () =>
  typeof window !== "undefined" &&
  (["standalone", "fullscreen", "minimal-ui", "window-controls-overlay"].some((m) => window.matchMedia(`(display-mode: ${m})`).matches) ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true ||
    document.referrer.startsWith("android-app://") ||
    launchedFromIcon());

/* The home-screen icon opens /portal?app=1. Some phones add a plain shortcut that opens in a normal
   browser tab instead of an app window, so this marker is how we still recognise an app launch. */
function launchedFromIcon() {
  try {
    if (new URLSearchParams(location.search).get("app") === "1") sessionStorage.setItem("spetion_app_session", "1");
    return sessionStorage.getItem("spetion_app_session") === "1";
  } catch { return false; }
}

/* Remembers on this device that the app is installed, so the browser tab stops offering it too. */
const FLAG = "spetion_app_installed";
const markInstalled = (v: boolean) => { try { if (v) localStorage.setItem(FLAG, "1"); else localStorage.removeItem(FLAG); } catch {} };
const knownInstalled = () => { try { return localStorage.getItem(FLAG) === "1"; } catch { return false; } };

/** Inline script for <head>: catches the install event even if it fires before React loads. */
export const installCaptureScript =
  "window.__spetionInstall=null;addEventListener('beforeinstallprompt',function(e){e.preventDefault();window.__spetionInstall=e;dispatchEvent(new Event('spetion:installable'))});";

/** Registers the service worker and keeps the install state up to date. Mounted once in the root layout. */
export function PwaRegister() {
  useEffect(() => {
    const onReady = () => emit();
    const onInstalled = () => { window.__spetionInstall = null; markInstalled(true); emit(); toast("done"); };
    // the browser only offers installing when the app is NOT installed, so this also clears an old flag
    const onPrompt = (e: Event) => { e.preventDefault(); window.__spetionInstall = e as InstallPromptEvent; markInstalled(false); emit(); };
    if (isStandalone()) markInstalled(true);
    if (window.__spetionInstall) markInstalled(false);
    addEventListener("spetion:installable", onReady);
    addEventListener("beforeinstallprompt", onPrompt);
    addEventListener("appinstalled", onInstalled);
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
    return () => {
      removeEventListener("spetion:installable", onReady);
      removeEventListener("beforeinstallprompt", onPrompt);
      removeEventListener("appinstalled", onInstalled);
    };
  }, []);
  return null;
}

type Platform = "ios" | "android" | "desktop";
function detectPlatform(): Platform {
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)) return "ios";
  if (/Android/i.test(ua)) return "android";
  return "desktop";
}

/**
 * "Download the app" button. One tap opens the browser's own install window when it is available;
 * otherwise (iPhone, some browsers) it shows short step-by-step instructions.
 * Hidden once the app is installed and opened from the home screen.
 */
export function InstallAppButton({ variant = "icon", className }: { variant?: "icon" | "hero" | "pill"; className?: string }) {
  const t = useTranslations("install");
  const prompt = useSyncExternalStore(subscribe, getPrompt, () => null);
  const [installed, setInstalled] = useState(true); // render nothing until we know (avoids a flash in the installed app)
  const [help, setHelp] = useState<Platform | null>(null);

  useEffect(() => {
    const check = async () => {
      if (isStandalone()) return setInstalled(true);
      if (getPrompt()) return setInstalled(false); // installable right now = not installed
      if (knownInstalled()) return setInstalled(true);
      // Chrome on Android/desktop can tell us directly whether this web app is installed
      const nav = navigator as Navigator & { getInstalledRelatedApps?: () => Promise<unknown[]> };
      if (nav.getInstalledRelatedApps) {
        const apps = await nav.getInstalledRelatedApps().catch(() => []);
        if (apps.length) { markInstalled(true); return setInstalled(true); }
      }
      setInstalled(false);
    };
    check();
    const mq = window.matchMedia("(display-mode: standalone)");
    const onMode = () => { void check(); };
    mq.addEventListener("change", onMode);
    const unsub = subscribe(onMode);
    return () => { mq.removeEventListener("change", onMode); unsub(); };
  }, []);
  if (installed) return null;

  async function install() {
    const p = getPrompt();
    if (p) {
      await p.prompt();
      const { outcome } = await p.userChoice.catch(() => ({ outcome: "dismissed" as const }));
      window.__spetionInstall = null; emit();
      if (outcome === "accepted") return;
    }
    setHelp(detectPlatform());
  }

  const label = t("button");
  return (
    <>
      {variant === "icon" && (
        <button type="button" onClick={install} aria-label={label} title={label}
          className={cn("relative grid size-9 shrink-0 place-items-center rounded-full border border-white/10 bg-white/[0.06] text-fg transition-colors hover:border-[#ef233c]/60 hover:text-white", className)}>
          <Download className="size-4" />
          {prompt && <span className="absolute -right-0.5 -top-0.5 size-2.5 rounded-full bg-[#ef233c] ring-2 ring-bg" aria-hidden />}
        </button>
      )}
      {variant === "pill" && (
        <button type="button" onClick={install} aria-label={label} title={label}
          className={cn("inline-flex h-9 items-center gap-2 rounded-full border border-white/10 bg-white/[0.06] px-2.5 sm:px-3.5 text-xs font-semibold text-fg transition-colors hover:border-[#ef233c]/60", className)}>
          <Download className="size-4 text-[#ef233c]" aria-hidden /><span className="hidden sm:inline">{t("short")}</span>
        </button>
      )}
      {variant === "hero" && (
        <button type="button" onClick={install}
          className={cn("group inline-flex items-center gap-3 rounded-full border border-[#ef233c]/40 bg-[#ef233c]/10 py-2.5 pl-2.5 pr-6 text-left font-medium text-white transition-colors hover:bg-[#ef233c]/20", className)}>
          <span className="grid size-10 place-items-center overflow-hidden rounded-[12px] shadow-[0_0_24px_-6px_rgb(214_31_15/0.8)]"><LogoMark className="size-10" /></span>
          <span className="leading-tight">
            <span className="block text-[0.95rem]">{label}</span>
            <span className="block text-xs font-normal text-zinc-400">{t("sub")}</span>
          </span>
          <Download className="ml-1 size-4 transition-transform group-hover:translate-y-0.5" />
        </button>
      )}
      {help && createPortal(<InstallHelp platform={help} onClose={() => setHelp(null)} />, document.body)}
    </>
  );
}

function InstallHelp({ platform, onClose }: { platform: Platform; onClose: () => void }) {
  const t = useTranslations("install");
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    addEventListener("keydown", k); return () => removeEventListener("keydown", k);
  }, [onClose]);
  const steps: { icon: typeof Share; text: string }[] =
    platform === "ios"
      ? [{ icon: Share, text: t("ios1") }, { icon: SquarePlus, text: t("ios2") }, { icon: CheckCircle2, text: t("ios3") }]
      : platform === "android"
        ? [{ icon: MoreVertical, text: t("android1") }, { icon: Download, text: t("android2") }, { icon: CheckCircle2, text: t("android3") }]
        : [{ icon: MonitorDown, text: t("desktop1") }, { icon: MoreVertical, text: t("desktop2") }, { icon: CheckCircle2, text: t("desktop3") }];
  return (
    <div className="fixed inset-0 z-[80] grid place-items-end bg-black/70 p-0 backdrop-blur-sm sm:place-items-center sm:p-4" role="dialog" aria-modal="true" aria-labelledby="install-title" onClick={onClose}>
      <div data-theme="dark" className="animate-rise w-full max-w-md text-left rounded-t-3xl border border-white/10 bg-[#0b0b0d] p-6 text-white shadow-2xl sm:rounded-3xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start gap-4">
          <span className="grid size-14 shrink-0 place-items-center overflow-hidden rounded-[16px] shadow-[0_0_40px_-8px_rgb(214_31_15/0.9)]"><LogoMark className="size-14" /></span>
          <div className="min-w-0 flex-1">
            <h2 id="install-title" className="font-display text-xl font-semibold">{t("title")}</h2>
            <p className="mt-1 text-sm text-zinc-400">{t("intro")}</p>
          </div>
          <button type="button" onClick={onClose} aria-label={t("close")} title={t("close")} className="grid size-9 place-items-center rounded-full text-zinc-400 hover:bg-white/10 hover:text-white"><X className="size-5" /></button>
        </div>
        <ol className="mt-6 space-y-3">
          {steps.map(({ icon: Icon, text }, i) => (
            <li key={i} className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-3">
              <span className="grid size-8 shrink-0 place-items-center rounded-full bg-[#D61F0F] text-sm font-bold">{i + 1}</span>
              <Icon className="size-5 shrink-0 text-[#ef6b5e]" aria-hidden />
              <span className="text-sm leading-snug">{text}</span>
            </li>
          ))}
        </ol>
        <p className="mt-5 text-xs leading-relaxed text-zinc-500">{t("inApp")}</p>
        <button type="button" onClick={onClose} className="mt-5 h-11 w-full rounded-full bg-[#D61F0F] text-sm font-semibold transition-colors hover:bg-[#ef233c]">{t("ok")}</button>
      </div>
    </div>
  );
}
