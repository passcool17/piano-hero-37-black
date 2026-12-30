/** Pre-rendered cut-gemstone textures for Piano Hero 37 Black falling notes. */

export const CRYSTAL_TEX_W = 96;
export const CRYSTAL_TEX_H = 192;

const cache = new Map<string, HTMLCanvasElement>();

function hex(color: number, alpha = 1): string {
  const r = (color >> 16) & 0xff;
  const g = (color >> 8) & 0xff;
  const b = color & 0xff;
  return "rgba(" + r + "," + g + "," + b + "," + alpha + ")";
}

function mix(color: number, toward: number, t: number): number {
  const r = Math.round(((color >> 16) & 0xff) * (1 - t) + ((toward >> 16) & 0xff) * t);
  const g = Math.round(((color >> 8) & 0xff) * (1 - t) + ((toward >> 8) & 0xff) * t);
  const b = Math.round((color & 0xff) * (1 - t) + (toward & 0xff) * t);
  return (r << 16) | (g << 8) | b;
}

type Pt = [number, number];

/** Emerald-cut outline: rectangle with chamfered corners (octagon). Chamfer stays a fixed share of width. */
export function gemOutline(w: number, h: number, _variant: number, inset = 3): Pt[] {
  return emeraldOctagon(w, h, inset, chamferSize(w, h));
}

function chamferSize(w: number, h: number): number {
  return Math.max(6, Math.min(w * 0.18, h * 0.28, w * 0.28));
}

function emeraldOctagon(w: number, h: number, inset: number, chamfer: number): Pt[] {
  const x0 = inset;
  const y0 = inset;
  const x1 = w - inset;
  const y1 = h - inset;
  const c = Math.max(2, Math.min(chamfer, (x1 - x0) / 2 - 1, (y1 - y0) / 2 - 1));
  return [
    [x0 + c, y0],
    [x1 - c, y0],
    [x1, y0 + c],
    [x1, y1 - c],
    [x1 - c, y1],
    [x0 + c, y1],
    [x0, y1 - c],
    [x0, y0 + c],
  ];
}

function path(ctx: CanvasRenderingContext2D, pts: Pt[]) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
}

/**
 * Emerald cut: octagon outline, flat rectangular table, concentric stepped facet rings.
 * Texture height follows the note aspect, so chamfered corners keep their size on long notes.
 */
