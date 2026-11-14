"use client";
import { useEffect, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { ArrowDown, ArrowUp, Check, Eye, EyeOff, Loader2, Monitor, Moon, RotateCcw, Sun } from "lucide-react";
import { Alert, Button, Card, CardHeader, Field, Input, Select, Textarea } from "@/components/ui";
import { cn } from "@/lib/cn";
import { localeNames, locales } from "@/i18n/config";
import type { Preferences, Role } from "@/lib/types";
import { orderWidgets } from "@/lib/widgets";
import { savePreferences, saveProfile, type PrefsInput } from "./actions";

const ACCENTS = { spetion: "#155EEF", royal: "#1D4ED8", violet: "#7C3AED", emerald: "#059669", teal: "#0D9488", rose: "#E11D48" } as const;
const KINDS = ["mark", "homework", "submission", "attendance", "announcement", "support", "consultation", "exam", "message", "meeting"];

interface Props {
  role: Role; prefs: Preferences | null; defaults: string[];
  profile: { phone: string; bio: string };
  roleOptions: { key: string; label: string; options: { value: string; label: string }[] }[];
}

export function SettingsForm({ role, prefs, defaults, profile, roleOptions }: Props) {
  const t = useTranslations("settings");
  const tc = useTranslations();
  const [p, setP] = useState<PrefsInput>({
    theme: prefs?.theme ?? "system", accent: prefs?.accent ?? "spetion", density: prefs?.density ?? "comfortable",
    font_scale: Number(prefs?.font_scale ?? 1), reduced_motion: prefs?.reduced_motion ?? false, sidebar_collapsed: prefs?.sidebar_collapsed ?? false,
    ui_locale: prefs?.ui_locale ?? "uz", content_locale: prefs?.content_locale ?? "uz",
    dashboard_layout: orderWidgets(prefs?.dashboard_layout, defaults),
    notification_prefs: prefs?.notification_prefs ?? {}, role_settings: prefs?.role_settings ?? {},
  });
  const [prof, setProf] = useState(profile);
  const [pending, start] = useTransition();
  const [status, setStatus] = useState<"saved" | "error" | null>(null);

  // live preview
  useEffect(() => {
    const h = document.documentElement;
    h.dataset.theme = p.theme; h.dataset.accent = p.accent; h.dataset.density = p.density;
    h.dataset.motion = p.reduced_motion ? "reduced" : "full";
    h.style.setProperty("--font-scale", String(p.font_scale));
  }, [p.theme, p.accent, p.density, p.reduced_motion, p.font_scale]);

  const set = <K extends keyof PrefsInput>(k: K, v: PrefsInput[K]) => { setStatus(null); setP((x) => ({ ...x, [k]: v })); };
  const move = (i: number, d: -1 | 1) => {
    const list = [...p.dashboard_layout]; const j = i + d;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]]; set("dashboard_layout", list);
  };
  const save = () => start(async () => {
    const [a, b] = await Promise.all([savePreferences(p), saveProfile(prof)]);
    setStatus(a.ok && b.ok ? "saved" : "error");
  });

  const seg = (active: boolean) => cn("flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-medium transition-colors sm:gap-2 sm:px-3 sm:text-sm", active ? "bg-surface text-fg shadow-sm" : "text-muted hover:text-fg");

  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <Card className="space-y-5">
        <CardHeader title={t("appearance")} />
        <Field label={t("theme")}>
          <div role="radiogroup" className="flex gap-1 rounded-xl bg-surface-2 p-1">
            {([["light", Sun], ["dark", Moon], ["system", Monitor]] as const).map(([v, Icon]) => (
              <button key={v} type="button" role="radio" aria-checked={p.theme === v} className={seg(p.theme === v)} onClick={() => set("theme", v)}><Icon className="hidden size-4 sm:block" />{t(`themes.${v}`)}</button>
            ))}
          </div>
        </Field>
        <Field label={t("accent")}>
          <div role="radiogroup" className="flex flex-wrap gap-2">
            {(Object.keys(ACCENTS) as (keyof typeof ACCENTS)[]).map((a) => (
              <button key={a} type="button" role="radio" aria-checked={p.accent === a} aria-label={t(`accents.${a}`)} title={t(`accents.${a}`)}
                onClick={() => set("accent", a)} className={cn("grid size-10 place-items-center rounded-full ring-offset-2 ring-offset-surface transition", p.accent === a && "ring-2 ring-fg")}
                style={{ background: ACCENTS[a] }}>{p.accent === a && <Check className="size-4 text-white" />}</button>
            ))}
          </div>
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("density")}>
            <div className="flex gap-1 rounded-xl bg-surface-2 p-1">
              {(["comfortable", "compact"] as const).map((d) => <button key={d} type="button" className={seg(p.density === d)} onClick={() => set("density", d)}>{t(`densities.${d}`)}</button>)}
            </div>
          </Field>
          <Field label={t("fontSize", { pct: Math.round(p.font_scale * 100) })} htmlFor="fs">
            <input id="fs" type="range" min={0.85} max={1.4} step={0.05} value={p.font_scale} onChange={(e) => set("font_scale", Number(e.target.value))} className="w-full accent-[var(--c-primary)]" />
          </Field>
        </div>
        <Toggle label={t("reducedMotion")} checked={p.reduced_motion} onChange={(v) => set("reduced_motion", v)} />
        <Toggle label={t("sidebarCollapsed")} checked={p.sidebar_collapsed} onChange={(v) => set("sidebar_collapsed", v)} />
      </Card>

      <Card className="space-y-5">
        <CardHeader title={t("language")} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("uiLanguage")} htmlFor="ui-l"><Select id="ui-l" value={p.ui_locale} onChange={(e) => set("ui_locale", e.target.value as PrefsInput["ui_locale"])}>
            {locales.map((l) => <option key={l} value={l}>{localeNames[l]}</option>)}</Select></Field>
          <Field label={t("contentLanguage")} hint={t("contentLanguageHint")} htmlFor="c-l"><Select id="c-l" value={p.content_locale} onChange={(e) => set("content_locale", e.target.value as PrefsInput["content_locale"])}>
            {locales.map((l) => <option key={l} value={l}>{localeNames[l]}</option>)}</Select></Field>
        </div>
        {roleOptions.map((o) => (
          <Field key={o.key} label={o.label} htmlFor={`rs-${o.key}`}>
            <Select id={`rs-${o.key}`} value={p.role_settings[o.key] ?? ""} onChange={(e) => set("role_settings", { ...p.role_settings, [o.key]: e.target.value })}>
              <option value="">{t("automatic")}</option>
              {o.options.map((x) => <option key={x.value} value={x.value}>{x.label}</option>)}
            </Select>
          </Field>
        ))}
        <CardHeader title={t("profile")} />
        <Field label={t("phone")} htmlFor="ph"><Input id="ph" value={prof.phone} maxLength={30} onChange={(e) => setProf({ ...prof, phone: e.target.value })} autoComplete="tel" /></Field>
        {role !== "student" && <Field label={t("bio")} htmlFor="bio"><Textarea id="bio" value={prof.bio} maxLength={600} onChange={(e) => setProf({ ...prof, bio: e.target.value })} /></Field>}
        <a href="/auth/update-password" className="inline-block text-sm text-primary hover:underline">{t("changePassword")}</a>
      </Card>

      <Card>
        <CardHeader title={t("dashboardLayout")} action={<button type="button" className="inline-flex items-center gap-1 text-xs font-medium text-primary" onClick={() => set("dashboard_layout", defaults.map((id) => ({ id, visible: true })))}><RotateCcw className="size-3.5" />{t("restore")}</button>} />
        <ul className="space-y-1.5">
          {p.dashboard_layout.map((w, i) => (
            <li key={w.id} className={cn("flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm", !w.visible && "opacity-50")}>
              <span className="flex-1 font-medium">{tc(`widgets.${w.id}`)}</span>
              <button type="button" onClick={() => move(i, -1)} disabled={i === 0} className="grid size-8 place-items-center rounded-md hover:bg-surface-2 disabled:opacity-30" aria-label={t("moveUp")}><ArrowUp className="size-4" /></button>
              <button type="button" onClick={() => move(i, 1)} disabled={i === p.dashboard_layout.length - 1} className="grid size-8 place-items-center rounded-md hover:bg-surface-2 disabled:opacity-30" aria-label={t("moveDown")}><ArrowDown className="size-4" /></button>
              <button type="button" onClick={() => set("dashboard_layout", p.dashboard_layout.map((x, j) => (j === i ? { ...x, visible: !x.visible } : x)))}
                className="grid size-8 place-items-center rounded-md hover:bg-surface-2" aria-label={w.visible ? t("hide") : t("show")}>{w.visible ? <Eye className="size-4" /> : <EyeOff className="size-4" />}</button>
            </li>
          ))}
        </ul>
      </Card>

      <Card className="space-y-3">
        <CardHeader title={t("notifications")} />
        {KINDS.map((k) => (
          <Toggle key={k} label={tc(`notifications.kind.${k}`)} checked={p.notification_prefs[k] !== false}
            onChange={(v) => set("notification_prefs", { ...p.notification_prefs, [k]: v })} />
        ))}
      </Card>

      <div className="glass sticky bottom-20 z-30 flex items-center gap-3 rounded-[var(--radius)] border border-line p-3 shadow-card xl:col-span-2 lg:bottom-4">
        <Button onClick={save} disabled={pending}>{pending && <Loader2 className="size-4 animate-spin" />}{t("save")}</Button>
        {status === "saved" && <Alert tone="success">{t("saved")}</Alert>}
        {status === "error" && <Alert tone="danger">{t("error")}</Alert>}
        <span className="ml-auto hidden text-xs text-muted sm:block">{t("syncNote")}</span>
      </div>
    </div>
  );
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-4 text-sm">
      <span>{label}</span>
      <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)}
        className={cn("relative h-6 w-11 shrink-0 rounded-full transition-colors", checked ? "bg-primary" : "bg-line-strong")}>
        <span className={cn("absolute top-0.5 size-5 rounded-full bg-white shadow transition-[left]", checked ? "left-[22px]" : "left-0.5")} />
      </button>
    </label>
  );
}
