/** Red Noir atmosphere behind every page: gradient, faint starfield, fine grid, red glow (see globals.css). */
export function Backdrop() {
  return (
    <div className="noir-backdrop" aria-hidden>
      <div className="stars" /><div className="stars s2" />
      <div className="glow" />
      <div className="grid" />
    </div>
  );
}
