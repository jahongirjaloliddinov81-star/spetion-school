import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import {
  ArrowRight, Award, BookMarked, Bot, Building2, CalendarDays, ClipboardList, Compass, FileQuestion, GraduationCap,
  HeartHandshake, Images, LifeBuoy, LineChart, MapPin, Menu, MessageSquare, Phone, Send, ShieldCheck, Sparkles, Target,
  Trophy, UserRound, Users, X,
} from "lucide-react";
import { Badge, EmptyState } from "@/components/ui";
import { Logo } from "@/components/shell/Logo";
import { Backdrop } from "@/components/shell/Backdrop";
import { LanguageSwitcher } from "@/components/shell/LanguageSwitcher";
import { InstallAppButton } from "@/components/shell/InstallApp";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { isStaticMedia, staticMediaUrl } from "@/lib/media";
import { fmtDate, pick } from "@/lib/format";
import type { L10n, Subject } from "@/lib/types";
import { ContactForm } from "./ContactForm";
import { Gallery, type GalleryItem } from "./Gallery";

export const revalidate = 300;

type News = { id: string; title: L10n; body: L10n; kind: string; published_at: string; cover_path: string | null };

async function loadContent() {
  if (!isSupabaseConfigured) return null;
  const supabase = await createClient();
  const [content, subjects, teachers, news, events, gallery] = await Promise.all([
    supabase.from("site_content").select("key, value"),
    supabase.from("subjects").select("id, code, name, color").eq("is_active", true).order("code"),
    supabase.rpc("public_teachers"),
    supabase.from("public_news").select("id, slug, title, body, kind, published_at, cover_path").eq("is_published", true).order("published_at", { ascending: false }).limit(9),
    supabase.from("calendar_events").select("id, title, kind, starts_at").eq("is_public", true).gte("starts_at", new Date().toISOString()).order("starts_at").limit(5),
    supabase.from("gallery_items").select("id, kind, storage_path, video_url, caption").eq("is_published", true).order("sort_order").order("created_at", { ascending: false }).limit(9),
  ]);
  // Uploaded photos are private files: visitors get short-lived links, and only for published entries (storage rules).
  // Illustrations bundled with the website (demo/…) are public static files.
  const items = (gallery.data ?? []) as { id: string; kind: string; storage_path: string | null; video_url: string | null; caption: L10n }[];
  const paths = items.flatMap((i) => (i.storage_path && !isStaticMedia(i.storage_path) ? [i.storage_path] : []));
  const { data: signed } = paths.length ? await supabase.storage.from("gallery").createSignedUrls(paths, 3600) : { data: [] };
  const photoUrl = new Map((signed ?? []).flatMap((x) => (x.path && x.signedUrl ? [[x.path, x.signedUrl] as const] : [])));
  const map = new Map((content.data ?? []).map((r) => [r.key as string, r.value as unknown]));
  return {
    text: (key: string, locale: string) => { const v = map.get(key); return typeof v === "string" ? v : pick(v as L10n, locale); },
    subjects: (subjects.data ?? []) as Subject[],
    teachers: (teachers.data ?? []) as { id: string; full_name: string; bio: string | null }[],
    news: (news.data ?? []) as News[],
    events: (events.data ?? []) as { id: string; title: string; kind: string; starts_at: string }[],
    gallery: (locale: string) => items.flatMap((i): GalleryItem[] => {
      const caption = pick(i.caption, locale);
      if (i.kind === "video" && i.video_url) return [{ id: i.id, kind: "video", href: i.video_url, caption }];
      const href = isStaticMedia(i.storage_path) ? staticMediaUrl(i.storage_path) : i.storage_path ? photoUrl.get(i.storage_path) : undefined;
      return href ? [{ id: i.id, kind: "photo", href, caption }] : [];
    }),
  };
}

