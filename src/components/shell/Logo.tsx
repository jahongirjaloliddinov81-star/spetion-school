/** The Spetion mark: eight white chevrons pointing to the centre, on Spetion red. */
export function LogoMark({ className = "size-9" }: { className?: string }) {
  return (
    <svg viewBox="-277 -277 554 554" className={className} aria-hidden>
      <rect x="-277" y="-277" width="554" height="554" fill="#D61F0F" />
      <g fill="none" stroke="#fff" strokeWidth="26" strokeLinecap="round" strokeLinejoin="round">
        {[0, 90, 180, 270].map((r) => (
          <path key={r} transform={`rotate(${r})`} d="M-106-156L-35-85V-187M-156-106L-85-35H-187" />
        ))}
      </g>
    </svg>
  );
}

export function Logo({ compact = false, inverted = false }: { compact?: boolean; inverted?: boolean }) {
  return (
    <span className="flex items-center gap-2.5">
      <span className="grid size-9 shrink-0 place-items-center overflow-hidden rounded-[11px] shadow-[0_0_24px_-6px_rgb(214_31_15/0.6)]" aria-hidden>
        <LogoMark />
      </span>
      {compact && <span className="sr-only">Spetion Private School</span>}
      {!compact && (
        <span className="whitespace-nowrap leading-none">
          <span className={`block font-display text-[1.05rem] font-extrabold tracking-tight ${inverted ? "text-white" : "text-fg"}`}>SPETION</span>
          <span className={`block text-[0.62rem] font-semibold uppercase tracking-[0.18em] ${inverted ? "text-white/60" : "text-muted"}`}>Private School</span>
        </span>
      )}
    </span>
  );
}
