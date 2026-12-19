/*
 * player.js: draws a piece into a <pre>, plays it only while it is on screen,
 * and holds the first frame for anyone who prefers reduced motion.
 *
 *   import { play } from "./player.js";
 *   const stop = play(preElement, await import("./pieces/moonlit-sea.js"));
 */

import { withLook, restyle } from "./glyphs.js";
import { paint, renderMode, cellAspect, CELL_W, GlyphAtlas } from "./canvas.js";

export const frameText = (f) => (typeof f === "string" ? f : f.text);

/**
 * Pieces with settings (meta.params, e.g. a repo name and a star count) take
 * them in create(values). withParams returns the same module shape with the
 * values filled in and cleaned, so play(), the looks and every export work on
 * it unchanged. Unknown keys are ignored; text is trimmed to printable ASCII
 * and its max length, numbers are clamped to their range.
 *
 *   play(pre, withParams(piece, { repo: "you/your-repo", stars: 250 }))
 */
export function withParams(mod, values = {}) {
  const P = mod && mod.meta && mod.meta.params;
  if (!P) return mod;
  const v = {};
  for (const [k, d] of Object.entries(P)) {
    const raw = values[k];
    if (d.type === "number") {
      const n = Math.round(Number(raw));
      v[k] = Number.isFinite(n) && raw !== "" && raw !== null && raw !== undefined ? Math.min(d.max ?? Infinity, Math.max(d.min ?? -Infinity, n)) : d.default;
    } else {
      const s = raw === undefined || raw === null ? d.default : String(raw).replace(/[^\x20-\x7e]/g, "").trim().slice(0, d.max || 40);
      v[k] = s || d.default;
    }
  }
  return { meta: mod.meta, default: () => mod.default(v), params: v };
}

/**
 * Play a piece module in a <pre>. Options: speed (1), still (false: honour
 * reduced motion), look ({ look, chars, all, mono, gamma }, see glyphs.js),
 * onFrame(frame, t).
 */
export function play(pre, mod, opts = {}) {
  const meta = mod.meta, look = { ...(opts.look || {}) };
  if (meta.cell === "square" && look.lift === undefined) look.lift = false; // photos keep their true colours
  if (meta.dots) for (const k in meta.dots) if (look[k] === undefined) look[k] = meta.dots[k]; // the piece's own halftone tuning
  const mode = renderMode(meta, look);
  const speed = opts.speed ?? 1;
  const reduce = opts.still ?? (typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches);
  // Square-cell pieces keep their shape as text by closing up the lines.
  pre.style.lineHeight = meta.cell === "square" ? String(CELL_W) : "";
  let render;
  // Everything draws on a canvas over the <pre>: halftone looks as true
  // circles or squares, text looks through a glyph atlas. The <pre> keeps
  // its prerendered text for screen readers, search and no-JS visitors.
  // (The old innerHTML-per-frame path was removed: no HTML is ever injected.)
  const draw = mode === "text" ? withLook(mod.default(), meta.palette, look) : mod.default();
  // Pictures in a text look: below MERGE_PX a cell is too small to read, so k x k cells
  // merge into one glyph (see restyleMerged). Same look, a fraction of the draw calls.
  const raw = mode === "text" && meta.cell === "square" ? mod.default() : null, MERGE_PX = 5;
  if (!pre._canvas) {
    pre._canvas = document.createElement("canvas");
    pre._canvas.setAttribute("aria-hidden", "true");
    pre._canvas.style.display = "block";
    pre._canvas.style.maxWidth = "100%";
    pre.after(pre._canvas);
  }
  const cv = pre._canvas, ctx = cv.getContext("2d"), aspect = cellAspect(meta), atlas = new GlyphAtlas();
  // Read the font size and colour from CSS rarely, not every frame: getComputedStyle
  // forces a style pass, which is what made big pages stutter.
  let px = 12, color = "#e4e4e7", checked = -1;
  const measure = () => {
    pre.style.display = "";
    const cs = getComputedStyle(pre); px = parseFloat(cs.fontSize) || 12; color = cs.color;
    pre.style.display = "none";
  };
  measure();
  render = (t) => {
    const now = performance.now();
    if (now - checked > 500) { checked = now; measure(); }
    const cw = px * CELL_W, ch = cw * aspect, dpr = Math.min(2, window.devicePixelRatio || 1);
    const k = raw && cw < MERGE_PX ? Math.ceil(MERGE_PX / cw) : 1;
    const f = k > 1 ? restyle(raw(t), meta.palette, { ...look, merge: k }) : draw(t);
    const W = Math.ceil(meta.cols * cw), H = Math.ceil(meta.rows * ch);
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) {
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      cv.style.width = W + "px"; cv.style.height = H + "px";
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    paint(ctx, f, f.palette || meta.palette, { ...look, cw: cw * k, ch: ch * k, mode, ink: color, atlas, dpr });
    if (opts.onFrame) opts.onFrame(f, t);
  };
  render(opts.t0 ?? 0);
  if (reduce || meta.still) return () => {};
  let raf = 0, visible = true, elapsed = opts.t0 ?? 0, prev = 0, stopped = false;
  const step = 1000 / Math.min(meta.fps, opts.maxFps || 60);
  // A random phase per player: a page of cards started together would otherwise all
  // redraw on the same frame (one long frame, then idle ones), which reads as stutter.
  let last = (typeof performance !== "undefined" ? performance.now() : 0) - Math.random() * step;
  // A piece paints the whole grid (192×108 cells here) — more than one frame's
  // budget. A redraw that lands mid-scroll therefore reads as a hitch in the
  // page itself. Freeze while the page is really moving and resume a beat after
  // it settles: scrollY is sampled every frame, so coalesced or late scroll
  // events cannot fool the check, and elapsed only advances on drawing frames,
  // so the picture picks up exactly where it left off.
  const SCROLL_SETTLE_MS = 130;
  let lastY = typeof window !== "undefined" ? window.scrollY : 0, movedAt = -1e9;
  const loop = (now) => {
    if (stopped) return;
    raf = requestAnimationFrame(loop);
    if (!visible) { prev = now; return; }
    if (typeof window !== "undefined") {
      const y = window.scrollY;
      if (y !== lastY) { lastY = y; movedAt = now; }
      if (now - movedAt < SCROLL_SETTLE_MS) { prev = now; return; }
    }
    if (prev) elapsed += ((now - prev) / 1000) * speed;
    prev = now;
    if (now - last < step) return;
    last = now - ((now - last) % step); // keep the phase instead of snapping to this frame
    render(elapsed);
  };
  let io;
  if (typeof IntersectionObserver !== "undefined") {
    io = new IntersectionObserver((es) => { visible = es[0].isIntersecting; }, { rootMargin: "100px" });
    io.observe(pre._canvas || pre);
  }
  raf = requestAnimationFrame(loop);
  return () => { stopped = true; cancelAnimationFrame(raf); if (io) io.disconnect(); };
}