export function crystalCanvas(
  color: number,
  variant: number,
  aspect = CRYSTAL_TEX_H / CRYSTAL_TEX_W
): HTMLCanvasElement {
  const ratio = Math.max(0.45, Math.min(8, aspect));
  const bucket = Math.round(ratio * 16) / 16;
  const key = color.toString(16) + ":" + variant + ":" + bucket.toFixed(4);
  const hit = cache.get(key);
  if (hit) return hit;

  const w = CRYSTAL_TEX_W;
  const h = Math.max(36, Math.round(w * bucket));
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  const v = ((variant % 3) + 3) % 3;
  const chamfer = chamferSize(w, h);
  const outer = emeraldOctagon(w, h, 3, chamfer);
  const cx = w / 2;
  const cy = h / 2;

  ctx.save();
  ctx.shadowColor = hex(mix(color, 0xffffff, 0.3), 0.7);
  ctx.shadowBlur = 5;
  path(ctx, outer);
  ctx.fillStyle = hex(color, 0.7);
  ctx.fill();
  ctx.restore();

  ctx.save();
  path(ctx, outer);
  ctx.clip();

  // Outer step: bright rim band.
  path(ctx, outer);
  ctx.fillStyle = hex(mix(color, 0xffffff, 0.55), 0.95);
  ctx.fill();

  // Step rings toward the table. Each ring a different brightness.
  const rings: Array<[number, number, number]> = [
    [9, 0.08, 0.92],
    [16, -0.22, 0.9],
    [23, 0.28, 0.88],
  ];
  for (const [inset, tone, alpha] of rings) {
    const ring = emeraldOctagon(w, h, inset, Math.max(3, chamfer - inset * 0.35));
    path(ctx, ring);
    const fill = tone >= 0 ? mix(color, 0xffffff, tone) : mix(color, 0x000000, -tone);
    ctx.fillStyle = hex(fill, alpha);
    ctx.fill();
    path(ctx, ring);
    ctx.strokeStyle = "rgba(255,255,255,0.55)";
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }

  // Flat rectangular table, slightly chamfered so it stays emerald-cut.
  const tableInsetX = Math.min(30, w * 0.32);
  const tableInsetY = Math.min(30, Math.max(16, h * 0.18));
  const table = emeraldOctagon(
    w - tableInsetX * 2 + 6,
    h - tableInsetY * 2 + 6,
    3,
    Math.max(3, chamfer * 0.45)
  ).map(([x, y]) => [x + tableInsetX - 3, y + tableInsetY - 3] as Pt);
  path(ctx, table);
  ctx.fillStyle = hex(mix(color, 0x000000, v === 1 ? 0.12 : 0.04), 0.72);
  ctx.fill();
  path(ctx, table);
  ctx.strokeStyle = "rgba(255,255,255,0.7)";
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Left wall darker, right wall lit, kept light so steps still read.
  const wall = ctx.createLinearGradient(0, 0, w, 0);
  wall.addColorStop(0, "rgba(0,0,0,0.28)");
  wall.addColorStop(0.45, "rgba(0,0,0,0)");
  wall.addColorStop(1, "rgba(255,255,255,0.22)");
  ctx.fillStyle = wall;
  ctx.fillRect(0, 0, w, h);

  // Inner glow behind the letter.
  const glow = ctx.createRadialGradient(cx, cy, 1, cx, cy, Math.min(w, h) * 0.42);
  glow.addColorStop(0, hex(mix(color, 0xffffff, 0.8), 0.7));
  glow.addColorStop(0.6, hex(mix(color, 0xffffff, 0.25), 0.22));
  glow.addColorStop(1, hex(color, 0));
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  // Specular streak on the upper-right table edge.
  ctx.save();
  ctx.translate(cx + w * 0.1, Math.min(cy - 6, h * 0.28));
  ctx.rotate(-0.55 + v * 0.08);
  const streak = ctx.createLinearGradient(0, -2.5, 0, 2.5);
  streak.addColorStop(0, "rgba(255,255,255,0)");
  streak.addColorStop(0.5, "rgba(255,255,255,0.9)");
  streak.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = streak;
  ctx.fillRect(-w * 0.16, -2, w * 0.32, 4);
  ctx.restore();
  ctx.restore();

  path(ctx, outer);
  ctx.strokeStyle = hex(mix(color, 0xffffff, 0.85), 1);
  ctx.lineWidth = 3.5;
  ctx.lineJoin = "miter";
  ctx.stroke();
  path(ctx, outer);
  ctx.strokeStyle = "rgba(255,255,255,0.95)";
  ctx.lineWidth = 1.6;
  ctx.stroke();

  cache.set(key, c);
  return c;
}

let star: HTMLCanvasElement | null = null;
/** Small 4-point twinkle star, white, drawn once. */
export function twinkleCanvas(): HTMLCanvasElement {
  if (star) return star;
  const s = 48;
  const c = document.createElement("canvas");
  c.width = s;
  c.height = s;
  const ctx = c.getContext("2d")!;
  const m = s / 2;
  const g = ctx.createRadialGradient(m, m, 0, m, m, m);
  g.addColorStop(0, "rgba(255,255,255,0.9)");
  g.addColorStop(0.35, "rgba(255,255,255,0.25)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);
  ctx.fillStyle = "rgba(255,255,255,1)";
  ctx.beginPath();
  ctx.moveTo(m, 2);
  ctx.quadraticCurveTo(m + 2, m - 2, s - 2, m);
  ctx.quadraticCurveTo(m + 2, m + 2, m, s - 2);
  ctx.quadraticCurveTo(m - 2, m + 2, 2, m);
  ctx.quadraticCurveTo(m - 2, m - 2, m, 2);
  ctx.fill();
  star = c;
  return c;
}

export function crystalVariant(midi: number, startSeconds: number): number {
  return Math.abs(Math.round(midi * 17 + startSeconds * 100)) % 3;
}
