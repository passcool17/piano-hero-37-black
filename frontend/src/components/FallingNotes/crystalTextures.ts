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

/** Pointed hexagonal outline: sharp tips at top and bottom, straight side walls. */
export function gemOutline(w: number, h: number, variant: number, inset = 3): Pt[] {
  const v = ((variant % 3) + 3) % 3;
  const shoulder = v === 0 ? 0.2 : v === 1 ? 0.26 : 0.16;
  const tipShift = v === 2 ? -4 : v === 1 ? 3 : 0;
  return [
    [w / 2 + tipShift, inset],
    [w - inset, inset + h * shoulder],
    [w - inset, h - inset - h * shoulder],
    [w / 2 - tipShift * 0.5, h - inset],
    [inset, h - inset - h * shoulder],
    [inset, inset + h * shoulder],
  ];
}

function path(ctx: CanvasRenderingContext2D, pts: Pt[]) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
}

function facet(ctx: CanvasRenderingContext2D, pts: Pt[], fill: string) {
  path(ctx, pts);
  ctx.fillStyle = fill;
  ctx.fill();
}

/**
 * Cut gemstone with pointed ends, 5 facet planes of distinct brightness,
 * translucent body, bright rim, inner glow core and a white specular streak.
 * Drawn once per colour+variant and cached.
 */
export function crystalCanvas(color: number, variant: number): HTMLCanvasElement {
  const key = color.toString(16) + ":" + variant;
  const hit = cache.get(key);
  if (hit) return hit;

  const w = CRYSTAL_TEX_W;
  const h = CRYSTAL_TEX_H;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  const v = ((variant % 3) + 3) % 3;
  const outer = gemOutline(w, h, v, 3);
  const [top, ur, lr, bot, ll, ul] = outer;
  const cx = w / 2;
  const cy = h / 2;

  // Soft outer halo, gem-shaped, so the stone looks luminous without a rectangular glow.
  ctx.save();
  ctx.shadowColor = hex(mix(color, 0xffffff, 0.35), 0.9);
  ctx.shadowBlur = 7;
  path(ctx, outer);
  ctx.fillStyle = hex(color, 0.55);
  ctx.fill();
  ctx.restore();

  ctx.save();
  path(ctx, outer);
  ctx.clip();

  // Translucent body.
  ctx.fillStyle = hex(color, 0.55);
  ctx.fillRect(0, 0, w, h);

  // Inner table, inset, splits the stone into a crown, a pavilion and side walls.
  const ix = 15;
  const table: Pt[] = [
    [cx, h * 0.2],
    [w - ix, h * 0.32],
    [w - ix, h * 0.68],
    [cx, h * 0.8],
    [ix, h * 0.68],
    [ix, h * 0.32],
  ];
  const [tTop, tUR, tLR, tBot, tLL, tUL] = table;

  // 1. Left wall: dark.
  facet(ctx, [ul, ll, tLL, tUL], hex(mix(color, 0x000000, 0.45), 0.78));
  // 2. Right wall: bright lit band.
  facet(ctx, [ur, lr, tLR, tUR], hex(mix(color, 0xffffff, 0.62), 0.92));
  // 3. Crown (top): medium-bright, split left/right.
  facet(ctx, [top, ul, tUL, tTop], hex(mix(color, 0xffffff, 0.25), 0.7));
  facet(ctx, [top, ur, tUR, tTop], hex(mix(color, 0xffffff, 0.8), 0.85));
  // 4. Pavilion (bottom).
  facet(ctx, [bot, ll, tLL, tBot], hex(mix(color, 0x000000, 0.25), 0.72));
  facet(ctx, [bot, lr, tLR, tBot], hex(mix(color, 0xffffff, 0.4), 0.78));
  // 5. Table: translucent, slightly deeper so facets read around it.
  facet(ctx, table, hex(mix(color, 0x000000, v === 1 ? 0.2 : 0.08), 0.5));

  // Inner glow core behind the letter.
  const glow = ctx.createRadialGradient(cx, cy, 1, cx, cy, w * 0.42);
  glow.addColorStop(0, hex(mix(color, 0xffffff, 0.75), 0.85));
  glow.addColorStop(0.55, hex(mix(color, 0xffffff, 0.3), 0.45));
  glow.addColorStop(1, hex(color, 0));
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  // White specular streak across the upper-right crown.
  ctx.save();
  ctx.translate(cx + 8, h * 0.2);
  ctx.rotate(-0.9 + v * 0.15);
  const streak = ctx.createLinearGradient(0, -3, 0, 3);
  streak.addColorStop(0, "rgba(255,255,255,0)");
  streak.addColorStop(0.5, "rgba(255,255,255,0.95)");
  streak.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = streak;
  ctx.fillRect(-16, -2.2, 34, 4.4);
  ctx.restore();

  // Facet seam lines.
  ctx.strokeStyle = "rgba(255,255,255,0.55)";
  ctx.lineWidth = 1.2;
  const seams: Array<[Pt, Pt]> = [
    [top, tTop],
    [ul, tUL],
    [ur, tUR],
    [ll, tLL],
    [lr, tLR],
    [bot, tBot],
  ];
  for (const [a, b] of seams) {
    ctx.beginPath();
    ctx.moveTo(a[0], a[1]);
    ctx.lineTo(b[0], b[1]);
    ctx.stroke();
  }
  ctx.restore();

  // Bright rim, about 2 px on the displayed note (texture is ~2-4x note size).
  path(ctx, outer);
  ctx.strokeStyle = hex(mix(color, 0xffffff, 0.85), 1);
  ctx.lineWidth = 5;
  ctx.lineJoin = "miter";
  ctx.stroke();
  path(ctx, outer);
  ctx.strokeStyle = "rgba(255,255,255,0.95)";
  ctx.lineWidth = 2;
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
