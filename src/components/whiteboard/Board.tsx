"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import katex from "katex";
import {
  ArrowUpRight, Circle, Download, Eraser, Grid3x3, Hand, Highlighter, ImagePlus, Minus, MousePointer2, Pen, Plus, Redo2,
  Save, Sigma, Square, Trash2, Type, Undo2, ZoomIn, ZoomOut,
} from "lucide-react";
import { cn } from "@/lib/cn";

export type Item =
  | { t: "path"; pts: [number, number][]; color: string; width: number; alpha?: number }
  | { t: "line" | "arrow" | "rect" | "ellipse"; x: number; y: number; x2: number; y2: number; color: string; width: number }
  | { t: "text" | "formula"; x: number; y: number; text: string; size: number; color: string }
  | { t: "image"; x: number; y: number; w: number; h: number; src: string };
export interface Page { bg: "blank" | "grid" | "lines"; items: Item[] }
export interface BoardData { pages: Page[] }
type Tool = "select" | "pen" | "highlighter" | "eraser" | "line" | "arrow" | "rect" | "ellipse" | "text" | "formula" | "pan";

const W = 1600, H = 1000;
const COLORS = ["#102A56", "#155EEF", "#DC2626", "#16A34A", "#D97706", "#7C3AED", "#000000"];

function bbox(it: Item): [number, number, number, number] {
  switch (it.t) {
    case "path": { const xs = it.pts.map((p) => p[0]), ys = it.pts.map((p) => p[1]); return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; }
    case "text": case "formula": return [it.x, it.y - it.size, it.x + Math.max(40, it.text.length * it.size * 0.55), it.y + it.size * 0.4];
    case "image": return [it.x, it.y, it.x + it.w, it.y + it.h];
    default: return [Math.min(it.x, it.x2), Math.min(it.y, it.y2), Math.max(it.x, it.x2), Math.max(it.y, it.y2)];
  }
}
const hit = (it: Item, x: number, y: number, pad = 10) => { const [a, b, c, d] = bbox(it); return x >= a - pad && x <= c + pad && y >= b - pad && y <= d + pad; };
const smooth = (pts: [number, number][]) => pts.length < 2 ? `M${pts[0]?.[0] ?? 0} ${pts[0]?.[1] ?? 0}` :
  pts.reduce((acc, p, i) => (i === 0 ? `M${p[0]} ${p[1]}` : `${acc} Q${pts[i - 1][0]} ${pts[i - 1][1]} ${(p[0] + pts[i - 1][0]) / 2} ${(p[1] + pts[i - 1][1]) / 2}`), "");

function Shape({ it }: { it: Item }) {
  switch (it.t) {
    case "path": return <path d={smooth(it.pts)} fill="none" stroke={it.color} strokeWidth={it.width} strokeLinecap="round" strokeLinejoin="round" opacity={it.alpha ?? 1} />;
    case "line": return <line x1={it.x} y1={it.y} x2={it.x2} y2={it.y2} stroke={it.color} strokeWidth={it.width} strokeLinecap="round" />;
    case "arrow": return <line x1={it.x} y1={it.y} x2={it.x2} y2={it.y2} stroke={it.color} strokeWidth={it.width} strokeLinecap="round" markerEnd={`url(#ah-${it.color.slice(1)})`} />;
    case "rect": return <rect x={Math.min(it.x, it.x2)} y={Math.min(it.y, it.y2)} width={Math.abs(it.x2 - it.x)} height={Math.abs(it.y2 - it.y)} fill="none" stroke={it.color} strokeWidth={it.width} rx={4} />;
    case "ellipse": return <ellipse cx={(it.x + it.x2) / 2} cy={(it.y + it.y2) / 2} rx={Math.abs(it.x2 - it.x) / 2} ry={Math.abs(it.y2 - it.y) / 2} fill="none" stroke={it.color} strokeWidth={it.width} />;
    case "text": return <text x={it.x} y={it.y} fill={it.color} fontSize={it.size} fontFamily="Inter, sans-serif" style={{ whiteSpace: "pre" }}>{it.text}</text>;
    case "formula": {
      let html = "";
      try { html = katex.renderToString(it.text, { throwOnError: false, output: "html" }); } catch { html = it.text; }
      return <foreignObject x={it.x} y={it.y - it.size} width={Math.max(200, it.text.length * it.size * 0.7)} height={it.size * 2.4}>
        <div style={{ color: it.color, fontSize: it.size * 0.8 }} dangerouslySetInnerHTML={{ __html: html }} /></foreignObject>;
    }
    case "image": return <image href={it.src} x={it.x} y={it.y} width={it.w} height={it.h} />;
  }
}