export default async function HomePage() {
  const t = await getTranslations("public");
  const locale = await getLocale();
  const data = await loadContent();
  const text = (key: string) => data?.text(key, locale) ?? "";
  const nav = ["about", "programmes", "ecosystem", "teachers", "news", "gallery", "contact"] as const;
  const headline = (text("hero.headline") || t("hero.headline")).trim();
  // "Education Without Limits. A Future Without Boundaries." → two lines, last word highlighted
  const [line1, ...rest] = headline.split(/(?<=\.)\s+/);
  const line2 = rest.join(" ");
  const lastSpace = line2.lastIndexOf(" ");
  const news = data?.news ?? [];
  const achievements = news.filter((n) => n.kind === "achievement" || n.kind === "competition");
  const gallery = data?.gallery(locale) ?? [];
  const facilities = text("facilities");

  const ecosystem = [
    { icon: GraduationCap, key: "journal", big: true }, { icon: ClipboardList, key: "homework" }, { icon: FileQuestion, key: "exams" },
    { icon: BookMarked, key: "notes" }, { icon: Bot, key: "assistant" }, { icon: Users, key: "parents" },
    { icon: CalendarDays, key: "calendar" }, { icon: LifeBuoy, key: "help", wide: true },
  ] as const;
  const approach = [{ icon: Target, key: "personal" }, { icon: LineChart, key: "progress" }, { icon: HeartHandshake, key: "family" }, { icon: ShieldCheck, key: "safe" }] as const;

  return (
    <div data-theme="dark" className="relative min-h-dvh overflow-x-hidden bg-bg text-fg">
      <Backdrop />
      <div className="top-fade" aria-hidden />

      {/* Floating navigation */}
      <header className="fixed inset-x-0 top-0 z-50 px-3 pt-4 sm:px-4 sm:pt-6">
        <div className="mx-auto flex max-w-5xl items-center gap-4 rounded-full border border-white/10 bg-black/60 py-2 pl-4 pr-2 shadow-2xl backdrop-blur-xl sm:pl-6">
          <Link href="/"><span className="sm:hidden"><Logo compact /></span><span className="hidden sm:block"><Logo inverted /></span></Link>
          <nav aria-label={t("navLabel")} className="hidden flex-1 lg:block">
            <ul className="flex items-center justify-center gap-1 text-sm font-medium text-zinc-400">
              {nav.map((n) => <li key={n}><a href={`#${n}`} className="whitespace-nowrap rounded-full px-2.5 py-2 transition-colors hover:text-white">{t(`nav.${n}`)}</a></li>)}
            </ul>
          </nav>
          <div className="ml-auto flex items-center gap-2 lg:ml-0">
            <LanguageSwitcher />
            <InstallAppButton variant="icon" className="hidden sm:grid" />
            <Link href="/login" className="group relative inline-flex h-10 items-center justify-center overflow-hidden rounded-full bg-white/5 px-4 transition-transform active:scale-95 sm:px-5">
              <span className="absolute inset-0 rounded-full border border-white/10" />
              <span className="absolute inset-[-100%] animate-[spin_3s_linear_infinite] bg-[conic-gradient(from_90deg_at_50%_50%,transparent_0%,transparent_75%,#ef233c_100%)] opacity-0 transition-opacity group-hover:opacity-100 motion-reduce:hidden" />
              <span className="absolute inset-px rounded-full bg-black" />
              <span className="relative flex items-center gap-2 whitespace-nowrap text-xs font-bold uppercase tracking-wider text-white">{t("nav.login")}<ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" /></span>
            </Link>
            <details className="group relative lg:hidden">
              <summary className="grid size-10 cursor-pointer list-none place-items-center rounded-full border border-white/10 bg-white/5 text-white [&::-webkit-details-marker]:hidden" aria-label={t("navLabel")}>
                <Menu className="size-5 group-open:hidden" /><X className="hidden size-5 group-open:block" />
              </summary>
              <nav aria-label={t("navLabel")} className="card animate-rise absolute right-0 top-12 z-50 w-56 !p-2 shadow-lift">
                <ul>{nav.map((n) => <li key={n}><a href={`#${n}`} className="block rounded-lg px-3 py-2 text-sm font-medium hover:bg-white/5">{t(`nav.${n}`)}</a></li>)}</ul>
              </nav>
            </details>
          </div>
        </div>
      </header>

      <main id="main">
        {/* Hero */}
        <section className="relative flex min-h-[92dvh] flex-col items-center justify-center px-5 pb-16 pt-36 text-center sm:px-6">
          <div className="animate-fade-up mb-8 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-4 py-1.5 backdrop-blur-md">
            <span className="relative flex size-2"><span className="absolute inline-flex size-full animate-ping rounded-full bg-red-400 opacity-75 motion-reduce:hidden" /><span className="relative inline-flex size-2 rounded-full bg-[#ef233c]" /></span>
            <span className="font-display text-xs font-semibold uppercase tracking-[0.2em] text-red-100/90">Spetion Private School</span>
          </div>
          <h1 className="animate-fade-up max-w-5xl font-display text-[2.6rem] font-semibold leading-[1.08] tracking-tighter sm:text-6xl md:text-7xl lg:text-[5.4rem]" style={{ animationDelay: ".1s" }}>
            <span className="text-gradient block">{line1}</span>{" "}
            {line2 && (
              <span className="text-gradient block">
                {lastSpace > 0 ? line2.slice(0, lastSpace + 1) : ""}
                <span className="relative inline-block text-[#ef233c] [-webkit-text-fill-color:#ef233c]">
                  {lastSpace > 0 ? line2.slice(lastSpace + 1) : line2}
                  <svg className="absolute -bottom-2 left-0 h-3 w-full opacity-60" viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden><path d="M0 5 Q 50 10 100 5" stroke="currentColor" strokeWidth="2" fill="none" /></svg>
                </span>
              </span>
            )}
          </h1>
          <p className="animate-fade-up mx-auto mt-8 max-w-2xl text-lg leading-relaxed text-zinc-400 sm:text-xl" style={{ animationDelay: ".2s" }}>{text("hero.intro") || t("hero.intro")}</p>
          <div className="animate-fade-up mt-11 flex flex-col items-center gap-4 sm:flex-row" style={{ animationDelay: ".3s" }}>
            <a href="#about" className="cta-shine group inline-flex items-center gap-2 px-8 py-3.5 font-medium text-white motion-reduce:animate-none">
              {t("hero.explore")}<ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
            </a>
            <Link href="/login" className="inline-flex items-center gap-2 rounded-full border border-zinc-800 bg-zinc-900 px-7 py-3.5 font-medium text-zinc-300 transition-colors hover:bg-zinc-800 hover:text-white">
              <GraduationCap className="size-5" />{t("hero.portal")}
            </Link>
            <InstallAppButton variant="hero" />
          </div>
          <div className="mt-24 w-full border-y border-white/5 bg-white/[0.02] py-6 backdrop-blur-sm">
            <ul className="mx-auto flex max-w-5xl flex-wrap items-center justify-center gap-x-10 gap-y-3 px-4 text-sm font-semibold text-zinc-400">
              <li className="flex items-center gap-2"><MapPin className="size-4 text-[#ef233c]" />{t("hero.location")}</li>
              <li className="flex items-center gap-2"><GraduationCap className="size-4 text-[#ef233c]" />{t("hero.badge")}</li>
              <li className="flex items-center gap-2"><Sparkles className="size-4 text-[#ef233c]" />O‘zbek · Русский · English</li>
            </ul>
          </div>
        </section>

        {/* 1. School introduction */}
        <Section id="about" eyebrow={t("nav.about")} title={t("about.title")}>
          <div className="grid gap-4 md:grid-cols-3">
            {(["history", "mission", "vision"] as const).map((k, i) => (
              <article key={k} className="card card-hover !p-7">
                <span className="font-display text-sm font-bold text-[#ef233c]">0{i + 1}</span>
                <h3 className="mt-3 text-xl font-semibold">{t(`about.${k}`)}</h3>
                <p className="mt-3 leading-relaxed text-muted">{text(`about.${k}`) || t("about.pending")}</p>
              </article>
            ))}
          </div>
        </Section>

        {/* 2. Academic programmes */}
        <Section id="programmes" eyebrow={t("nav.programmes")} title={t("education.title")} subtitle={t("education.subtitle")}>
          <div className="grid gap-4 md:grid-cols-3">
            {[{ g: "1–4", k: "primary" }, { g: "5–9", k: "middle" }, { g: "10–11", k: "senior" }].map((s) => (
              <div key={s.k} className="card card-hover !p-7">
                <p className="font-display text-5xl font-bold tracking-tighter text-white">{s.g}</p>
                <p className="mt-2 text-sm font-semibold uppercase tracking-widest text-[#ef233c]">{t(`education.${s.k}`)}</p>
                <p className="mt-3 text-sm text-muted">{t(`education.${s.k}Text`)}</p>
              </div>
            ))}
          </div>
          {data && data.subjects.length > 0 && (
            <div className="mt-8">
              <h3 className="mb-3 text-sm font-semibold uppercase tracking-widest text-zinc-400">{t("education.subjects")}</h3>
              <ul className="flex flex-wrap gap-2">
                {data.subjects.map((s) => (
                  <li key={s.id} className="flex items-center gap-2 rounded-full border border-line bg-white/[0.03] px-3.5 py-1.5 text-sm">
                    <span className="size-2 rounded-full" style={{ background: s.color }} />{pick(s.name, locale)}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Section>

        {/* 3. Educational approach */}
        <Section id="approach" eyebrow={t("nav.approach")} title={t("approach.title")} subtitle={t("approach.subtitle")}>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {approach.map((a) => (
              <div key={a.key} className="card card-hover !p-6">
                <span className="inline-flex rounded-lg border border-white/10 bg-white/5 p-3 text-[#ef233c]"><a.icon className="size-5" /></span>
                <h3 className="mt-5 text-lg font-semibold">{t(`approach.${a.key}.title`)}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">{t(`approach.${a.key}.text`)}</p>
              </div>
            ))}
          </div>
        </Section>

        {/* 4. Digital learning ecosystem (bento) */}
        <Section id="ecosystem" eyebrow={t("nav.ecosystem")} title={t("ecosystem.title")} subtitle={t("ecosystem.subtitle")} center>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            {ecosystem.map((f) => (
              <div key={f.key} className={`card card-hover group !p-7 ${"big" in f && f.big ? "lg:col-span-2 lg:row-span-2 bg-gradient-to-b from-zinc-900/50 to-black" : ""} ${"wide" in f && f.wide ? "lg:col-span-2" : ""}`}>
                <span className="inline-flex rounded-lg border border-white/10 bg-white/5 p-3 text-[#ef233c]"><f.icon className={"big" in f && f.big ? "size-7" : "size-5"} /></span>
                <h3 className={`mt-5 font-semibold tracking-tight ${"big" in f && f.big ? "text-3xl" : "text-lg"}`}>{t(`features.${f.key}.title`)}</h3>
                <p className={`mt-2 leading-relaxed text-muted ${"big" in f && f.big ? "text-lg" : "text-sm"}`}>{t(`features.${f.key}.text`)}</p>
              </div>
            ))}
          </div>
        </Section>

        {/* Teachers (only those the school marks as public) */}
        <Section id="teachers" eyebrow={t("nav.teachers")} title={t("teachers.title")}>
          {data && data.teachers.length > 0 ? (
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {data.teachers.map((p) => (
                <li key={p.id} className="card card-hover !p-6">
                  <span className="mb-4 grid size-14 place-items-center rounded-2xl bg-gradient-to-br from-[#ef233c] to-[#5c0614] text-white"><UserRound className="size-6" /></span>
                  <p className="font-semibold">{p.full_name}</p>
                  {p.bio && <p className="mt-1 text-sm text-muted">{p.bio}</p>}
                </li>
              ))}
            </ul>
          ) : <EmptyState icon={Users} title={t("teachers.empty")} />}
        </Section>

        {/* 5. Facilities */}
        <Section id="facilities" eyebrow={t("nav.facilities")} title={t("facilities.title")}>
          {facilities ? (
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {facilities.split("\n").filter(Boolean).map((f) => (
                <li key={f} className="card flex items-center gap-3 !p-5"><Building2 className="size-5 shrink-0 text-[#ef233c]" /><span>{f}</span></li>
              ))}
            </ul>
          ) : <div className="card flex items-center gap-4 !p-6 text-muted"><Building2 className="size-6 shrink-0 text-[#ef233c]" />{t("facilities.pending")}</div>}
        </Section>

        {/* 6. Student achievements */}
        <Section id="achievements" eyebrow={t("nav.achievements")} title={t("achievements.title")}>
          {achievements.length ? (
            <ul className="grid gap-4 md:grid-cols-3">
              {achievements.slice(0, 3).map((n) => <NewsCard key={n.id} n={n} locale={locale} kind={t(`news.kind.${n.kind}`)} />)}
            </ul>
          ) : <div className="card flex items-center gap-4 !p-6 text-muted"><Trophy className="size-6 shrink-0 text-[#ef233c]" />{t("achievements.empty")}</div>}
        </Section>

        {/* 7. Gallery */}
        <Section id="gallery" eyebrow={t("nav.gallery")} title={t("gallery.title")}>
          {gallery.length ? <><Gallery items={gallery} /><p className="mt-4 text-xs text-muted">{t("gallery.consent")}</p></>
            : <EmptyState icon={Images} title={t("gallery.empty")} text={t("gallery.consent")} />}
        </Section>

        {/* 8. News and events */}
        <Section id="news" eyebrow={t("nav.news")} title={t("news.title")}>
          <div className="grid gap-8 lg:grid-cols-[1.6fr_1fr]">
            {news.length ? (
              <ul className="grid gap-4 sm:grid-cols-2">{news.slice(0, 4).map((n) => <NewsCard key={n.id} n={n} locale={locale} kind={t(`news.kind.${n.kind}`)} />)}</ul>
            ) : <EmptyState icon={MessageSquare} title={t("news.empty")} />}
            <div id="events">
              <h3 className="mb-4 text-sm font-semibold uppercase tracking-widest text-zinc-400">{t("events.title")}</h3>
              {data && data.events.length ? (
                <ul className="space-y-2">
                  {data.events.map((e) => (
                    <li key={e.id} className="card flex items-center gap-4 !p-3">
                      <span className="grid w-14 shrink-0 place-items-center rounded-xl border border-[#ef233c]/30 bg-[#ef233c]/10 py-1.5 text-primary">
                        <span className="font-display text-xl font-bold leading-none">{fmtDate(e.starts_at, locale, { day: "numeric" })}</span>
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

        {/* Call to action band */}
        <section className="relative overflow-hidden bg-[#c8102e] px-6 py-20 text-center">
          <div className="mx-auto max-w-3xl">
            <h2 className="font-display text-3xl font-bold leading-tight text-white sm:text-5xl">{t("cta.title")}</h2>
            <p className="mt-4 text-lg text-white/85">{t("cta.text")}</p>
            <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <a href="#contact" className="inline-flex items-center gap-2 rounded-full bg-black px-7 py-3.5 font-semibold text-white hover:bg-zinc-900">{t("cta.contact")}<ArrowRight className="size-4" /></a>
              <Link href="/login" className="inline-flex items-center gap-2 rounded-full border border-white/40 px-7 py-3.5 font-semibold text-white hover:bg-white/10">{t("hero.portal")}</Link>
            </div>
          </div>
        </section>

        {/* 9. Contact */}
        <Section id="contact" eyebrow={t("nav.contact")} title={t("contact.title")}>
          <div className="grid gap-8 lg:grid-cols-[1fr_1.3fr]">
            <ul className="space-y-3">
              <ContactLine icon={MapPin} label={t("contact.address")} value={text("contact.address") || t("hero.location")}
                href={`https://www.openstreetmap.org/search?query=${encodeURIComponent("Uchqo'rg'on, Namangan")}`} linkLabel={t("contact.map")} />
              <ContactLine icon={Phone} label={t("contact.phone")} value={text("contact.phone") || t("contact.pending")} href={text("contact.phone") ? `tel:${text("contact.phone").replace(/\s/g, "")}` : undefined} />
              <ContactLine icon={Send} label="Telegram" value={text("contact.telegram") || t("contact.pending")} />
            </ul>
            <div className="card !p-7"><ContactForm /></div>
          </div>
        </Section>
      </main>

      {/* Footer */}
      <footer className="relative overflow-hidden border-t border-zinc-900 bg-black pb-10 pt-20">
        <div className="relative z-10 mx-auto mb-16 grid max-w-7xl gap-12 px-6 md:grid-cols-4">
          <div className="md:col-span-2">
            <Logo inverted />
            <p className="mt-6 max-w-xs leading-relaxed text-zinc-400">{text("hero.intro") || t("hero.intro")}</p>
          </div>
          <div>
            <h3 className="mb-5 text-xs font-bold uppercase tracking-widest text-[#ef233c]">{t("footer.school")}</h3>
            <ul className="space-y-3 text-sm text-zinc-400">{(["about", "programmes", "news", "contact"] as const).map((n) => <li key={n}><a href={`#${n}`} className="hover:text-white">{t(`nav.${n}`)}</a></li>)}</ul>
          </div>
          <div>
            <h3 className="mb-5 text-xs font-bold uppercase tracking-widest text-[#ef233c]">{t("footer.platform")}</h3>
            <ul className="space-y-3 text-sm text-zinc-400">
              <li><Link href="/login" className="hover:text-white">{t("hero.portal")}</Link></li>
              <li><a href="#ecosystem" className="hover:text-white">{t("nav.ecosystem")}</a></li>
              <li><a href="#gallery" className="hover:text-white">{t("nav.gallery")}</a></li>
            </ul>
          </div>
        </div>
        <div className="pointer-events-none flex select-none justify-center opacity-25" aria-hidden>
          <span className="text-stroke font-display text-[15vw] font-bold leading-none tracking-tighter">SPETION</span>
        </div>
        <div className="mx-auto mt-6 flex max-w-7xl flex-col items-center justify-between gap-3 border-t border-zinc-900 px-6 pt-8 text-[0.68rem] uppercase tracking-widest text-zinc-400 md:flex-row">
          <p>© {new Date().getFullYear()} Spetion Private School</p>
          <p className="flex items-center gap-2"><ShieldCheck className="size-3.5" />{t("footer.privacy")}</p>
        </div>
      </footer>
    </div>
  );
}

function Section({ id, eyebrow, title, subtitle, center, children }: { id: string; eyebrow: string; title: string; subtitle?: string; center?: boolean; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-28">
      <div className="mx-auto max-w-7xl px-5 py-16 sm:px-6 lg:py-24">
        <div className={center ? "mx-auto max-w-3xl text-center" : "max-w-3xl"}>
          <p className="text-xs font-bold uppercase tracking-[0.25em] text-[#ef233c]">{eyebrow}</p>
          <h2 className="mt-3 font-display text-3xl font-semibold tracking-tight sm:text-5xl">{title}</h2>
          {subtitle && <p className="mt-4 text-lg font-light text-zinc-400">{subtitle}</p>}
        </div>
        <div className="mt-12">{children}</div>
      </div>
    </section>
  );
}

function NewsCard({ n, locale, kind }: { n: News; locale: string; kind: string }) {
  return (
    <li className="card card-hover flex flex-col overflow-hidden !p-0">
      {isStaticMedia(n.cover_path) && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={staticMediaUrl(n.cover_path)} alt="" loading="lazy" className="aspect-[16/9] w-full border-b border-line object-cover" />
      )}
      <div className="flex flex-1 flex-col p-5">
        <Badge tone="primary" className="self-start">{n.kind === "achievement" ? <Award className="size-3" /> : n.kind === "event" ? <Compass className="size-3" /> : <UserRound className="size-3" />}{kind}</Badge>
        <p className="mt-3 font-semibold">{pick(n.title, locale)}</p>
        <p className="mt-1 line-clamp-3 text-sm text-muted">{pick(n.body, locale)}</p>
        <p className="mt-auto pt-3 text-xs text-faint">{fmtDate(n.published_at, locale, { day: "numeric", month: "long", year: "numeric" })}</p>
      </div>
    </li>
  );
}

function ContactLine({ icon: Icon, label, value, href, linkLabel }: { icon: typeof MapPin; label: string; value: string; href?: string; linkLabel?: string }) {
  return (
    <li className="card flex gap-4 !p-5">
      <span className="grid size-11 shrink-0 place-items-center rounded-xl border border-white/10 bg-white/5 text-[#ef233c]"><Icon className="size-5" /></span>
      <div className="min-w-0">
        <p className="text-xs uppercase tracking-wider text-faint">{label}</p>
        <p className="mt-0.5 font-medium">{value}</p>
        {href && <a href={href} target={href.startsWith("http") ? "_blank" : undefined} rel="noreferrer" className="text-sm text-primary hover:underline">{linkLabel ?? value}</a>}
      </div>
    </li>
  );
}
