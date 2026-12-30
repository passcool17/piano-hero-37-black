/** Pre-rendered cut-gemstone textures for Piano Hero 37 Black falling notes. */

export const CRYSTAL_TEX_W = 72;
export const CRYSTAL_TEX_H = 144;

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

function facet(ctx: CanvasRenderingContext2D, pts: Array<[number, number]>, fill: string) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

function gemPath(ctx: CanvasRenderingContext2D, w: number, h: number, cut: number, inset: number) {
  const x = inset;
  const y = inset;
  const r = w - inset;
  const b = h - inset;
  ctx.beginPath();
  ctx.moveTo(x + cut, y);
  ctx.lineTo(r - cut, y);
  ctx.lineTo(r, y + cut);
  ctx.lineTo(r, b - cut);
  ctx.lineTo(r - cut, b);
  ctx.lineTo(x + cut, b);
  ctx.lineTo(x, b - cut);
  ctx.lineTo(x, y + cut);
  ctx.closePath();
}

/** Draw one cut gemstone: chamfered corners, lit walls, inner facets. variant changes the cut. */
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
  const cut = v === 0 ? 12 : v === 1 ? 16 : 9;
  const inset = 2;
  const tilt = v === 2 ? -3 : v === 1 ? 4 : 0;

  ctx.save();
  gemPath(ctx, w, h, cut, inset);
  ctx.clip();

  const body = ctx.createLinearGradient(0, 0, w, h);
  body.addColorStop(0, hex(mix(color, 0xffffff, 0.42), 0.95));
  body.addColorStop(0.38, hex(mix(color, 0xffffff, 0.08), 0.9));
  body.addColorStop(1, hex(mix(color, 0x000000, 0.12), 0.92));
  ctx.fillStyle = body;
  ctx.fillRect(0, 0, w, h);

  // Inner glow behind the letter, kept soft so the letter stays crisp.
  const glow = ctx.createRadialGradient(w * 0.5, h * 0.48, 2, w * 0.5, h * 0.5, w * 0.55);
  glow.addColorStop(0, hex(mix(color, 0xffffff, 0.55), 0.55));
  glow.addColorStop(1, hex(color, 0));
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  // Crown facets around the walls.
  facet(
    ctx,
    [
      [inset + cut, inset],
      [w - inset - cut, inset],
      [w - inset - cut - 6, inset + 18],
      [inset + cut + 6, inset + 16 + tilt],
    ],
    hex(mix(color, 0xffffff, 0.78), 0.72)
  );
  facet(
    ctx,
    [
      [inset, inset + cut],
      [inset + cut, inset],
      [inset + cut + 7, inset + 18],
      [inset + 8, inset + cut + 16],
    ],
    hex(mix(color, 0xffffff, 0.35), 0.55)
  );
  facet(
    ctx,
    [
      [w - inset, inset + cut],
      [w - inset - cut, inset],
      [w - inset - cut - 6, inset + 16],
      [w - inset - 7, inset + cut + 18],
    ],
    hex(0xffffff, 0.62)
  );

  // Side walls catching light.
  facet(
    ctx,
    [
      [inset, inset + cut],
      [inset + 11, inset + cut + 8 + tilt],
      [inset + 10, h - inset - cut - 8],
      [inset, h - inset - cut],
    ],
    hex(mix(color, 0x000000, 0.22), 0.45)
  );
  facet(
    ctx,
    [
      [w - inset, inset + cut],
      [w - inset - 10, inset + cut + 6 - tilt],
      [w - inset - 9, h - inset - cut - 6],
      [w - inset, h - inset - cut],
    ],
    hex(mix(color, 0xffffff, 0.62), 0.62)
  );

  // Pavilion facets at the foot.
  facet(
    ctx,
    [
      [inset + cut, h - inset],
      [w - inset - cut, h - inset],
      [w - inset - cut - 5, h - inset - 18],
      [inset + cut + 6, h - inset - 16 - tilt],
    ],
    hex(mix(color, 0xffffff, 0.32), 0.5)
  );
  facet(
    ctx,
    [
      [inset, h - inset - cut],
      [inset + cut, h - inset],
      [inset + cut + 8, h - inset - 16],
      [inset + 8, h - inset - cut - 10],
    ],
    hex(mix(color, 0x000000, 0.1), 0.4)
  );
  facet(
    ctx,
    [
      [w - inset, h - inset - cut],
      [w - inset - cut, h - inset],
      [w - inset - cut - 7, h - inset - 15],
      [w - inset - 6, h - inset - cut - 12],
    ],
    hex(mix(color, 0xffffff, 0.5), 0.55)
  );

  // Diagonal inner facets, away from the centre letter.
  facet(
    ctx,
    [
      [inset + 6, h * 0.28],
      [w * 0.42, inset + 20],
      [w * 0.55, inset + 30],
      [inset + 8, h * 0.42],
    ],
    hex(0xffffff, 0.22)
  );
  facet(
    ctx,
    [
      [w - inset - 7, h * 0.55],
      [w * 0.58, h * 0.68],
      [w * 0.46, h * 0.78],
      [w - inset - 8, h * 0.66],
    ],
    hex(mix(color, 0x000000, 0.18), 0.28)
  );

  ctx.restore();

  // Lit outer walls.
  gemPath(ctx, w, h, cut, inset);
  ctx.strokeStyle = hex(mix(color, 0xffffff, 0.9), 1);
  ctx.lineWidth = 2.6;
  ctx.stroke();
  gemPath(ctx, w, h, cut, inset + 1.4);
  ctx.strokeStyle = "rgba(255,255,255,0.85)";
  ctx.lineWidth = 1;
  ctx.stroke();

  cache.set(key, c);
  return c;
}

export function crystalVariant(midi: number, startSeconds: number): number {
  return Math.abs(Math.round(midi * 17 + startSeconds * 100)) % 3;
}