function Background({ bg }: { bg: Page["bg"] }) {
  if (bg === "blank") return null;
  const lines = [];
  if (bg === "grid") for (let x = 40; x < W; x += 40) lines.push(<line key={`v${x}`} x1={x} y1={0} x2={x} y2={H} stroke="#e3e8f0" />);
  for (let y = 40; y < H; y += 40) lines.push(<line key={`h${y}`} x1={0} y1={y} x2={W} y2={y} stroke={bg === "lines" ? "#cfdaf0" : "#e3e8f0"} />);
  return <g>{lines}</g>;
}

export function Board({ initial, readOnly, onSave, title }: { initial: BoardData; readOnly?: boolean; onSave?: (d: BoardData) => Promise<boolean>; title: string }) {
  const t = useTranslations("whiteboard");
  const [pages, setPages] = useState<Page[]>(initial.pages?.length ? initial.pages : [{ bg: "grid", items: [] }]);
  const [pageIx, setPageIx] = useState(0);
  const [tool, setTool] = useState<Tool>(readOnly ? "pan" : "pen");
  const [color, setColor] = useState(COLORS[1]);
  const [width, setWidth] = useState(4);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [draft, setDraft] = useState<Item | null>(null);
  const [history, setHistory] = useState<Page[][]>([]);
  const [future, setFuture] = useState<Page[][]>([]);
  const [dirty, setDirty] = useState(false);
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [selected, setSelected] = useState<number | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  const drag = useRef<{ x: number; y: number; px: number; py: number; item?: Item } | null>(null);
  const page = pages[pageIx];

  const commit = useCallback((next: Page[]) => { setHistory((h) => [...h.slice(-49), pages]); setFuture([]); setPages(next); setDirty(true); }, [pages]);
  const setItems = (items: Item[]) => commit(pages.map((p, i) => (i === pageIx ? { ...p, items } : p)));
  const undo = () => { if (!history.length) return; setFuture((f) => [pages, ...f]); setPages(history[history.length - 1]); setHistory((h) => h.slice(0, -1)); setDirty(true); };
  const redo = () => { if (!future.length) return; setHistory((h) => [...h, pages]); setPages(future[0]); setFuture((f) => f.slice(1)); setDirty(true); };

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest("input,textarea")) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") { e.preventDefault(); redo(); }
      if ((e.key === "Delete" || e.key === "Backspace") && selected !== null && !readOnly) { setItems(page.items.filter((_, i) => i !== selected)); setSelected(null); }
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  });
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (dirty && !readOnly) e.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty, readOnly]);

  const point = (e: React.PointerEvent): [number, number] => {
    const r = svg.current!.getBoundingClientRect();
    return [Math.round(((e.clientX - r.left) / r.width) * (W / zoom) + pan.x), Math.round(((e.clientY - r.top) / r.height) * (H / zoom) + pan.y)];
  };
  const down = (e: React.PointerEvent) => {
    const [x, y] = point(e);
    (e.target as Element).setPointerCapture?.(e.pointerId);
    drag.current = { x, y, px: pan.x, py: pan.y };
    if (tool === "pan" || readOnly) return;
    if (tool === "eraser") { setItems(page.items.filter((it) => !hit(it, x, y))); return; }
    if (tool === "select") {
      const i = [...page.items].map((it, ix) => [it, ix] as const).reverse().find(([it]) => hit(it, x, y))?.[1] ?? null;
      setSelected(i); if (i !== null) drag.current.item = page.items[i]; return;
    }
    if (tool === "text" || tool === "formula") {
      const text = window.prompt?.(tool === "formula" ? t("formulaPrompt") : t("textPrompt")) ?? "";
      if (text.trim()) setItems([...page.items, { t: tool, x, y, text: text.slice(0, 500), size: width * 6 + 12, color }]);
      return;
    }
    if (tool === "pen" || tool === "highlighter") setDraft({ t: "path", pts: [[x, y]], color, width: tool === "highlighter" ? width * 4 : width, alpha: tool === "highlighter" ? 0.35 : 1 });
    else setDraft({ t: tool, x, y, x2: x, y2: y, color, width });
  };
  const move = (e: React.PointerEvent) => {
    if (!drag.current) return;
    const [x, y] = point(e);
    if (tool === "pan" || readOnly) { const r = svg.current!.getBoundingClientRect(); setPan({ x: drag.current.px - ((e.clientX - r.left) / r.width * W / zoom - (drag.current.x - drag.current.px)), y: drag.current.py - ((e.clientY - r.top) / r.height * H / zoom - (drag.current.y - drag.current.py)) }); return; }
    if (tool === "eraser" && e.buttons) { const keep = page.items.filter((it) => !hit(it, x, y)); if (keep.length !== page.items.length) setItems(keep); return; }
    if (tool === "select" && selected !== null && drag.current.item) {
      const dx = x - drag.current.x, dy = y - drag.current.y, o = drag.current.item;
      const moved: Item = o.t === "path" ? { ...o, pts: o.pts.map(([a, b]) => [a + dx, b + dy] as [number, number]) }
        : "x2" in o ? { ...o, x: o.x + dx, y: o.y + dy, x2: o.x2 + dx, y2: o.y2 + dy } : { ...o, x: o.x + dx, y: o.y + dy };
      setPages((ps) => ps.map((p, i) => (i === pageIx ? { ...p, items: p.items.map((it, j) => (j === selected ? moved : it)) } : p)));
      return;
    }
    setDraft((d) => !d ? d : d.t === "path" ? { ...d, pts: [...d.pts, [x, y]] } : "x2" in d ? { ...d, x2: e.shiftKey && d.t !== "line" && d.t !== "arrow" ? d.x + (y - d.y) : x, y2: y } : d);
  };
  const up = () => {
    if (tool === "select" && selected !== null && drag.current?.item) { setHistory((h) => [...h, pages.map((p, i) => (i === pageIx ? { ...p, items: p.items.map((it, j) => (j === selected ? drag.current!.item! : it)) } : p))]); setDirty(true); }
    drag.current = null;
    if (draft) { setItems([...page.items, draft]); setDraft(null); }
  };
  const addImage = (file: File) => {
    if (file.size > 1_500_000) { window.alert?.(t("imageTooBig")); return; }
    const r = new FileReader();
    r.onload = () => { const img = new Image(); img.onload = () => { const s = Math.min(1, 600 / img.width, 400 / img.height); setItems([...page.items, { t: "image", x: 100 + pan.x, y: 100 + pan.y, w: img.width * s, h: img.height * s, src: String(r.result) }]); }; img.src = String(r.result); };
    r.readAsDataURL(file);
  };
  const exportPng = async () => {
    const node = svg.current!.cloneNode(true) as SVGSVGElement;
    node.setAttribute("viewBox", `0 0 ${W} ${H}`); node.setAttribute("width", String(W)); node.setAttribute("height", String(H));
    const blob = new Blob([new XMLSerializer().serializeToString(node)], { type: "image/svg+xml" });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas"); c.width = W; c.height = H;
      const ctx = c.getContext("2d")!; ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, W, H); ctx.drawImage(img, 0, 0);
      const a = document.createElement("a"); a.download = `${title.replace(/[^\w-]+/g, "_")}-p${pageIx + 1}.png`;
      try { a.href = c.toDataURL("image/png"); } catch { a.href = url; a.download = a.download.replace(".png", ".svg"); }
      a.click(); setTimeout(() => URL.revokeObjectURL(url), 2000);
    };
    img.src = url;
  };
  const save = async () => { if (!onSave) return; setStatus("saving"); const ok = await onSave({ pages }); setStatus(ok ? "saved" : "error"); if (ok) setDirty(false); };

  const tools: [Tool, typeof Pen][] = readOnly ? [["pan", Hand]] : [["select", MousePointer2], ["pen", Pen], ["highlighter", Highlighter], ["eraser", Eraser], ["line", Minus], ["arrow", ArrowUpRight], ["rect", Square], ["ellipse", Circle], ["text", Type], ["formula", Sigma], ["pan", Hand]];
  const btn = (active: boolean) => cn("grid size-9 place-items-center rounded-lg transition-colors", active ? "bg-primary-fill text-on-primary" : "hover:bg-surface-2");

  return (
    <div className="space-y-2">
      <div className="card flex flex-wrap items-center gap-1 !p-2" role="toolbar" aria-label={t("tools")}>
        {tools.map(([k, Icon]) => <button key={k} type="button" className={btn(tool === k)} onClick={() => { setTool(k); setSelected(null); }} aria-pressed={tool === k} title={t(`tool.${k}`)} aria-label={t(`tool.${k}`)}><Icon className="size-4" /></button>)}
        {!readOnly && <>
          <label className={btn(false)} title={t("image")} aria-label={t("image")}><ImagePlus className="size-4" /><input type="file" accept="image/*" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) addImage(f); e.target.value = ""; }} /></label>
          <span className="mx-1 h-6 w-px bg-line" />
          {COLORS.map((c) => <button key={c} type="button" onClick={() => setColor(c)} aria-label={`${t("color")} ${c}`} className={cn("size-6 rounded-full ring-offset-2 ring-offset-surface", color === c && "ring-2 ring-fg")} style={{ background: c }} />)}
          <input type="range" min={1} max={12} value={width} onChange={(e) => setWidth(Number(e.target.value))} aria-label={t("size")} className="w-20 accent-[var(--c-primary)]" />
          <span className="mx-1 h-6 w-px bg-line" />
          <button type="button" className={btn(false)} onClick={undo} disabled={!history.length} aria-label={t("undo")} title={t("undo")}><Undo2 className="size-4" /></button>
          <button type="button" className={btn(false)} onClick={redo} disabled={!future.length} aria-label={t("redo")} title={t("redo")}><Redo2 className="size-4" /></button>
          <button type="button" className={btn(false)} onClick={() => setItems([])} aria-label={t("clear")} title={t("clear")}><Trash2 className="size-4" /></button>
          <button type="button" className={btn(false)} onClick={() => commit(pages.map((p, i) => (i === pageIx ? { ...p, bg: p.bg === "grid" ? "lines" : p.bg === "lines" ? "blank" : "grid" } : p)))} aria-label={t("background")} title={t("background")}><Grid3x3 className="size-4" /></button>
        </>}
        <span className="mx-1 h-6 w-px bg-line" />
        <button type="button" className={btn(false)} onClick={() => setZoom((z) => Math.min(3, z * 1.25))} aria-label={t("zoomIn")}><ZoomIn className="size-4" /></button>
        <span className="w-12 text-center text-xs tabular-nums">{Math.round(zoom * 100)}%</span>
        <button type="button" className={btn(false)} onClick={() => { setZoom((z) => Math.max(0.5, z / 1.25)); }} aria-label={t("zoomOut")}><ZoomOut className="size-4" /></button>
        <button type="button" className={btn(false)} onClick={exportPng} aria-label={t("export")} title={t("export")}><Download className="size-4" /></button>
        {onSave && <button type="button" onClick={save} className="ml-auto inline-flex h-9 items-center gap-2 rounded-lg bg-primary-fill px-3 text-sm font-medium text-on-primary"><Save className="size-4" />{status === "saving" ? t("saving") : t("save")}</button>}
        {onSave && <span className="text-xs text-muted" role="status">{status === "saved" && !dirty ? t("saved") : status === "error" ? t("saveError") : dirty ? t("unsaved") : ""}</span>}
      </div>
      <div className="overflow-hidden rounded-[var(--radius)] border border-line bg-white shadow-card">
        <svg ref={svg} viewBox={`${pan.x} ${pan.y} ${W / zoom} ${H / zoom}`} className={cn("block w-full touch-none select-none", tool === "pan" ? "cursor-grab" : tool === "eraser" ? "cursor-cell" : "cursor-crosshair")}
          style={{ aspectRatio: `${W} / ${H}` }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerLeave={up}
          onWheel={(e) => { if (e.ctrlKey) { e.preventDefault(); setZoom((z) => Math.min(3, Math.max(0.5, z * (e.deltaY < 0 ? 1.1 : 0.9)))); } }}
          role="img" aria-label={`${title} — ${t("page", { n: pageIx + 1, total: pages.length })}`} xmlns="http://www.w3.org/2000/svg">
          <defs>{COLORS.map((c) => <marker key={c} id={`ah-${c.slice(1)}`} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill={c} /></marker>)}</defs>
          <rect x={0} y={0} width={W} height={H} fill="#fff" />
          <Background bg={page.bg} />
          {page.items.map((it, i) => <g key={i} opacity={selected === i ? 0.7 : 1}><Shape it={it} /></g>)}
          {draft && <Shape it={draft} />}
          {selected !== null && page.items[selected] && (() => { const [a, b, c, d] = bbox(page.items[selected]); return <rect x={a - 6} y={b - 6} width={c - a + 12} height={d - b + 12} fill="none" stroke="#155EEF" strokeDasharray="6 4" />; })()}
        </svg>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {pages.map((_, i) => <button key={i} type="button" onClick={() => { setPageIx(i); setSelected(null); }} className={cn("h-8 min-w-8 rounded-lg border px-2 text-sm", i === pageIx ? "border-primary bg-primary-soft text-primary" : "border-line")} aria-label={t("page", { n: i + 1, total: pages.length })}>{i + 1}</button>)}
        {!readOnly && <button type="button" onClick={() => { commit([...pages, { bg: "grid", items: [] }]); setPageIx(pages.length); }} className="inline-flex h-8 items-center gap-1 rounded-lg border border-dashed border-line px-2 text-sm"><Plus className="size-3.5" />{t("addPage")}</button>}
        {!readOnly && pages.length > 1 && <button type="button" onClick={() => { commit(pages.filter((_, i) => i !== pageIx)); setPageIx(Math.max(0, pageIx - 1)); }} className="text-xs text-danger-ink hover:underline">{t("deletePage")}</button>}
        {!readOnly && <span className="ml-auto text-xs text-muted">{t("hint")}</span>}
      </div>
    </div>
  );
}
