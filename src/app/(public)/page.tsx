import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import {
  ArrowRight, BookMarked, BookOpen, CalendarDays, ClipboardList, GraduationCap, Images, LifeBuoy, MapPin,
  Menu, MessageSquare, Phone, PlayCircle, Send, ShieldCheck, Sparkles, UserRound, Users, X,
} from "lucide-react";
import { Badge, Card, EmptyState, LinkButton } from "@/components/ui";
import { Logo } from "@/components/shell/Logo";
import { LanguageSwitcher } from "@/components/shell/LanguageSwitcher";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { fmtDate, pick } from "@/lib/format";
import type { L10n, Subject } from "@/lib/types";
import { ContactForm } from "./ContactForm";

export const revalidate = 300;

async function loadContent() {
  if (!isSupabaseConfigured) return null;
  const supabase = await createClient();
  const [content, subjects, teachers, news, events, gallery] = await Promise.all([
    supabase.from("site_content").select("key, value"),
    supabase.from("subjects").select("id, code, name, color").eq("is_active", true).order("code"),
    supabase.rpc("public_teachers"),
    supabase.from("public_news").select("id, slug, title, body, kind, published_at").eq("is_published", true).order("published_at", { ascending: false }).limit(3),
    supabase.from("calendar_events").select("id, title, kind, starts_at").eq("is_public", true).gte("starts_at", new Date().toISOString()).order("starts_at").limit(4),
    supabase.from("gallery_items").select("id, kind, storage_path, video_url, caption").eq("is_published", true).order("sort_order").order("created_at", { ascending: false }).limit(9),
  ]);
  // Gallery photos are private files: visitors get short-lived links, and only for published entries (storage rules).
  const items = (gallery.data ?? []) as { id: string; kind: string; storage_path: string | null; video_url: string | null; caption: L10n }[];
  const paths = items.flatMap((i) => (i.storage_path ? [i.storage_path] : []));
  const { data: signed } = paths.length ? await supabase.storage.from("gallery").createSignedUrls(paths, 3600) : { data: [] };
  const photoUrl = new Map((signed ?? []).flatMap((x) => (x.path && x.signedUrl ? [[x.path, x.signedUrl] as const] : [])));
  const map = new Map((content.data ?? []).map((r) => [r.key as string, r.value as unknown]));
  return {
    text: (key: string, locale: string) => { const v = map.get(key); return typeof v === "string" ? v : pick(v as L10n, locale); },
    subjects: (subjects.data ?? []) as Subject[],
    teachers: (teachers.data ?? []) as { id: string; full_name: string; bio: string | null }[],
    news: (news.data ?? []) as { id: string; title: L10n; body: L10n; kind: string; published_at: string }[],
    events: (events.data ?? []) as { id: string; title: string; kind: string; starts_at: string }[],
    gallery: items.flatMap((i): { id: string; kind: "photo" | "video"; href: string; caption: L10n }[] => {
      if (i.kind === "video" && i.video_url) return [{ id: i.id, kind: "video", href: i.video_url, caption: i.caption }];
      const href = i.storage_path ? photoUrl.get(i.storage_path) : undefined;
      return href ? [{ id: i.id, kind: "photo", href, caption: i.caption }] : [];
    }),
  };
}

