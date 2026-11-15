"use client";
import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { ChevronLeft, ChevronRight, PlayCircle, X } from "lucide-react";

export type GalleryItem = { id: string; kind: "photo" | "video"; href: string; caption: string };

/** Gallery grid with a keyboard-accessible full-screen viewer. */
export function Gallery({ items }: { items: GalleryItem[] }) {
  const t = useTranslations("public.gallery");
  const photos = items.filter((i) => i.kind === "photo");
  const [open, setOpen] = useState<number | null>(null);
  const move = useCallback((d: number) => setOpen((o) => (o === null ? o : (o + d + photos.length) % photos.length)), [photos.length]);
  useEffect(() => {
    if (open === null) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(null); if (e.key === "ArrowRight") move(1); if (e.key === "ArrowLeft") move(-1); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, move]);
  const current = open === null ? null : photos[open];
  return (
    <>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {items.map((g, idx) => (
          <li key={g.id} className={idx === 0 ? "col-span-2 row-span-2" : ""}>
            {g.kind === "photo" ? (
              <button type="button" onClick={() => setOpen(photos.indexOf(g))} className="group relative block h-full w-full overflow-hidden rounded-2xl border border-line text-left">
                {/* eslint-disable-next-line @next/next/no-img-element -- static illustration or short-lived private link */}
                <img src={g.href} alt={g.caption || t("title")} loading="lazy" className="aspect-square h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]" />
                {g.caption && <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 to-transparent p-3 pt-10 text-xs font-medium text-white">{g.caption}</span>}
              </button>
            ) : (
              <a href={g.href} target="_blank" rel="noreferrer" className="grid aspect-square place-items-center rounded-2xl border border-line bg-primary-soft p-3 text-center text-xs font-medium text-primary">
                <span><PlayCircle className="mx-auto size-9" /><span className="mt-2 line-clamp-2 block">{g.caption || t("video")}</span></span>
              </a>
            )}
          </li>
        ))}
      </ul>
      {current && (
        <div className="fixed inset-0 z-[60] grid place-items-center bg-black/90 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label={current.caption || t("title")} onClick={() => setOpen(null)}>
          <figure className="relative max-h-full w-full max-w-4xl" onClick={(e) => e.stopPropagation()}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={current.href} alt={current.caption || t("title")} className="max-h-[78vh] w-full rounded-2xl border border-white/10 object-contain" />
            {current.caption && <figcaption className="mt-3 text-center text-sm text-white/80">{current.caption}</figcaption>}
            <p className="mt-1 text-center text-xs text-white/50">{(open ?? 0) + 1} / {photos.length}</p>
          </figure>
          <button type="button" onClick={() => setOpen(null)} className="absolute right-4 top-4 grid size-11 place-items-center rounded-full border border-white/15 bg-black/60 text-white" aria-label={t("close")}><X className="size-5" /></button>
          {photos.length > 1 && <>
            <button type="button" onClick={(e) => { e.stopPropagation(); move(-1); }} className="absolute left-3 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full border border-white/15 bg-black/60 text-white" aria-label={t("previous")}><ChevronLeft className="size-5" /></button>
            <button type="button" onClick={(e) => { e.stopPropagation(); move(1); }} className="absolute right-3 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full border border-white/15 bg-black/60 text-white" aria-label={t("next")}><ChevronRight className="size-5" /></button>
          </>}
        </div>
      )}
    </>
  );
}
