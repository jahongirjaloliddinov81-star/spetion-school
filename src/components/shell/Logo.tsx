export function Logo({ compact = false, inverted = false }: { compact?: boolean; inverted?: boolean }) {
  return (
    <span className="flex items-center gap-2.5">
      {/* gradient tile as CSS (an SVG gradient id would break when two logos render and one is hidden) */}
      <span className="grid size-9 shrink-0 place-items-center rounded-[11px] bg-gradient-to-br from-[#3B82F6] to-[#102A56]" aria-hidden>
        <svg viewBox="0 0 40 40" className="size-9">
          {/* open book forming an "S" path — original mark */}
          <path d="M11 14.5c3.2-1.6 6.3-1.6 9 .4 2.7-2 5.8-2 9-.4v12c-3.2-1.6-6.3-1.6-9 .4-2.7-2-5.8-2-9-.4z" fill="none" stroke="white" strokeWidth="2" strokeLinejoin="round" />
          <path d="M20 14.9v12.4" stroke="white" strokeWidth="2" strokeLinecap="round" />
          <circle cx="29.5" cy="10.5" r="2.2" fill="#93C5FD" />
        </svg>
      </span>
      {compact && <span className="sr-only">Spetion Private School</span>}
      {!compact && (
        <span className="leading-none">
          <span className={`block font-display text-[1.05rem] font-extrabold tracking-tight ${inverted ? "text-white" : "text-fg"}`}>SPETION</span>
          <span className={`block text-[0.62rem] font-semibold uppercase tracking-[0.18em] ${inverted ? "text-blue-200" : "text-muted"}`}>Private School</span>
        </span>
      )}
    </span>
  );
}