export default async function HomePage() {
  const t = await getTranslations("public");
  const locale = await getLocale();
  const data = await loadContent();
  const text = (key: string) => data?.text(key, locale) ?? "";
  const nav = ["about", "education", "teachers", "news", "events", "gallery", "library", "contact"] as const;

  const features = [
    { icon: GraduationCap, key: "journal" }, { icon: ClipboardList, key: "homework" }, { icon: BookMarked, key: "notes" },
    { icon: CalendarDays, key: "calendar" }, { icon: LifeBuoy, key: "help" }, { icon: Users, key: "parents" },
  ] as const;

  return (
    <div className="bg-bg">
      {/* Navigation */}
      <header className="glass sticky top-0 z-40 border-b border-line/70">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-6 px-4 sm:px-6">
          <Link href="/"><span className="sm:hidden"><Logo compact /></span><span className="hidden sm:block"><Logo /></span></Link>
          <nav aria-label={t("navLabel")} className="hidden flex-1 xl:block">
            <ul className="flex items-center justify-center gap-1 text-sm font-medium text-muted">
              {nav.map((n) => <li key={n}><a href={`#${n}`} className="rounded-full px-3 py-2 hover:bg-surface-2 hover:text-fg">{t(`nav.${n}`)}</a></li>)}
            </ul>
          </nav>
          <div className="ml-auto flex items-center gap-2 xl:ml-0">
            <LanguageSwitcher />
            <LinkButton href="/login" size="sm" className="h-10 rounded-full px-4 sm:px-5">{t("nav.login")}</LinkButton>
            <details className="group relative xl:hidden">
              <summary className="grid size-10 cursor-pointer list-none place-items-center rounded-full border border-line bg-surface [&::-webkit-details-marker]:hidden" aria-label={t("navLabel")}>
                <Menu className="size-5 group-open:hidden" /><X className="hidden size-5 group-open:block" />
              </summary>
              <nav aria-label={t("navLabel")} className="card animate-rise absolute right-0 top-12 z-50 w-56 !p-2 shadow-lift">
                <ul>{nav.map((n) => <li key={n}><a href={`#${n}`} className="block rounded-lg px-3 py-2 text-sm font-medium hover:bg-surface-2">{t(`nav.${n}`)}</a></li>)}</ul>
              </nav>
            </details>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="bg-mesh relative overflow-hidden">
        <div className="bg-grid pointer-events-none absolute inset-0 opacity-60" />
        <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-4 pb-20 pt-16 sm:px-6 lg:grid-cols-[1.1fr_1fr] lg:pb-28 lg:pt-24">
          <div className="animate-rise">
            <Badge tone="primary" className="mb-5 px-3 py-1"><Sparkles className="size-3.5" />{t("hero.badge")}</Badge>
            <h1 className="font-display text-[2.4rem] font-extrabold leading-[1.05] tracking-tight sm:text-6xl">
              {text("hero.headline") || t("hero.headline")}
            </h1>
            <p className="mt-5 max-w-xl text-lg text-muted">{text("hero.intro") || t("hero.intro")}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <LinkButton href="#about" className="h-12 rounded-full px-6 text-base">{t("hero.explore")}<ArrowRight className="size-4" /></LinkButton>
              <LinkButton href="/login" variant="secondary" className="h-12 rounded-full px-6 text-base">{t("hero.portal")}</LinkButton>
            </div>
            <p className="mt-8 flex items-center gap-2 text-sm text-muted"><MapPin className="size-4 text-primary" />{t("hero.location")}</p>
          </div>
          <HeroIllustration labels={{ today: t("illus.today"), marks: t("illus.marks"), homework: t("illus.homework"), ask: t("illus.ask") }} />
        </div>
      </section>

      {/* About */}
      <Section id="about" eyebrow={t("nav.about")} title={t("about.title")}>
        <div className="grid gap-5 md:grid-cols-3">
          {(["history", "mission", "vision"] as const).map((k) => (
            <Card key={k} className="!p-6">
              <h3 className="font-semibold">{t(`about.${k}`)}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">{text(`about.${k}`) || t("about.pending")}</p>
            </Card>
          ))}
        </div>
      </Section>

      {/* Education */}
      <Section id="education" eyebrow={t("nav.education")} title={t("education.title")} subtitle={t("education.subtitle")} tinted>
        <div className="grid gap-8 lg:grid-cols-[1fr_1.2fr]">
          <div>
            <div className="grid grid-cols-3 gap-3">
              {[{ g: "1–4", k: "primary" }, { g: "5–9", k: "middle" }, { g: "10–11", k: "senior" }].map((s) => (
                <Card key={s.k} className="!p-4 text-center">
                  <p className="font-display text-2xl font-extrabold text-primary">{s.g}</p>
                  <p className="mt-1 text-xs text-muted">{t(`education.${s.k}`)}</p>
                </Card>
              ))}
            </div>
            {data && data.subjects.length > 0 && (
              <div className="mt-6">
                <h3 className="mb-3 text-sm font-semibold">{t("education.subjects")}</h3>
                <ul className="flex flex-wrap gap-2">
                  {data.subjects.map((s) => (
                    <li key={s.id} className="flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1.5 text-sm">
                      <span className="size-2 rounded-full" style={{ background: s.color }} />{pick(s.name, locale)}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {features.map((f) => (
              <div key={f.key} className="flex gap-3 rounded-[var(--radius)] border border-line bg-surface p-4 transition-shadow hover:shadow-card">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary"><f.icon className="size-5" /></span>
                <div><p className="font-semibold">{t(`features.${f.key}.title`)}</p><p className="mt-0.5 text-sm text-muted">{t(`features.${f.key}.text`)}</p></div>
              </div>
            ))}
          </div>
        </div>
      </Section>

      {/* Teachers */}
      <Section id="teachers" eyebrow={t("nav.teachers")} title={t("teachers.title")}>
        {data && data.teachers.length > 0 ? (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {data.teachers.map((p) => (
              <li key={p.id}><Card className="h-full !p-5">
                <span className="mb-3 grid size-14 place-items-center rounded-2xl bg-gradient-to-br from-primary to-navy text-white"><UserRound className="size-6" /></span>
                <p className="font-semibold">{p.full_name}</p>
                {p.bio && <p className="mt-1 text-sm text-muted">{p.bio}</p>}
              </Card></li>
            ))}
          </ul>
        ) : <EmptyState icon={Users} title={t("teachers.empty")} />}
      </Section>

      {/* News + events */}
      <Section id="news" eyebrow={t("nav.news")} title={t("news.title")} tinted>
        <div className="grid gap-8 lg:grid-cols-[1.5fr_1fr]">
          {data && data.news.length > 0 ? (
            <ul className="grid gap-4 sm:grid-cols-2">
              {data.news.map((n) => (
                <li key={n.id}><Card className="h-full !p-5">
                  <Badge tone="primary">{t(`news.kind.${n.kind}`)}</Badge>
                  <p className="mt-3 font-semibold">{pick(n.title, locale)}</p>
                  <p className="mt-1 line-clamp-3 text-sm text-muted">{pick(n.body, locale)}</p>
                  <p className="mt-3 text-xs text-muted">{fmtDate(n.published_at, locale, { day: "numeric", month: "long", year: "numeric" })}</p>
                </Card></li>
              ))}
            </ul>
          ) : <EmptyState icon={MessageSquare} title={t("news.empty")} />}
          <div id="events">
            <h3 className="mb-3 font-semibold">{t("events.title")}</h3>
            {data && data.events.length > 0 ? (
              <ul className="space-y-2">
                {data.events.map((e) => (
                  <li key={e.id} className="flex items-center gap-3 rounded-[var(--radius)] border border-line bg-surface p-3">
                    <span className="grid w-12 shrink-0 place-items-center rounded-lg bg-primary-soft py-1 text-primary">
                      <span className="text-lg font-bold leading-none">{fmtDate(e.starts_at, locale, { day: "numeric" })}</span>
                      <span className="text-[0.65rem] uppercase">{fmtDate(e.starts_at, locale, { month: "short" })}</span>
                    </span>
                    <span className="text-sm font-medium">{e.title}</span>
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm text-muted">{t("events.empty")}</p>}
          </div>
        </div>
      </Section>

      {/* Gallery + Library */}
      <Section id="gallery" eyebrow={t("nav.gallery")} title={t("gallery.title")}>
        <div className="grid gap-6 lg:grid-cols-2">
          {data?.gallery.length ? (
            <div>
              <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {data.gallery.map((g) => (
                  <li key={g.id}>
                    {g.kind === "photo"
                      // eslint-disable-next-line @next/next/no-img-element -- short-lived private link
                      ? <figure><img src={g.href} alt={pick(g.caption, locale) || t("gallery.title")} loading="lazy" className="aspect-square w-full rounded-xl object-cover" />{pick(g.caption, locale) && <figcaption className="mt-1 line-clamp-2 text-xs text-muted">{pick(g.caption, locale)}</figcaption>}</figure>
                      : <a href={g.href} target="_blank" rel="noreferrer" className="grid aspect-square place-items-center rounded-xl bg-primary-soft p-2 text-center text-xs font-medium text-primary"><PlayCircle className="mx-auto size-8" /><span className="line-clamp-2">{pick(g.caption, locale) || t("gallery.video")}</span></a>}
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-xs text-muted">{t("gallery.consent")}</p>
            </div>
          ) : <EmptyState icon={Images} title={t("gallery.empty")} text={t("gallery.consent")} />}
          <div id="library" className="relative overflow-hidden rounded-[var(--radius)] bg-navy p-8 text-white">
            <div className="absolute -right-10 -top-10 size-48 rounded-full bg-primary/40 blur-3xl" />
            <BookOpen className="relative size-8 text-blue-300" />
            <h3 className="relative mt-4 text-2xl font-bold">{t("library.title")}</h3>
            <p className="relative mt-2 text-blue-100">{t("library.text")}</p>
            <LinkButton href="/portal/study-notes" variant="secondary" className="relative mt-6 rounded-full">{t("library.cta")}<ArrowRight className="size-4" /></LinkButton>
          </div>
        </div>
      </Section>

      {/* Contact */}
      <Section id="contact" eyebrow={t("nav.contact")} title={t("contact.title")} tinted>
        <div className="grid gap-8 lg:grid-cols-[1fr_1.3fr]">
          <ul className="space-y-3">
            <ContactLine icon={MapPin} label={t("contact.address")} value={text("contact.address") || t("hero.location")}
              href={`https://www.openstreetmap.org/search?query=${encodeURIComponent("Uchqo'rg'on, Namangan")}`} linkLabel={t("contact.map")} />
            <ContactLine icon={Phone} label={t("contact.phone")} value={text("contact.phone") || t("contact.pending")} href={text("contact.phone") ? `tel:${text("contact.phone").replace(/\s/g, "")}` : undefined} />
            <ContactLine icon={Send} label="Telegram" value={text("contact.telegram") || t("contact.pending")} />
          </ul>
          <Card className="!p-6"><ContactForm /></Card>
        </div>
      </Section>

      <footer className="border-t border-line bg-surface">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-8 text-sm text-muted sm:px-6">
          <Logo />
          <p className="flex items-center gap-2"><ShieldCheck className="size-4" />{t("footer.privacy")}</p>
          <p>© {new Date().getFullYear()} Spetion Private School</p>
        </div>
      </footer>
    </div>
  );
}

function Section({ id, eyebrow, title, subtitle, tinted, children }: { id: string; eyebrow: string; title: string; subtitle?: string; tinted?: boolean; children: React.ReactNode }) {
  return (
    <section id={id} className={tinted ? "scroll-mt-16 border-y border-line bg-surface-2/50" : "scroll-mt-16"}>
      <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:py-20">
        <p className="text-sm font-semibold uppercase tracking-wider text-primary">{eyebrow}</p>
        <h2 className="mt-2 max-w-2xl text-3xl font-bold sm:text-4xl">{title}</h2>
        {subtitle && <p className="mt-3 max-w-2xl text-muted">{subtitle}</p>}
        <div className="mt-10">{children}</div>
      </div>
    </section>
  );
}

function ContactLine({ icon: Icon, label, value, href, linkLabel }: { icon: typeof MapPin; label: string; value: string; href?: string; linkLabel?: string }) {
  return (
    <li className="flex gap-3 rounded-[var(--radius)] border border-line bg-surface p-4">
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary"><Icon className="size-5" /></span>
      <div className="min-w-0">
        <p className="text-xs text-muted">{label}</p>
        <p className="font-medium">{value}</p>
        {href && <a href={href} target={href.startsWith("http") ? "_blank" : undefined} rel="noreferrer" className="text-sm text-primary hover:underline">{linkLabel ?? value}</a>}
      </div>
    </li>
  );
}

/** Decorative, data-free illustration of the portal (no fake numbers). */
function HeroIllustration({ labels }: { labels: { today: string; marks: string; homework: string; ask: string } }) {
  return (
    <div className="relative mx-auto w-full max-w-md lg:max-w-none" aria-hidden>
      <div className="absolute -inset-6 rounded-[2rem] bg-gradient-to-br from-primary/25 via-transparent to-navy/20 blur-2xl" />
      <div className="glass relative rounded-[1.6rem] border border-white/60 p-4 shadow-lift">
        <div className="flex items-center gap-1.5 pb-3"><span className="size-2.5 rounded-full bg-danger/60" /><span className="size-2.5 rounded-full bg-warning/60" /><span className="size-2.5 rounded-full bg-success/60" /></div>
        <div className="grid gap-3 sm:grid-cols-[1.2fr_1fr]">
          <div className="rounded-2xl bg-gradient-to-br from-primary to-navy p-4 text-white">
            <p className="text-xs text-blue-100">{labels.today}</p>
            <div className="mt-3 space-y-2">
              {[70, 55, 80, 45].map((w, i) => (
                <div key={i} className="flex items-center gap-2"><span className={`size-2 rounded-full ${i === 1 ? "bg-white" : "bg-white/40"}`} /><span className="h-2 rounded-full bg-white/30" style={{ width: `${w}%` }} /></div>
              ))}
            </div>
          </div>
          <div className="space-y-3">
            <div className="rounded-2xl border border-line bg-surface p-3">
              <p className="flex items-center gap-1.5 text-xs font-semibold"><GraduationCap className="size-3.5 text-primary" />{labels.marks}</p>
              <div className="mt-2 flex h-14 items-end gap-1.5">{[50, 70, 60, 85, 75, 95].map((h, i) => <span key={i} className="flex-1 rounded-t bg-primary/70" style={{ height: `${h}%` }} />)}</div>
            </div>
            <div className="rounded-2xl border border-line bg-surface p-3">
              <p className="flex items-center gap-1.5 text-xs font-semibold"><ClipboardList className="size-3.5 text-primary" />{labels.homework}</p>
              <div className="mt-2 space-y-1.5"><span className="block h-2 w-4/5 rounded-full bg-surface-2" /><span className="block h-2 w-3/5 rounded-full bg-surface-2" /></div>
            </div>
          </div>
        </div>
        <div className="mt-3 flex items-center gap-2 rounded-2xl border border-line bg-surface p-3">
          <span className="grid size-8 place-items-center rounded-full bg-primary-soft text-primary"><LifeBuoy className="size-4" /></span>
          <span className="text-xs text-muted">{labels.ask}</span>
        </div>
      </div>
    </div>
  );
}
