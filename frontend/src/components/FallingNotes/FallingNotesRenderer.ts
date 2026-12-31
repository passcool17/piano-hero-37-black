import * as PIXI from "pixi.js";
import { renderOnDemand } from "../../utils/renderOnDemand";
import { isBlackKey, midiToNoteName, midiToPitch } from "@bach-to-basics/shared";
import type { NoteEvent } from "@bach-to-basics/shared";
import type {
  NoteFilter,
  ColorTheme,
  CustomColors,
  NoteLabelMode,
  ImpactStyle,
} from "../../store/useAppStore";
import type { SustainRange } from "@bach-to-basics/shared";
import { useAppStore } from "../../store/useAppStore";
import { pitchColorNum, type PitchPalette } from "../../utils/pitchColors";
import { blackThemeAt, blackNoteColor, type BlackTheme } from "../../utils/blackThemes";
import {
  crystalCanvas,
  crystalVariant,
  gemOutline,
  twinkleCanvas,
  CRYSTAL_TEX_W,
} from "./crystalTextures";
import { heroScore } from "../../engine/HeroScore";
import bus from "../../engine/EventBus";

// ── Layout constants ──────────────────────────────────────────────────────────
// Yamaha PSS-A50: 37 keys, C2 to C5 by default (owner's manual, keyboard diagram p.12)
const MIDI_MIN = 36; // C2
const MIDI_MAX = 72; // C5
const FULL_MIN = 21;
const FULL_MAX = 108;
const POOL_SIZE = 1200;
// Clavier look (reference video dg1lmBe0S-M): black starry background, glowing rounded
// blocks, glow and sparks at impact, luminous line above the keys, crescent moon.
const CLAVIER_LOOK = true;

function isWhite(midi: number) {
  return !isBlackKey(midi);
}

// Index over the full 88 keys, shifted so that C2 (MIDI_MIN) is at x = 0.
// Notes outside C2-C5 keep their real position, just outside the visible area.
const whiteKeyIndex: number[] = new Array(FULL_MAX + 1).fill(0);
let wi = 0;
for (let m = FULL_MIN; m <= FULL_MAX; m++) {
  whiteKeyIndex[m] = wi;
  if (isWhite(m)) wi++;
}
const WHITE_OFFSET = whiteKeyIndex[MIDI_MIN];
for (let m = FULL_MIN; m <= FULL_MAX; m++) whiteKeyIndex[m] -= WHITE_OFFSET;
let TOTAL_WHITE_KEYS = 0;
for (let m = MIDI_MIN; m <= MIDI_MAX; m++) if (isWhite(m)) TOTAL_WHITE_KEYS++;

// ── Gradient helpers ──────────────────────────────────────────────────────────
/**
 * Linear-interpolate each RGB channel from c1 toward c2 by factor t (0=c1, 1=c2).
 * Unlike multiplicative lighten(), this NEVER blows light colours to pure white.
 */
function mixColor(c1: number, c2: number, t: number): number {
  const r1 = (c1 >> 16) & 0xff,
    r2 = (c2 >> 16) & 0xff;
  const g1 = (c1 >> 8) & 0xff,
    g2 = (c2 >> 8) & 0xff;
  const b1 = c1 & 0xff,
    b2 = c2 & 0xff;
  return (
    (Math.round(r1 + (r2 - r1) * t) << 16) |
    (Math.round(g1 + (g2 - g1) * t) << 8) |
    Math.round(b1 + (b2 - b1) * t)
  );
}

function makeGradient(base: number): PIXI.FillGradient {
  return new PIXI.FillGradient({
    type: "linear",
    start: { x: 0, y: 0 },
    end: { x: 0, y: 1 },
    textureSpace: "local",
    colorStops: [
      { offset: 0, color: mixColor(base, 0xffffff, 0.55) }, // bright top - always colored, never pure white
      { offset: 0.22, color: mixColor(base, 0xffffff, 0.22) }, // slightly bright
      { offset: 0.62, color: base }, // solid base
      { offset: 1, color: mixColor(base, 0x000000, 0.3) }, // deeper bottom
    ],
  });
}

// ── ImpactFlash ───────────────────────────────────────────────────────────────
// Soft bloom effect: two expanding filled halos + a brief central sparkle.
// No hard strokes, no particles - purely diffuse light that dissolves gently.
class ImpactFlash {
  container: PIXI.Container;
  private outerBloom: PIXI.Graphics; // large, very soft, low-opacity halo
  private innerBloom: PIXI.Graphics; // smaller, slightly more visible glow
  private sparkle: PIXI.Graphics; // tiny bright flash at moment of contact
  active = false;
  private t = 0;
  private noteW = 0;
  private baseColor = 0xffffff;

  constructor() {
    this.container = new PIXI.Container();
    this.outerBloom = new PIXI.Graphics();
    this.innerBloom = new PIXI.Graphics();
    this.sparkle = new PIXI.Graphics();
    // Render back-to-front: outer halo, inner glow, sparkle on top
    this.container.addChild(this.outerBloom, this.innerBloom, this.sparkle);
    this.container.visible = false;
  }

  trigger(cx: number, cy: number, w: number, color: number) {
    this.noteW = w;
    this.baseColor = color;
    this.t = 0;
    this.active = true;
    this.container.visible = true;
    this.container.x = cx;
    this.container.y = cy;
    this._draw();
  }

  /** dtFrames: PIXI ticker.deltaTime (1.0 = one 60fps frame). Frame-rate independent. */
  advance(dtFrames: number): boolean {
    this.t += dtFrames * 0.033; // ~500ms total at 60fps
    if (this.t >= 1) {
      this.reset();
      return true;
    }
    this._draw();
    return false;
  }

  private _draw() {
    const { t, noteW, baseColor } = this;
    // Cubic ease-out: rapid initial expansion that smoothly decelerates
    const et = 1 - (1 - t) * (1 - t) * (1 - t);

    // ── Inner bloom - note-colored soft glow ─────────────────────────────────
    const r1 = noteW * 0.4 + et * noteW * 1.5;
    this.innerBloom.clear();
    this.innerBloom.circle(0, 0, r1);
    this.innerBloom.fill({
      color: CLAVIER_LOOK ? mixColor(baseColor, 0xffffff, 0.4) : baseColor,
      alpha: (1 - t) * (CLAVIER_LOOK ? 0.55 : 0.28),
    });

    // ── Outer bloom - large diffuse halo, 80ms delayed start ─────────────────
    const t2 = Math.max(0, t - 0.1);
    const et2 = 1 - (1 - t2) * (1 - t2) * (1 - t2);
    const r2 = noteW * 0.4 + et2 * noteW * 3.0;
    this.outerBloom.clear();
    this.outerBloom.circle(0, 0, r2);
    this.outerBloom.fill({ color: baseColor, alpha: (1 - t2) * 0.1 });

    // ── Sparkle - bright note-colored flash that exists only for the first ~100ms ──
    // Using baseColor (the note's own color) instead of white so it's visible in
    // both dark and light mode (white would be invisible on the light #EEF1FA bg).
    const sa = Math.max(0, 1 - t * 5.0);
    this.sparkle.clear();
    if (sa > 0) {
      const sr = noteW * 0.35 * (1 - et);
      if (sr > 0.5) {
        this.sparkle.circle(0, 0, sr);
        this.sparkle.fill({ color: baseColor, alpha: sa * 0.8 });
      }
    }
  }

  reset() {
    this.active = false;
    this.container.visible = false;
    this.outerBloom.clear();
    this.innerBloom.clear();
    this.sparkle.clear();
  }
}

// ── NoteBar ───────────────────────────────────────────────────────────────────
let labelResolution = 1;
const labelWidthCache = new Map<string, number>();

class NoteBar {
  container: PIXI.Container;
  bg: PIXI.Graphics;
  crystal: PIXI.Sprite;
  glint: PIXI.Sprite;
  crystalUsed = false;
  crystalVariant = 0;
  shattered = false;
  missedDim = false;
  consuming = false;
  releasedEarly = false;
  endBurst = false;
  clipMask: PIXI.Graphics | null = null;
  private glow: PIXI.Graphics; // Clavier look: soft halo around the block
  private flash: PIXI.Graphics; // Clavier look: bright leading edge at the strike line
  private flashHolder: PIXI.Container | null = null;
  private labelHolder: PIXI.Container | null = null;
  /** Seconds since this bar reached the strike line (-1: not yet) */
  hitAge = -1;
  private label: PIXI.Text;
  /** Whether this bar's label should be shown at all (text non-empty AND bar big enough). */
  private labelWanted = false;
  /** Cached at configure() time so relabel() can recompute labelWanted without re-rendering the bar. */
  private barWidth = 0;
  private barHeight = 0;
  note: NoteEvent | null = null;
  active = false;
  impactFired = false;
  baseColor = 0;

  constructor() {
    this.container = new PIXI.Container();
    this.bg = new PIXI.Graphics();
    this.crystal = new PIXI.Sprite(PIXI.Texture.EMPTY);
    this.crystal.visible = false;
    this.glint = new PIXI.Sprite(PIXI.Texture.WHITE);
    this.glint.blendMode = "add";
    this.glint.alpha = 0;
    this.glint.visible = false;
    this.glow = new PIXI.Graphics();
    this.flash = new PIXI.Graphics();
    this.flash.blendMode = "add";
    this.flash.visible = false;
    this.label = new PIXI.Text({
      text: "",
      style: {
        fontSize: 11,
        fill: 0x0b0f14,
        fontFamily: "Space Grotesk, system-ui, sans-serif",
        fontWeight: "800",
        // A thin, solid outline keeps contrast on dark notes without a blurred halo.
        stroke: { color: 0xffffff, width: 1.5, join: "round" },
      },
    });
    this.label.anchor.set(0.5, 0.5);
    this.label.roundPixels = true;
    this.container.addChild(this.glow, this.bg, this.crystal, this.glint, this.flash, this.label);
    this.container.visible = false;
  }

  configure(
    note: NoteEvent,
    x: number,
    barWidth: number,
    startY: number,
    barHeight: number,
    gradient: PIXI.FillGradient,
    baseColor: number,
    labelText: string,
    cornerRadius: number,
    showOutline: boolean
  ) {
    this.note = note;
    this.active = true;
    this.impactFired = false;
    this.hitAge = -1;
    this.flash.visible = false;
    this.baseColor = baseColor;
    this.barWidth = barWidth;
    this.barHeight = barHeight;
    this.container.visible = true;
    this.container.x = x;
    this.container.y = startY;

    const r = Math.min(cornerRadius, barWidth * 0.25);
    this.bg.clear();
    this.glow.clear();
    this.shattered = false;
    this.missedDim = false;
    this.consuming = false;
    this.releasedEarly = false;
    this.endBurst = false;
    this.clearClip();
    this.crystalUsed = false;
    this.crystal.visible = false;
    this.glint.visible = false;
    if (CLAVIER_LOOK) {
      const variant = crystalVariant(note.midi, note.startSeconds);
      const tex = crystalTexture(baseColor, variant, barHeight / Math.max(1, barWidth));
      this.crystal.texture = tex;
      this.crystal.width = barWidth;
      this.crystal.height = barHeight;
      this.crystal.visible = true;
      this.crystal.alpha = 1;
      this.crystalUsed = true;
      this.bg.visible = false;
      this.glint.texture = twinkleTexture();
      this.glint.anchor.set(0.5);
      const star = Math.max(7, Math.min(16, barWidth * 0.55));
      this.glint.width = star;
      this.glint.height = star;
      this.glint.tint = 0xffffff;
      this.glint.alpha = 0.9;
      this.glint.visible = true;
      this.crystalVariant = variant;
    } else {
      this.bg.visible = true;
    }
    // Gem halo is baked into the crystal texture. A rounded-rectangle halo
    // would fill the cut corners and make the stone look like a flat bar.
    this.glow.visible = !CLAVIER_LOOK;

    if (CLAVIER_LOOK) {
      // Neon glass: translucent gradient core (lighter, glassy top, deeper foot),
      // crisp bright rim, and a thin inner sheen near the top.
      const rad = Math.min(r, barWidth * 0.25);
      // Kassia crystal gem bar: luminous translucent body, faceted inner sheen,
      // micro-crystal sparkles baked once on configure (zero per-frame cost), crisp rim.
      this.bg.roundRect(0, 0, barWidth, barHeight, rad);
      this.bg.fill(gradient);
      this.bg.alpha = 0.94;
      if (barWidth > 7 && barHeight > 9) {
        // Top crystal bevel highlight
        this.bg.roundRect(
          2,
          1.5,
          barWidth - 4,
          Math.min(barHeight * 0.22, 6),
          Math.max(1, rad * 0.5)
        );
        this.bg.fill({ color: 0xffffff, alpha: 0.42 });
        // Luminous inner crystal core spine
        const cw = Math.max(2, barWidth * 0.26);
        this.bg.roundRect((barWidth - cw) / 2, barHeight * 0.14, cw, barHeight * 0.72, cw / 2);
        this.bg.fill({ color: mixColor(baseColor, 0xffffff, 0.68), alpha: 0.42 });
        // Micro-crystal particle specks inside the gem (kept clear of the center letter zone for crisp readability)
        const nSpecks = Math.min(8, Math.max(2, Math.floor(barHeight / 18)));
        let seed =
          (note.midi * 7919 + Math.round(note.startSeconds * 100) * 104729) & 0x7fffffff || 17;
        for (let i = 0; i < nSpecks; i++) {
          seed = (seed * 1103515245 + 12345) & 0x7fffffff;
          const edge = (seed & 1) === 0;
          const sx = edge
            ? 2.2 + ((seed % 200) / 200) * 2.5
            : Math.max(2.2, barWidth - 2.2 - ((seed % 200) / 200) * 2.5);
          seed = (seed * 1103515245 + 12345) & 0x7fffffff;
          const sy = 3 + ((seed % 1000) / 1000) * Math.max(1, barHeight - 6);
          if (Math.abs(sy - barHeight * 0.5) < 10 && barWidth < 22) continue;
          const sr = 0.7 + ((seed % 100) / 100) * 0.9;
          this.bg.circle(sx, sy, sr);
          this.bg.fill({ color: 0xffffff, alpha: 0.45 });
        }
      }
      this.bg.roundRect(0, 0, barWidth, barHeight, rad);
      this.bg.stroke({ width: 1.5, color: mixColor(baseColor, 0xffffff, 0.82), alpha: 0.96 });
      // leading-edge flash shape (shown when the bar touches the strike line)
      this.flash.clear();
      const fh = Math.min(7, Math.max(3, barHeight * 0.3));
      this.flash.roundRect(-1, barHeight - fh, barWidth + 2, fh + 1, rad * 0.6);
      this.flash.fill({ color: mixColor(baseColor, 0xffffff, 0.85), alpha: 1 });
      this.flash.roundRect(-4, barHeight - fh - 3, barWidth + 8, fh + 6, rad);
      this.flash.fill({ color: baseColor, alpha: 0.35 });
    } else {
      // Gradient fill (mixColor-based stops, always colored, never pure white)
      this.bg.roundRect(0, 0, barWidth, barHeight, r);
      this.bg.fill(gradient);
    }

    // Subtle white highlight strip at the very top
    if (barHeight > 10 && !CLAVIER_LOOK) {
      const hlH = Math.min(barHeight * 0.18, 7);
      this.bg.roundRect(1, 1, barWidth - 2, hlH, r * 0.6);
      this.bg.fill({ color: 0xffffff, alpha: 0.2 });
    }

    // Border - subtle white tint by default; colored outline when enabled
    if (!CLAVIER_LOOK) {
      this.bg.roundRect(0, 0, barWidth, barHeight, r);
      if (showOutline) {
        this.bg.stroke({ width: 1.5, color: baseColor, alpha: 0.55 });
      } else {
        this.bg.stroke({ width: 1, color: 0xffffff, alpha: 0.15 });
      }
    }

    // Label - position updated each tick for tall notes via updateLabelY()
    // Scale font to fit the bar: tiny bars (≤ 8 px tall or black-key narrow)
    // use size 6-7 so the text doesn't dwarf the note; normal bars use 10.
    this.setLabel(labelText);
    this.label.x = barWidth / 2;
    this.label.y = barHeight / 2;
    this.snapLabel();
    // Show labels whenever the bar is tall enough to hold the text (≥ 6 px)
    // and wide enough to be legible (≥ 7 px).  The 6 px threshold means even
    // the minimum-height (minNoteHeight=8) bars get a label; at tiny sizes the
    // font is already scaled down to 6-7 px so overflow is imperceptible.
    this.labelWanted = labelText.length > 0 && barHeight > 6 && barWidth > 7;
    this.label.visible = this.labelWanted;
  }

  /** Update just the label text on an already-configured bar. Cheap: no re-rendering of bg. */
  relabel(labelText: string) {
    this.setLabel(labelText);
    this.label.x = this.barWidth / 2;
    this.label.y = this.barHeight / 2;
    this.snapLabel();
    this.labelWanted = labelText.length > 0 && this.barHeight > 6 && this.barWidth > 7;
    this.label.visible = this.labelWanted;
  }

  private setLabel(labelText: string) {
    const w = this.barWidth;
    const h = this.barHeight;
    let size = h <= 8 ? 7 : w <= 11 ? 8 : 12;
    if (size === 12 && labelText) {
      // Larger letters are easier to read on a phone; reduce only to fit the bar.
      size = h >= 16 ? 16 : 15;
      const key = labelText + "|" + size;
      let width = labelWidthCache.get(key);
      if (width === undefined) {
        this.label.style.fontSize = size;
        width = PIXI.CanvasTextMetrics.measureText(labelText, this.label.style).width;
        if (labelWidthCache.size > 500) labelWidthCache.clear();
        labelWidthCache.set(key, width);
      }
      const available = Math.max(1, w - 2);
      if (width > available) size = Math.max(12, Math.floor((size * available) / width));
    }
    // Keep short-note letters readable, without letting them spill into neighbouring lanes.
    if (labelText && size < 12) {
      const previous = this.label.style.fontSize;
      this.label.style.fontSize = 12;
      const width = PIXI.CanvasTextMetrics.measureText(labelText, this.label.style).width;
      this.label.style.fontSize = previous;
      const fitted = width > 0 ? Math.floor((12 * Math.max(1, w - 1)) / width) : 12;
      size = Math.max(size, Math.min(12, fitted));
    }
    if (this.label.style.fontSize !== size) this.label.style.fontSize = size;
    this.label.text = labelText;
  }

  private snapLabel() {
    const r = labelResolution;
    this.label.x = Math.round((this.container.x + this.label.x) * r) / r - this.container.x;
    this.label.y = Math.round((this.container.y + this.label.y) * r) / r - this.container.y;
  }

  /** Keep label clamped within the visible portion of the bar (for very tall notes). */
  updateLabelY(containerY: number, barHeight: number, viewportHeight: number) {
    if (!this.labelWanted) {
      this.label.visible = false;
      return;
    }
    // Visible slice of the bar in local coords
    const localTop = Math.max(0, -containerY);
    const localBottom = Math.min(barHeight, viewportHeight - containerY);
    if (localBottom <= localTop) {
      this.label.visible = false;
      return;
    }
    this.label.visible = true;
    const midLocal = (localTop + localBottom) / 2;
    // Only reposition if the natural center is outside the visible slice
    const natural = barHeight / 2;
    this.label.x = this.barWidth / 2;
    this.label.y = natural >= localTop && natural <= localBottom ? natural : midLocal;
    this.snapLabel();
  }

  /** Leading-edge flash while the bar crosses the strike line (age in seconds). */
  setHitFlash(age: number) {
    if (age < 0 || age > 0.45) {
      this.flash.visible = false;
      return;
    }
    this.flash.visible = true;
    this.flash.alpha = Math.max(0, 1 - age / 0.45);
  }

  clearClip() {
    if (this.clipMask) {
      this.container.mask = null;
      this.clipMask.visible = false;
    }
  }

  /** Hide the part of the gem that has already gone below the keyboard line. */
  clipBelow(localHit: number) {
    if (!this.clipMask) {
      this.clipMask = new PIXI.Graphics();
      this.container.addChild(this.clipMask);
    }
    this.clipMask.visible = true;
    this.clipMask.clear();
    const h = Math.max(0, localHit);
    this.clipMask.rect(-8, -8, this.barWidth + 16, h + 8);
    this.clipMask.fill({ color: 0xffffff, alpha: 1 });
    this.container.mask = this.clipMask;
  }

  visibleHeight() {
    return this.barHeight;
  }

  /** Group additive flashes and labels while preserving their original vertical order. */
  syncSeparateParts(flashes: PIXI.Container, labels: PIXI.Container) {
    const clipped = !!this.container.mask;
    if (clipped) {
      // Restore original child order: decorations, then the letter.
      if (this.flash.parent !== this.container)
        this.container.addChildAt(this.flash, this.container.getChildIndex(this.glint) + 1);
      if (this.label.parent !== this.container)
        this.container.addChildAt(this.label, this.container.getChildIndex(this.flash) + 1);
      if (this.flashHolder) this.flashHolder.visible = false;
      if (this.labelHolder) this.labelHolder.visible = false;
      return;
    }

    if (!this.active || !this.container.visible) {
      this.hideSeparateParts();
      return;
    }
    if (this.flash.visible || this.flashHolder) {
      if (!this.flashHolder) {
        this.flashHolder = new PIXI.Container();
        flashes.addChild(this.flashHolder);
      }
      if (this.flash.parent !== this.flashHolder) this.flashHolder.addChild(this.flash);
      this.flashHolder.position.copyFrom(this.container.position);
      this.flashHolder.alpha = this.container.alpha;
      this.flashHolder.visible = this.flash.visible;
    }
    if (!this.labelHolder) {
      this.labelHolder = new PIXI.Container();
      labels.addChild(this.labelHolder);
    }
    if (this.label.parent !== this.labelHolder) this.labelHolder.addChild(this.label);
    this.labelHolder.position.copyFrom(this.container.position);
    this.labelHolder.alpha = this.container.alpha;
    this.labelHolder.visible = this.label.visible;
  }

  hideSeparateParts() {
    if (this.flashHolder) this.flashHolder.visible = false;
    if (this.labelHolder) this.labelHolder.visible = false;
  }

  reset() {
    this.hideSeparateParts();
    this.note = null;
    this.active = false;
    this.impactFired = false;
    this.hitAge = -1;
    this.flash.visible = false;
    this.baseColor = 0;
    this.labelWanted = false;
    this.label.visible = false;
    this.container.visible = false;
  }
}

const crystalTexCache = new Map<string, PIXI.Texture>();

let twinkleTex: PIXI.Texture | null = null;
function twinkleTexture(): PIXI.Texture {
  if (!twinkleTex) twinkleTex = PIXI.Texture.from(twinkleCanvas());
  return twinkleTex;
}

/** Point on the gem rim, t in [0, 1) around the outline, in note pixels. */
function rimPoint(variant: number, t: number, w: number, h: number): [number, number] {
  const texH = Math.max(36, Math.round(CRYSTAL_TEX_W * (h / Math.max(1, w))));
  const pts = gemOutline(CRYSTAL_TEX_W, texH, variant, 3);
  const scaled = pts.map(([x, y]) => [(x / CRYSTAL_TEX_W) * w, (y / texH) * h] as [number, number]);
  const lens: number[] = [];
  let total = 0;
  for (let i = 0; i < scaled.length; i++) {
    const a = scaled[i];
    const b = scaled[(i + 1) % scaled.length];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    lens.push(len);
    total += len;
  }
  let d = (((t % 1) + 1) % 1) * total;
  for (let i = 0; i < scaled.length; i++) {
    if (d <= lens[i] || i === scaled.length - 1) {
      const a = scaled[i];
      const b = scaled[(i + 1) % scaled.length];
      const u = lens[i] === 0 ? 0 : d / lens[i];
      return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
    }
    d -= lens[i];
  }
  return scaled[0];
}

function crystalTexture(color: number, variant: number, aspect: number): PIXI.Texture {
  const bucket = Math.round(Math.max(0.45, Math.min(8, aspect)) * 8) / 8;
  const key = color + ":" + variant + ":" + bucket.toFixed(3);
  const cached = crystalTexCache.get(key);
  if (cached) return cached;
  const tex = PIXI.Texture.from(crystalCanvas(color, variant, bucket));
  crystalTexCache.set(key, tex);
  return tex;
}

type ParticleKind = "spark" | "ember" | "bokeh" | "smoke" | "spore";
interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  decay: number;
  gravity: number;
  color: number;
  kind: ParticleKind;
  phase: number;
  curl: number;
  ox?: number;
  oy?: number;
  born?: number;
  smokeLane?: number;
  smokeOpacity?: number;
  sprite?: PIXI.Sprite;
}

/** Soft radial glow sprite texture, drawn once offscreen (no per-frame shadowBlur). */
function makeGlowTexture(kind: ParticleKind): PIXI.Texture {
  const size = kind === "bokeh" ? 64 : 32;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d")!;
  const R = size / 2;
  const g = ctx.createRadialGradient(R, R, 0, R, R, R);
  if (kind === "spark") {
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.25, "rgba(255,255,255,0.85)");
    g.addColorStop(0.55, "rgba(255,255,255,0.25)");
    g.addColorStop(1, "rgba(255,255,255,0)");
  } else if (kind === "ember") {
    g.addColorStop(0, "rgba(255,255,255,0.95)");
    g.addColorStop(0.35, "rgba(255,255,255,0.45)");
    g.addColorStop(1, "rgba(255,255,255,0)");
  } else if (kind === "smoke") {
    g.addColorStop(0, "rgba(255,255,255,0.30)");
    g.addColorStop(0.25, "rgba(255,255,255,0.25)");
    g.addColorStop(0.5, "rgba(255,255,255,0.15)");
    g.addColorStop(0.75, "rgba(255,255,255,0.05)");
    g.addColorStop(1, "rgba(255,255,255,0)");
  } else {
    g.addColorStop(0, "rgba(255,255,255,0.38)");
    g.addColorStop(0.6, "rgba(255,255,255,0.22)");
    g.addColorStop(0.85, "rgba(255,255,255,0.08)");
    g.addColorStop(1, "rgba(255,255,255,0)");
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return PIXI.Texture.from(c);
}

// ── Options & renderer ────────────────────────────────────────────────────────
export interface FallingNotesOptions {
  width: number;
  height: number;
  viewportSeconds: number;
  fallingNotesLabelMode?: NoteLabelMode;
  /** When true, append the assigned finger digit to each note bar's label */
  showFingering: boolean;
  showHandColors: boolean;
  useFlats: boolean;
  noteFilter: NoteFilter;
  colorTheme: ColorTheme;
  customColors?: CustomColors;
  /** Colour bars by pitch with this palette instead of by hand (null: off) */
  pitchPalette?: PitchPalette | null;
  showGrid?: boolean;
  showMeasureNums?: boolean;
  measureStarts?: number[];
  /** Which visual effect plays when a note reaches the hit line */
  impactStyle?: ImpactStyle;
  /** Minimum pixel height for note bars - prevents staccato slivers */
  minNoteHeight?: number; // default 8
  /** Border radius for note bars (0 = sharp, 12 = pill) */
  noteCornerRadius?: number; // default 4
  /** Draw horizontal beat/measure lines across the canvas */
  showBeatLines?: boolean;
  /** Pre-computed beat start times in seconds */
  beatStarts?: number[];
  /** Draw sustain pedal (CC64) regions as semi-transparent bands */
  showSustainPedal?: boolean;
  /** Sustain pedal on/off ranges in seconds */
  sustainRanges?: SustainRange[];
  /** Draw a colored outline stroke around note bars */
  showNoteOutline?: boolean;
  /** Show ghost indicators for notes that have ended while sustain pedal is held */
  showSustainedNotes?: boolean;
  /** True when the app is in dark mode - used to choose hit-line and beat-line colors */
  darkMode?: boolean;
  /** Active rotating Black theme index (0..2) */
  blackThemeIndex?: number;
}

/** Large note areas are limited; phone-sized areas keep their native sharpness. */
export function notesResolution(width: number, height: number, dpr: number, quality = 1): number {
  const area = width * height;
  if (area < 350_000) return dpr;
  const base = Math.min(dpr, 2, Math.sqrt(1_500_000 / area));
  return Math.max(Math.min(base, 0.75), base * quality);
}

export class FallingNotesRenderer {
  app: PIXI.Application;
  private _initialized = false;
  private noteQuality = 1;
  private frameLast = 0;
  private frameElapsed = 0;
  private frameCount = 0;
  private ewmaFrameMs = 16.7;
  private particleScale = 1;
  private qualityTier: "high" | "tablet" = "high";
  public totalParticlesSpawned = 0;
  public smokeSpawned = 0;
  public sporeSpawned = 0;
  public shatterCount = 0;
  private clock = 0;
  private particleLastTime = 0;
  private particleBurstTimes: number[] = [];
  private sporeHitTimes: number[] = [];
  private heldInput = new Set<number>();
  private onInputOn = (e: { midi: number }) => {
    this.heldInput.add(e.midi);
  };
  private onInputOff = (e: { midi: number }) => {
    this.heldInput.delete(e.midi);
    if (heroScore.state.listen) return;
    for (const bar of this.active.values()) {
      if (
        !bar.note ||
        bar.note.midi !== e.midi ||
        !bar.consuming ||
        bar.releasedEarly ||
        bar.endBurst
      )
        continue;
      if (this.clock < bar.note.endSeconds - 0.05) bar.releasedEarly = true;
    }
  };

  private adaptResolution() {
    const now = performance.now();
    const dt = this.frameLast ? now - this.frameLast : 0;
    this.frameLast = now;
    if (dt > 0 && dt <= 2000) {
      this.ewmaFrameMs = this.ewmaFrameMs * 0.9 + dt * 0.1;
      // Desktop budget: only thin particles when frames are clearly slow.
      this.particleScale = this.ewmaFrameMs > 34 ? 0.55 : this.ewmaFrameMs > 24 ? 0.8 : 1;
      // Tablet tier when frames stay slower than a desktop budget.
      this.qualityTier = this.ewmaFrameMs > 20 ? "tablet" : "high";
    }
    const { width, height } = this.opts;
    if (
      width * height < 350_000 ||
      document.hidden ||
      useAppStore.getState().status !== "playing" ||
      dt <= 0 ||
      dt > 2000
    ) {
      this.frameElapsed = 0;
      this.frameCount = 0;
      return;
    }
    this.frameElapsed += dt;
    this.frameCount++;
    if (this.frameElapsed < 2500) return;
    const average = this.frameElapsed / this.frameCount;
    this.frameElapsed = 0;
    this.frameCount = 0;
    if (average <= 50) return;
    const dpr = window.devicePixelRatio || 1;
    const current = notesResolution(width, height, dpr, this.noteQuality);
    const nextQuality = this.noteQuality * 0.75;
    const next = notesResolution(width, height, dpr, nextQuality);
    if (next < current) {
      this.noteQuality = nextQuality;
      labelResolution = next;
      this.app.renderer.resize(width, height, next);
      this.frameLast = 0;
    }
  }
  private opts: FallingNotesOptions;
  private pool: NoteBar[] = [];
  private active = new Map<string, NoteBar>();
  private hitLine: PIXI.Graphics;
  private ghostBar: PIXI.Graphics;

  private whiteW = 0;
  private blackW = 0;

  // Gradient cache: base color to FillGradient (safe to share; textureSpace:"local" adapts per shape)
  private gradientCache = new Map<number, PIXI.FillGradient>();

  private flashes: ImpactFlash[] = [];
  private flashLayer!: PIXI.Container;
  private measureLayer!: PIXI.Container;
  private particleLayer!: PIXI.Container;
  private smokeLayer!: PIXI.Container;
  private noteDecorationLayer!: PIXI.Container;
  private glintMirrors: PIXI.Sprite[] = [];
  private noteFlashLayer!: PIXI.Container;
  private noteLabelLayer!: PIXI.Container;
  private particles: Particle[] = [];
  private spritePool: PIXI.Sprite[] = [];
  private glowTex: Record<ParticleKind, PIXI.Texture> | null = null;
  /** Strike-line blooms above keys being hit */
  private blooms: Array<{
    x: number;
    w: number;
    color: number;
    age: number;
    glow: PIXI.Sprite;
    core: PIXI.Sprite;
  }> = [];
  private bloomLayer!: PIXI.Container;
  private starLayer!: PIXI.Container;
  private reduceMotion =
    typeof window !== "undefined" &&
    !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  private gridLayer!: PIXI.Graphics;
  private skyLayer!: PIXI.Graphics;
  private beatLayer!: PIXI.Graphics;
  private sustainLineLayer!: PIXI.Graphics; // thin connecting line
  private sustainTextLayer!: PIXI.Container; // "Ped" / "✱" text pool
  /** Ghost indicators for notes that ended while sustain was held */
  private sustainedNoteLayer!: PIXI.Graphics;
  private sustainedNotes = new Map<
    string,
    { midi: number; baseColor: number; endSeconds: number }
  >();

  constructor(opts: FallingNotesOptions) {
    this.opts = opts;
    this.app = new PIXI.Application();
    this.hitLine = new PIXI.Graphics();
    this.ghostBar = new PIXI.Graphics();
    this.ghostBar.visible = false;
  }

  /** Keeps the canvas redrawing for a moment; it sleeps when nothing changes. */
  private wake: (forMs?: number) => void = () => {};

  async init(canvas: HTMLCanvasElement) {
    bus.on("input:note:on", this.onInputOn as never);
    bus.on("input:note:off", this.onInputOff as never);
    await this.app.init({
      canvas,
      width: this.opts.width,
      height: this.opts.height,
      // Fully transparent: the pane's CSS background shows through. The clear
      // colour must stay black. WebGL treats it as premultiplied, so any other
      // colour at alpha 0 gets ADDED to the page behind (a 0x050509 here made
      // the falling-notes area visibly lighter than the sheet, more so on iPad).
      backgroundColor: 0x000000,
      backgroundAlpha: 1,
      antialias: true,
      resolution: notesResolution(this.opts.width, this.opts.height, window.devicePixelRatio || 1),
      autoDensity: true,
      // Keep framebuffer alive for screenshot tools (Playwright) in dev mode
      ...(import.meta.env.DEV ? { preserveDrawingBuffer: true } : {}),
    });

    this.computeLayout();

    const noteLayer = new PIXI.Container();
    for (let i = 0; i < POOL_SIZE; i++) {
      const bar = new NoteBar();
      this.pool.push(bar);
      noteLayer.addChild(bar.container);
    }

    this.drawHitLine();
    this.gridLayer = this.buildGrid();
    this.gridLayer.visible = this.opts.showGrid ?? false;

    this.sustainLineLayer = new PIXI.Graphics();
    this.sustainTextLayer = new PIXI.Container();
    // Pool of 80 text objects (up to 40 Ped + 40 ✱ markers visible at once)
    for (let i = 0; i < 80; i++) {
      const t = new PIXI.Text({
        text: "",
        style: {
          fontSize: 11,
          fill: 0xa855f7,
          fontFamily: "Space Grotesk, system-ui, sans-serif",
          fontStyle: "italic",
          fontWeight: "700",
        },
      });
      t.x = 10;
      t.visible = false;
      this.sustainTextLayer.addChild(t);
    }

    this.beatLayer = new PIXI.Graphics();
    this.sustainedNoteLayer = new PIXI.Graphics();

    this.particleLayer = new PIXI.Container();
    this.particleLayer.blendMode = "add";
    this.smokeLayer = new PIXI.Container();
    this.smokeLayer.blendMode = "normal";
    this.bloomLayer = new PIXI.Container();
    this.bloomLayer.blendMode = "add";
    this.starLayer = new PIXI.Container();

    this.skyLayer = new PIXI.Graphics();
    if (CLAVIER_LOOK) {
      this.glowTex = {
        spark: makeGlowTexture("spark"),
        ember: makeGlowTexture("ember"),
        bokeh: makeGlowTexture("bokeh"),
        smoke: makeGlowTexture("smoke"),
        spore: makeGlowTexture("spark"),
      };
      this.drawSky();
    }

    this.flashLayer = new PIXI.Container();
    for (let i = 0; i < 30; i++) {
      const f = new ImpactFlash();
      this.flashes.push(f);
      this.flashLayer.addChild(f.container);
    }

    this.measureLayer = new PIXI.Container();
    for (let i = 0; i < 60; i++) {
      const t = new PIXI.Text({
        text: "",
        style: {
          fontSize: 11,
          fill: 0x8896b8,
          fontFamily: "Space Grotesk, system-ui, sans-serif",
          fontWeight: "600",
        },
      });
      t.x = 10; // the header's gutter
      t.visible = false;
      this.measureLayer.addChild(t);
    }

    this.app.stage.addChild(
      this.skyLayer,
      this.starLayer,
      this.gridLayer,
      this.sustainLineLayer,
      this.sustainTextLayer,
      this.beatLayer,
      // Smoke and spores rise behind the falling notes, above the background layers.
      this.smokeLayer,
      this.particleLayer,
      noteLayer,
      (this.noteFlashLayer = new PIXI.Container()),
      (this.noteDecorationLayer = new PIXI.Container()),
      (this.noteLabelLayer = new PIXI.Container()),
      this.sustainedNoteLayer,
      this.measureLayer,
      this.flashLayer,
      this.bloomLayer,
      this.hitLine,
      this.ghostBar
    );
    // Synchronize just before drawing, including still frames and texture extraction.
    this.app.renderer.runners.prerender.add({ prerender: () => this.syncNoteDecorations() });

    this._initialized = true;
    labelResolution = this.app.renderer.resolution;
    // Redraw only while something changes (see renderOnDemand)
    this.wake = renderOnDemand(this.app);
    this.app.ticker.add(() => this.adaptResolution());
    this.wake();
  }

  /**
   * Draw additive sparkles together after the notes. Interleaving them with each
   * note switches blend modes several times per note and breaks Pixi batching.
   * Notes clipped at the strike line keep their decorations inside their own mask.
   */
  private syncNoteDecorations() {
    let used = 0;
    for (const bar of this.active.values()) {
      bar.syncSeparateParts(this.noteFlashLayer, this.noteLabelLayer);
      const glint = bar.glint;
      const clipped = !!bar.container.mask;
      glint.renderable = clipped;
      if (clipped || !bar.active || !bar.container.visible || !glint.visible || glint.alpha <= 0)
        continue;
      let mirror = this.glintMirrors[used++];
      if (!mirror) {
        mirror = new PIXI.Sprite(glint.texture);
        mirror.anchor.set(0.5);
        mirror.blendMode = "add";
        this.noteDecorationLayer.addChild(mirror);
        this.glintMirrors.push(mirror);
      }
      if (mirror.texture !== glint.texture) mirror.texture = glint.texture;
      mirror.position.set(bar.container.x + glint.x, bar.container.y + glint.y);
      mirror.scale.copyFrom(glint.scale);
      mirror.alpha = glint.alpha * bar.container.alpha;
      mirror.visible = true;
    }
    for (let i = used; i < this.glintMirrors.length; i++) {
      this.glintMirrors[i].visible = false;
    }
  }

  private computeLayout() {
    this.whiteW = this.opts.width / TOTAL_WHITE_KEYS;
    this.blackW = this.whiteW * 0.6;
  }

  private activeBlackTheme(): BlackTheme {
    return blackThemeAt(this.opts.blackThemeIndex ?? 0);
  }

  private drawHitLine() {
    this.hitLine.clear();
    // Kassia luminous horizontal light rail just above the keys, tinted in the active theme.
    const y = this.opts.height - 3;
    const w = this.opts.width;
    const theme = this.activeBlackTheme();
    const cols = theme.railColors;
    const segs = cols.length;
    const segW = w / segs;
    const layers: Array<[number, number]> = [
      [42, 0.045],
      [28, 0.08],
      [16, 0.15],
      [9, 0.28],
      [4.5, 0.55],
      [2.2, 0.88],
    ];
    for (let s = 0; s < segs; s++) {
      const c = cols[s];
      const sx = s * segW;
      for (const [h, a] of layers) {
        const col = h <= 4.5 ? mixColor(c, 0xffffff, h <= 2.5 ? 0.72 : 0.4) : c;
        this.hitLine.rect(sx, y - h / 2, segW + 1, h);
        this.hitLine.fill({ color: col, alpha: a });
      }
    }
    this.hitLine.rect(0, y - 0.7, w, 1.4);
    this.hitLine.fill({ color: 0xffffff, alpha: 0.96 });
  }

  /** Black sky with faint stars and an atmospheric crescent moon in the upper right. */
  private drawSky() {
    const g = this.skyLayer;
    const { width, height } = this.opts;
    g.clear();
    g.rect(0, 0, width, height);
    g.fill({ color: 0x000000 });
    this.starLayer.removeChildren();
  }

  private buildGrid(): PIXI.Graphics {
    const g = new PIXI.Graphics();

    // Faint vertical separator at every C (octave markers)
    // Neutral gray at low opacity - visible on both dark and light backgrounds
    for (let midi = MIDI_MIN; midi <= MIDI_MAX; midi++) {
      if (midi % 12 === 0 && isWhite(midi)) {
        const x = whiteKeyIndex[midi] * this.whiteW;
        g.rect(x, 0, 1, this.opts.height);
        g.fill({ color: 0x808090, alpha: 0.2 });
      }
    }
    return g;
  }

  private noteX(midi: number): number {
    if (isWhite(midi)) return whiteKeyIndex[midi] * this.whiteW;
    return whiteKeyIndex[midi - 1] * this.whiteW + this.whiteW - this.blackW / 2;
  }

  private getGradient(base: number): PIXI.FillGradient {
    let g = this.gradientCache.get(base);
    if (!g) {
      g = makeGradient(base);
      this.gradientCache.set(base, g);
    }
    return g;
  }

  private noteLabel(note: NoteEvent): string {
    const parts: string[] = [];
    const labelText = this.pitchLabelFor(note.midi);
    if (labelText) parts.push(labelText);
    if (this.opts.showFingering && note.finger) parts.push(String(note.finger));
    return parts.join(" ");
  }

  private pitchLabelFor(midi: number): string {
    const mode = this.opts.fallingNotesLabelMode ?? "none";
    if (mode === "none") return "";
    const white = isWhite(midi);
    if (mode === "c_only") {
      return midi % 12 === 0 ? midiToPitch(midi, this.opts.useFlats) : "";
    }
    if (mode === "white" && !white) return "";
    if (mode === "black" && white) return "";
    // "white", "black", "all": note name class only (no octave)
    return midiToNoteName(midi, this.opts.useFlats);
  }

  // Returns false if the note should be hidden by the current filter
  private passesFilter(note: NoteEvent): boolean {
    switch (this.opts.noteFilter) {
      case "white":
        return isWhite(note.midi);
      case "black":
        return isBlackKey(note.midi);
      case "c_only":
        return note.midi % 12 === 0;
      default:
        return true;
    }
  }

  /** Crystal shatters into sparks and rising smoke when a played note reaches the keys. */
  private shatterCrystal(bar: NoteBar, cx: number, cy: number, noteW: number, color: number) {
    bar.shattered = true;
    this.shatterCount += 1;
    bar.crystal.visible = false;
    bar.glint.visible = false;
    bar.bg.visible = false;
    if (this.reduceMotion) {
      bar.container.alpha = 0;
      return;
    }
    this.spawnFragments(cx, cy, noteW, color);
    this.spawnSmoke(cx, cy, noteW, color);
    this.spawnSpores(cx, cy, noteW, color);
  }

  /** Short-lived gem fragments that fade as the stone turns into smoke. */
  private spawnFragments(cx: number, cy: number, noteW: number, color: number) {
    const n = this.qualityTier === "tablet" ? 3 : 7;
    for (let i = 0; i < n; i++) {
      const ang = -Math.PI * 0.15 - Math.random() * Math.PI * 0.7;
      const spd = 0.25 + Math.random() * 0.55;
      this.particles.push({
        x: cx + (Math.random() - 0.5) * noteW * 0.7,
        y: cy - 4 - Math.random() * 10,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        size: 5 + Math.random() * 7,
        life: 1,
        decay: 1 / ((0.45 + Math.random() * 0.35) * 60),
        gravity: 0.004,
        color: mixColor(color, 0xffffff, 0.35),
        kind: "ember",
        phase: Math.random() * 6.28,
        curl: 0.05,
      });
    }
  }

  /** Fine glowing spores that swirl and hang for about 5 seconds. */
  private spawnSpores(cx: number, cy: number, noteW: number, color: number) {
    if (this.reduceMotion) return;
    // 60-120 fine spores on high quality; fewer, equally long-lived spores on tablet.
    const tablet = this.qualityTier === "tablet";
    const wanted = tablet
      ? 18 + Math.floor(Math.random() * 5)
      : Math.max(42, Math.round((60 + Math.floor(Math.random() * 61)) * this.particleScale));
    // Share the budget between recent bursts instead of shortening particle life.
    const now = performance.now();
    this.particleBurstTimes = this.particleBurstTimes.filter((t) => now - t < 5500);
    this.particleBurstTimes.push(now);
    const count = this.particleBurstTimes.length;
    const span = now - this.particleBurstTimes[0];
    const recent = this.particleBurstTimes.filter((t) => now - t < 2750).length;
    const expected =
      span >= 2750
        ? Math.max(count, recent * 2)
        : span >= 1000
          ? Math.max(count, (count * 5500) / Math.max(span + 250, 1500))
          : count;
    const smokePerBurst = tablet ? 2.5 : 8;
    const budget = this.lingeringCap() * 0.88;
    let n = Math.min(wanted, Math.max(8, Math.floor(budget / expected - smokePerBurst)));
    const pressure = this.lingeringCount() / this.lingeringCap();
    if (pressure > 0.9) n = Math.min(n, Math.max(8, Math.floor(n / 2)));
    const adaptive = this.sporeDensity();
    if (adaptive.factor < 1) {
      const alive = this.sporeCount();
      n = Math.min(Math.max(1, Math.round(n * adaptive.factor)), Math.max(0, adaptive.cap - alive));
    }
    const lit = mixColor(color, 0xffffff, 0.4);
    for (let i = 0; i < n; i++) {
      const seconds = 4.9 + Math.random() * 0.6;
      const rise = (43 + Math.random() * 21) / 60; // half the previous upward speed
      const spread = Math.max(noteW, 18) * (1.1 + Math.random() * 2.4) * 1.5;
      const x = cx + (Math.random() - 0.5) * spread;
      const y = cy - 10 - Math.random() * 78;
      this.particles.push({
        x,
        y,
        ox: x,
        oy: y,
        vx: (Math.random() - 0.5) * 1.725,
        vy: -rise,
        size: 3.2 + Math.random() * 2.6,
        life: 1,
        decay: 1 / (seconds * 60),
        gravity: 0,
        color: Math.random() < 0.35 ? 0xffffff : lit,
        kind: "spore",
        born: performance.now(),
        phase: Math.random() * 6.28,
        curl: 1.1 + Math.random() * 1.1,
      });
    }
    this.sporeSpawned += n;
    this.trimParticles(this.lingeringCap());
  }

  /**
   * Dense passages emit fewer spores. Sparse songs remain exactly unchanged.
   * Smoke keeps its own settings and the original shared particle cap.
   */
  private sporeDensity() {
    let notes = 0;
    const height = this.opts.height;
    for (const bar of this.active.values()) {
      if (
        bar.note &&
        bar.container.visible &&
        bar.container.y + bar.visibleHeight() > 0 &&
        bar.container.y < height
      )
        notes++;
    }
    let hits = 0;
    for (let i = 0; i < this.sporeHitTimes.length; i++) {
      const age = this.clock - this.sporeHitTimes[i];
      if (age >= 0 && age < 2) hits++;
    }
    const hitsPerSecond = hits / 2;
    const ramp = (v: number, lo: number, hi: number) => {
      const x = Math.max(0, Math.min(1, (v - lo) / (hi - lo)));
      return x * x * (3 - 2 * x);
    };
    const density = Math.max(ramp(notes, 36, 60), ramp(hitsPerSecond, 10, 16));
    const factor = 1 - 0.5 * density;
    const cap = Math.round(this.lingeringCap() * factor);
    return { notes, hitsPerSecond, density, factor, cap };
  }

  private sporeCount() {
    let count = 0;
    for (const p of this.particles) if (p.kind === "spore") count++;
    return count;
  }

  private recordSporeHit() {
    this.sporeHitTimes = this.sporeHitTimes.filter((t) => this.clock >= t && this.clock - t < 2);
    this.sporeHitTimes.push(this.clock);
  }

  private lingeringCap() {
    // Keep each tier's budget stable for the full five seconds.
    return this.qualityTier === "tablet" ? 520 : 2000;
  }

  private lingeringCount() {
    let count = 0;
    for (const p of this.particles) if (p.kind === "spore" || p.kind === "smoke") count++;
    return count;
  }

  private smokeLane(cx: number) {
    return Math.round(cx);
  }

  /** Limit new smoke without removing existing puffs before their five-second life ends. */
  private smokeCapacity(cx: number, wanted: number, burst = false) {
    const tablet = this.qualityTier === "tablet";
    const globalCap = tablet ? 12 : 32;
    const laneCap = tablet ? 4 : 10;
    const lane = this.smokeLane(cx);
    let global = 0;
    let local = 0;
    for (const p of this.particles) {
      if (p.kind !== "smoke" || p.life <= 0) continue;
      global++;
      if (p.smokeLane === lane) local++;
    }
    // Repeated hits add fewer puffs so smoke remains available for later notes.
    const amount = burst && local > 0 ? Math.min(wanted, tablet ? 1 : 2) : wanted;
    return Math.max(0, Math.min(amount, globalCap - global, laneCap - local));
  }

  /** New puffs are fainter where neighbouring smoke already overlaps. */
  private smokeDensityFactor(x: number, y: number, size: number) {
    let density = 0;
    for (const p of this.particles) {
      if (p.kind !== "smoke" || p.life <= 0) continue;
      const radius = Math.max(1, (p.size + size) * 0.35);
      const dx = (p.x - x) / radius;
      const dy = (p.y - y) / radius;
      const q = dx * dx + dy * dy;
      if (q < 1) {
        const weight = 1 - q;
        const fade = Math.min(1, p.life / Math.max(p.decay * 60, 0.0001));
        density += weight * (p.smokeOpacity ?? 1) * fade;
      }
    }
    // Keep single bursts visible; only attenuate unusually dense overlaps.
    return density <= 4 ? 1 : 4 / density;
  }

  private spawnSmoke(cx: number, cy: number, noteW: number, color: number) {
    if (this.reduceMotion) return;
    const wanted = this.qualityTier === "tablet" ? 2 : 6 + Math.floor(Math.random() * 3);
    const n = this.smokeCapacity(cx, wanted, true);
    for (let i = 0; i < n; i++) {
      const x = cx + (Math.random() - 0.5) * noteW * 4.8;
      const y = cy - 28 - Math.random() * 104;
      const size = 108 + Math.random() * 116;
      this.particles.push({
        x,
        y,
        size,
        smokeLane: this.smokeLane(cx),
        smokeOpacity: this.smokeDensityFactor(x, y, size),
        vx: (Math.random() - 0.5) * 0.24,
        vy: -(0.08 + Math.random() * 0.16),
        life: 1,
        decay: 1 / ((4.8 + Math.random() * 0.7) * 60),
        gravity: 0,
        color: mixColor(color, 0xffffff, 0.35),
        kind: "smoke",
        born: performance.now(),
        phase: Math.random() * 6.28,
        curl: 0.36 + Math.random() * 0.32,
      });
    }
    this.smokeSpawned += n;
    this.trimParticles(this.lingeringCap());
  }

  /** Burst of dots shooting sideways from the note's left & right edges at impact. */
  private spawnBurst(cx: number, cy: number, noteW: number, color: number) {
    if (this.reduceMotion) return;
    const count = Math.max(2, Math.round((8 + Math.floor(Math.random() * 5)) * this.particleScale));
    this.totalParticlesSpawned += count;
    for (let i = 0; i < count; i++) {
      const side = Math.random() < 0.5 ? -1 : 1;
      this.particles.push({
        x: cx + side * (noteW * 0.5 + 1 + Math.random() * 3),
        y: cy,
        vx: side * (1.8 + Math.random() * 3.8),
        vy: -(0.5 + Math.random() * 2.8),
        size: 1.4 + Math.random() * 2.4,
        life: 1.0,
        decay: 0.024 + Math.random() * 0.018,
        gravity: 0.07,
        color,
        kind: "spark",
        phase: Math.random() * 6.28,
        curl: 0.05,
      });
    }
  }

  /**
   * Clavier look: layered burst when a note lands - tiny bright hot sparks,
   * medium drifting embers and a few soft bokeh specks, all rising.
   */
  private trimParticles(maxCount: number) {
    if (this.particles.length <= maxCount) return;
    const drop = this.particles.length - maxCount;
    const keep: Particle[] = [];
    const removed: Particle[] = [];
    for (const p of this.particles) {
      if (removed.length < drop && (p.kind === "spark" || p.kind === "ember")) removed.push(p);
      else keep.push(p);
    }
    // Thin evenly across old and new clouds so later hits still show an effect.
    const need = Math.min(drop - removed.length, keep.length);
    if (need > 0) {
      const survivors: Particle[] = [];
      let taken = 0;
      for (let i = 0; i < keep.length; i++) {
        const target = Math.floor(((i + 1) * need) / keep.length);
        if (target > taken) {
          removed.push(keep[i]);
          taken++;
        } else {
          survivors.push(keep[i]);
        }
      }
      this.particles = survivors;
    } else {
      this.particles = keep;
    }
    const excess = removed;
    for (const p of excess) {
      if (p.sprite) {
        p.sprite.visible = false;
        this.spritePool.push(p.sprite);
        p.sprite = undefined;
      }
    }
  }

  /** Small continuous spore/smoke trickle while a hit gem is held at the keys. */
  private trickleHold(cx: number, cy: number, noteW: number, color: number) {
    if (this.reduceMotion) return;
    const rate = this.qualityTier === "tablet" ? 0.04 : 0.16;
    if (Math.random() > rate) return;
    if (this.lingeringCount() >= this.lingeringCap() * 0.85) return;
    const smoke = Math.random() < 0.22;
    const extra = smoke || this.qualityTier === "tablet" ? 0 : 1 + Math.floor(Math.random() * 3);
    let count = smoke ? (this.qualityTier === "tablet" ? 0 : this.smokeCapacity(cx, 1)) : 1 + extra;
    if (!smoke) {
      const adaptive = this.sporeDensity();
      if (adaptive.factor < 1) {
        const scaled = count * adaptive.factor;
        count = Math.floor(scaled) + (Math.random() < scaled - Math.floor(scaled) ? 1 : 0);
        count = Math.min(count, Math.max(0, adaptive.cap - this.sporeCount()));
      }
    }
    for (let i = 0; i < count; i++) {
      const x = cx + (Math.random() - 0.5) * noteW * (smoke ? 2.8 : 1.4);
      const y = cy - Math.random() * (smoke ? 20 : 10);
      const size = smoke ? 72 + Math.random() * 56 : 3.2 + Math.random() * 2.8;
      this.particles.push({
        x,
        y,
        size,
        ...(smoke
          ? { smokeLane: this.smokeLane(cx), smokeOpacity: this.smokeDensityFactor(x, y, size) }
          : {}),
        vx: (Math.random() - 0.5) * (smoke ? 0.2 : 0.15),
        vy: -((smoke ? 6 : 2.5) + Math.random() * (smoke ? 12 : 3)) / 60,
        life: 1,
        decay: 1 / ((4.8 + Math.random() * 0.7) * 60),
        gravity: 0,
        color: smoke ? mixColor(color, 0xffffff, 0.3) : mixColor(color, 0xffffff, 0.55),
        kind: smoke ? "smoke" : "spore",
        born: performance.now(),
        phase: Math.random() * 6.28,
        curl: smoke ? 0.4 : 0.2,
      });
      if (!smoke) this.sporeSpawned += 1;
      else this.smokeSpawned += 1;
    }
    this.trimParticles(this.lingeringCap());
  }

  /** Kassia smoky shimmer trail drifting off a falling crystal bar. */
  private spawnTrail(cx: number, cy: number, noteW: number, color: number) {
    if (this.reduceMotion) return;
    // A few faint dust specks per gem, not a stream every frame.
    if (Math.random() > 0.08 * this.particleScale) return;
    if (this.particles.length >= this.lingeringCap() * 0.9) return;
    const count = Math.random() < 0.35 ? 2 : 1;
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x: cx + (Math.random() - 0.5) * noteW * 1.3,
        y: cy + (Math.random() - 0.3) * 10,
        vx: (Math.random() - 0.5) * 0.25,
        vy: -(0.05 + Math.random() * 0.12),
        size: 2.2 + Math.random() * 2.4,
        life: 1.0,
        decay: 1 / ((1.1 + Math.random() * 0.8) * 60),
        gravity: 0,
        color: Math.random() < 0.5 ? 0xffffff : mixColor(color, 0xffffff, 0.5),
        kind: "spark",
        phase: Math.random() * 6.28,
        curl: 0.2,
      });
      this.totalParticlesSpawned += 1;
    }
    this.trimParticles(this.lingeringCap());
  }

  private triggerFlash(cx: number, cy: number, w: number, color: number) {
    const f = this.flashes.find((f) => !f.active);
    if (f) f.trigger(cx, cy, w, color);
  }

  /** Returns true if the sustain pedal is active at `currentSeconds`. */
  private isSustainActive(currentSeconds: number): boolean {
    const ranges = this.opts.sustainRanges;
    if (!ranges) return false;
    for (const r of ranges) {
      if (r.startSeconds > currentSeconds) break; // ranges are sorted
      if (currentSeconds <= r.endSeconds) return true;
    }
    return false;
  }

  // ── Public API ────────────────────────────────────────────────────────────

  addNote(note: NoteEvent, currentSeconds: number) {
    this.wake();
    if (!this._initialized) return;
    if (this.active.has(note.id)) return;
    if (!this.passesFilter(note)) return;

    // Skip notes whose bottom edge has already scrolled 60 px below the hit line -
    // they would be recycled on the very next tick anyway, so don't waste a pool slot.
    // Threshold mirrors the recycle condition in tick(): bar.container.y > hitY + 60.
    //   barBottomPastHit = (currentSeconds - note.startSeconds) * pxPerSec - barHeight
    //   recycle if barBottomPastHit > 60
    {
      const pxPerSec = this.opts.height / this.opts.viewportSeconds;
      const minH = this.opts.minNoteHeight ?? 8;
      const barHeight = Math.max(minH, (note.endSeconds - note.startSeconds) * pxPerSec);
      const timePastHit = currentSeconds - note.startSeconds; // positive = note already started
      if (timePastHit * pxPerSec - barHeight > 60) return;
    }

    const bar = this.pool.pop();
    if (!bar) return; // pool exhausted (> POOL_SIZE notes visible at once)

    const { viewportSeconds, height } = this.opts;
    const white = isWhite(note.midi);
    const barWidth = Math.max(5, (white ? this.whiteW : this.blackW) - 2);
    const x = this.noteX(note.midi) + 1;

    const pxPerSec = height / viewportSeconds;
    const minH = this.opts.minNoteHeight ?? 8;
    const barHeight = Math.max(minH, (note.endSeconds - note.startSeconds) * pxPerSec);
    const timeUntilHit = note.startSeconds - currentSeconds;
    const startY = height - 4 - barHeight - timeUntilHit * pxPerSec;

    const base = this.opts.pitchPalette
      ? pitchColorNum(note.midi, this.opts.pitchPalette === "dark")
      : blackNoteColor(
          this.activeBlackTheme(),
          note.hand,
          note.midi,
          isBlackKey(note.midi),
          this.opts.showHandColors
        );
    bar.configure(
      note,
      x,
      barWidth,
      startY,
      barHeight,
      this.getGradient(base),
      base,
      this.noteLabel(note),
      this.opts.noteCornerRadius ?? 4,
      this.opts.showNoteOutline ?? false
    );
    this.active.set(note.id, bar);
  }

  /**
   * Draw a still frame at `currentSeconds` (stopped, paused, after a seek):
   * the notes in view, as they'll be when playback starts there. The notes
   * already at the keys don't flash; rearmImpacts() lets them flash on play.
   */
  showStill(notes: NoteEvent[], currentSeconds: number) {
    for (const note of notes) this.addNote(note, currentSeconds);
    for (const bar of this.active.values()) {
      if (bar.note && bar.note.startSeconds <= currentSeconds + 0.02) bar.impactFired = true;
    }
    this.tick(currentSeconds);
  }

  /** Playback starts at `currentSeconds`: the notes starting there flash again. */
  rearmImpacts(currentSeconds: number) {
    for (const bar of this.active.values()) {
      if (bar.note && bar.note.startSeconds >= currentSeconds - 0.02) bar.impactFired = false;
    }
  }

  crystalDebug() {
    void this.addBloom;
    void this.triggerFlash;
    const bars = [...this.active.values()];
    return {
      clock: this.clock,
      crystalNotes: bars.filter((b) => b.crystalUsed && b.crystal.visible).length,
      longNotes: bars
        .filter((b) => b.note && b.note.endSeconds - b.note.startSeconds >= 1)
        .map((b) => ({
          start: b.note!.startSeconds,
          end: b.note!.endSeconds,
          visible: b.container.visible && !b.shattered,
          consuming: b.consuming,
          releasedEarly: b.releasedEarly,
          y: b.container.y,
          h: b.crystal.height,
          alpha: b.container.alpha,
        })),
      shattered: this.shatterCount,
      smokeSpawned: this.smokeSpawned,
      particles: this.particles.length,
      particleCap: this.lingeringCap(),
      sporeDensity: this.sporeDensity(),
      qualityTier: this.qualityTier,
      sporeSpawned: this.sporeSpawned,
      sporeAlive: this.particles.filter((p) => p.kind === "spore").length,
      bloomVisible:
        this.blooms.filter((b) => b.glow.visible).length +
        this.flashes.filter((f) => f.active).length,
      sporeDisplacement: (() => {
        const spores = this.particles.filter(
          (p) => p.kind === "spore" && p.ox !== undefined && p.oy !== undefined
        );
        if (!spores.length) return 0;
        return (
          spores.reduce((sum, p) => sum + Math.hypot(p.x - (p.ox ?? p.x), p.y - (p.oy ?? p.y)), 0) /
          spores.length
        );
      })(),
      dustAlive: this.particles.filter((p) => p.kind === "spark").length,
      smokeAlive: this.particles.filter((p) => p.kind === "smoke").length,
      sparkAlive: this.particles.filter((p) => p.kind === "spark").length,
      missedDim: bars.filter((b) => b.missedDim).length,
      minMissAlpha: bars
        .filter((b) => b.missedDim)
        .reduce((m, b) => Math.min(m, b.container.alpha), 1),
      pooledSprites: this.spritePool.length,
    };
  }

  get highwayHeight(): number {
    return this.opts.height;
  }

  hasNote(id: string): boolean {
    return this.active.has(id);
  }

  /** How many notes are on the stage. */
  get noteCount() {
    return this.active.size;
  }

  tick(currentSeconds: number) {
    this.wake();
    if (!this._initialized) return;
    this.clock = currentSeconds;
    const { height, viewportSeconds } = this.opts;
    const pxPerSec = height / viewportSeconds;
    const hitY = height - 4;

    const minH = this.opts.minNoteHeight ?? 8;
    const cornerRadius = this.opts.noteCornerRadius ?? 4;
    const impactStyle = this.opts.impactStyle ?? "bloom";
    const doSustained = this.opts.showSustainedNotes ?? false;
    const sustainActive = doSustained && this.isSustainActive(currentSeconds);

    for (const [id, bar] of this.active) {
      if (!bar.note) continue;
      const barHeight = Math.max(minH, (bar.note.endSeconds - bar.note.startSeconds) * pxPerSec);
      const timeUntilHit = bar.note.startSeconds - currentSeconds;
      bar.container.y = hitY - barHeight - timeUntilHit * pxPerSec;
      bar.updateLabelY(bar.container.y, barHeight, height);
      // Hands practice (Both / Right / Left): the hand that is not practised is dimmed
      {
        const hands = useAppStore.getState().settings.activeHands;
        const h = bar.note.hand;
        const dim = !!hands && hands.size < 2 && (h === "left" || h === "right") && !hands.has(h);
        bar.container.alpha = dim ? 0.28 : 1;
      }

      // ── Crystal hit / miss at the keyboard line ─────────────────────────────
      const reached = bar.container.y + barHeight >= hitY - 2;
      const outcome = bar.note ? heroScore.noteOutcome(bar.note.id) : "pending";
      if (reached && outcome === "miss" && !bar.shattered) {
        bar.missedDim = true;
      }
      if (!bar.impactFired && impactStyle !== "off" && reached && outcome !== "miss") {
        if (outcome === "hit" || !bar.missedDim) {
          // Wait for a late hit until the miss window closes; pending notes stay whole.
          if (outcome === "hit") {
            bar.impactFired = true;
            const bw = isWhite(bar.note.midi) ? this.whiteW : this.blackW;
            const cx = bar.container.x + bw * 0.5;
            if (CLAVIER_LOOK) {
              // Keep the gem while it sounds. It is eaten by the keyboard line
              // until the note ends, then it bursts.
              bar.consuming = true;
              const listen = heroScore.state.listen;
              if (
                !listen &&
                !this.heldInput.has(bar.note.midi) &&
                currentSeconds < bar.note.endSeconds - 0.08
              ) {
                bar.releasedEarly = true;
              }
              // No circular bloom: the hit becomes a smoke puff.
              this.recordSporeHit();
              this.spawnSmoke(cx, hitY - 2, bw, bar.baseColor);
              this.spawnSpores(cx, hitY - 2, bw, bar.baseColor);
            } else if (impactStyle === "side") this.spawnBurst(cx, hitY - 3, bw, bar.baseColor);
          }
        }
      }
      if (bar.consuming && !bar.shattered && bar.note) {
        const bw = isWhite(bar.note.midi) ? this.whiteW : this.blackW;
        const cx = bar.container.x + bw * 0.5;
        const ended = currentSeconds >= bar.note.endSeconds - 0.02;
        if (bar.releasedEarly) {
          bar.container.alpha = Math.min(bar.container.alpha, 0.28);
        }
        if (ended && !bar.releasedEarly && !bar.endBurst) {
          bar.endBurst = true;
          this.shatterCrystal(bar, cx, hitY - 2, bw, bar.baseColor);
        } else if (ended && bar.releasedEarly) {
          bar.crystal.visible = false;
          bar.glint.visible = false;
          bar.container.visible = false;
          bar.shattered = true;
        } else {
          const localHit = hitY - bar.container.y;
          if (localHit < barHeight) bar.clipBelow(localHit);
          if (!bar.releasedEarly && !this.reduceMotion) {
            this.trickleHold(cx, hitY - 2, bw, bar.baseColor);
          }
        }
      }
      if (bar.missedDim && !bar.shattered) {
        bar.container.alpha = Math.min(bar.container.alpha, 0.28);
      }
      if (bar.shattered) {
        bar.crystal.visible = false;
        bar.glint.visible = false;
        bar.container.visible = false;
      } else if (bar.crystalUsed && !this.reduceMotion) {
        const t = (currentSeconds * 0.22 + bar.note.midi * 0.07) % 1;
        const pt = rimPoint(bar.crystalVariant, t, bar.crystal.width, bar.crystal.height);
        bar.glint.visible = true;
        bar.glint.x = pt[0];
        bar.glint.y = pt[1];
        const tw = 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(currentSeconds * 7 + bar.note.midi));
        bar.glint.alpha = tw;
      } else if (bar.crystalUsed) {
        bar.glint.visible = true;
        const pt = rimPoint(bar.crystalVariant, 0.12, bar.crystal.width, bar.crystal.height);
        bar.glint.x = pt[0];
        bar.glint.y = pt[1];
        bar.glint.alpha = 0.7;
      }

      // ── Kassia smoky shimmer trails on falling crystal bars ──────────────────
      if (!this.reduceMotion && impactStyle !== "off") {
        const barTopY = bar.container.y;
        if (barTopY + barHeight < hitY && barTopY < hitY) {
          const bw = isWhite(bar.note.midi) ? this.whiteW : this.blackW;
          this.spawnTrail(
            bar.container.x + bw * 0.5,
            barTopY + barHeight * 0.35,
            bw,
            bar.baseColor
          );
        }
      }

      // ── Recycle ─────────────────────────────────────────────────────────────
      if (bar.container.y > hitY + 60) {
        // Transition into sustained-ghost tracking before recycling bar
        if (doSustained && sustainActive) {
          const timeAfterEnd = currentSeconds - bar.note.endSeconds;
          if (timeAfterEnd < 3.0) {
            this.sustainedNotes.set(id, {
              midi: bar.note.midi,
              baseColor: bar.baseColor,
              endSeconds: bar.note.endSeconds,
            });
          }
        }
        bar.reset();
        this.pool.push(bar);
        this.active.delete(id);
      }
    }

    // ── Sustained-note ghost indicators ──────────────────────────────────────
    this.sustainedNoteLayer.clear();
    if (doSustained && this.sustainedNotes.size > 0) {
      const sustainStillActive = this.isSustainActive(currentSeconds);
      const ghostH = 12;
      for (const [sid, sn] of this.sustainedNotes) {
        const timeAfterEnd = currentSeconds - sn.endSeconds;
        if (!sustainStillActive || timeAfterEnd >= 3.0) {
          this.sustainedNotes.delete(sid);
          continue;
        }
        const bw = Math.max(5, (isWhite(sn.midi) ? this.whiteW : this.blackW) - 2);
        const x = this.noteX(sn.midi) + 1;
        const r = Math.min(cornerRadius, bw * 0.25);
        // Fade out over the last second of the 3s window
        const alpha = Math.min(0.32, 0.32 * (1 - Math.max(0, timeAfterEnd - 2.0)));
        this.sustainedNoteLayer.roundRect(x, hitY - ghostH, bw, ghostH, r);
        this.sustainedNoteLayer.fill({ color: sn.baseColor, alpha });
      }
    }

    // Advance all active flashes - pass PIXI's normalized delta so animation
    // duration is frame-rate independent (1.0 = one 60fps frame).
    const dt = this.app.ticker.deltaTime;
    for (const f of this.flashes) {
      if (f.active) f.advance(dt);
    }

    // ── Leading-edge flash on bars crossing the strike line ────────────────
    if (CLAVIER_LOOK) {
      const dts = dt / 60;
      for (const bar of this.active.values()) {
        if (bar.impactFired) {
          bar.hitAge = bar.hitAge < 0 ? 0 : bar.hitAge + dts;
          bar.setHitFlash(bar.hitAge);
        }
      }
      this.updateBlooms(dts);
    }

    // ── Particles (additive glow sprites) ──────────────────────────────────
    // Pixi caps its delta at 100 ms, and playback ticks can differ from Pixi frames.
    // Lingering effects use real elapsed time so they still last about 5 s.
    const particleNow = performance.now();
    const elapsedFrames =
      this.particleLastTime > 0 ? Math.max(0, (particleNow - this.particleLastTime) * 0.06) : dt;
    this.particleLastTime = particleNow;
    if (this.particles.length > 0 || this.particleLayer.children.length > 0) {
      this.particles = this.particles.filter((p) => {
        const lingering = p.kind === "spore" || p.kind === "smoke";
        if (lingering && p.born === undefined) p.born = particleNow;
        const pdt = lingering
          ? Math.min(elapsedFrames, Math.max(0, (particleNow - (p.born ?? particleNow)) * 0.06))
          : dt;
        p.phase += 0.08 * pdt;
        if (p.kind === "spore") {
          // Wider sideways swirl and slower upward drift.
          p.x +=
            (p.vx + (Math.sin(p.phase) + Math.sin(p.phase * 0.37) * 0.45) * p.curl * 1.5) * pdt;
          p.y += (p.vy + Math.cos(p.phase * 0.73) * p.curl * 0.275) * pdt;
        } else {
          p.x += (p.vx + Math.sin(p.phase) * p.curl) * pdt;
          p.y += p.vy * pdt;
        }
        p.vy += p.gravity * pdt;
        p.vx *= Math.max(0, 1 - 0.01 * pdt);
        if (lingering) p.life = 1 - (particleNow - (p.born ?? particleNow)) * 0.06 * p.decay;
        else p.life -= p.decay * dt;
        if (p.life <= 0) {
          if (p.sprite) {
            p.sprite.visible = false;
            this.spritePool.push(p.sprite);
            p.sprite = undefined;
          }
          return false;
        }
        return true;
      });
      const tex = this.glowTex;
      for (const p of this.particles) {
        if (!tex) break;
        if (!p.sprite) {
          const sp = this.spritePool.pop() ?? new PIXI.Sprite();
          if (!sp.parent) this.particleLayer.addChild(sp);
          sp.anchor.set(0.5);
          p.sprite = sp;
        }
        const sp = p.sprite;
        sp.visible = true;
        sp.texture = tex[p.kind];
        const layer = p.kind === "smoke" ? this.smokeLayer : this.particleLayer;
        if (sp.parent !== layer) layer.addChild(sp);
        sp.tint = p.color;
        sp.x = p.x;
        sp.y = p.y;
        // smooth alpha decay (ease-out), sparks flicker a little
        const l = p.life;
        const flick =
          p.kind === "spark" || p.kind === "spore"
            ? 0.72 + 0.28 * Math.sin(p.phase * (p.kind === "spore" ? 2.4 : 3.1))
            : 1;
        // Spores and smoke stay fully visible, then fade during their last second.
        const fade =
          p.kind === "spore" || p.kind === "smoke"
            ? Math.min(1, Math.max(0, l / (p.decay * 60)))
            : l * l * (3 - 2 * l);
        sp.alpha =
          Math.min(
            1,
            fade *
              (p.kind === "bokeh" ? 0.9 : p.kind === "smoke" ? 0.161 * (p.smokeOpacity ?? 1) : 1.35)
          ) * flick;
        if (p.kind === "smoke") sp.visible = sp.alpha >= 0.01;
        const d =
          p.kind === "smoke"
            ? p.size * (0.75 + (1 - l) * 0.9)
            : p.size * (p.kind === "spark" ? 0.6 + 0.4 * l : 1.05);
        sp.width = d;
        sp.height = d;
      }
    }

    // Update measure number labels
    if (this.opts.showMeasureNums && this.opts.measureStarts?.length) {
      let li = 0;
      const labels = this.measureLayer.children as PIXI.Text[];
      const viewportSeconds = this.opts.viewportSeconds;
      for (let i = 0; i < this.opts.measureStarts.length && li < labels.length; i++) {
        const sec = this.opts.measureStarts[i];
        const timeUntil = sec - currentSeconds;
        if (timeUntil < -0.5 || timeUntil > viewportSeconds + 0.5) continue;
        const y = hitY - timeUntil * pxPerSec;
        if (y < -15 || y > height + 15) continue;
        const lbl = labels[li++];
        lbl.visible = true;
        lbl.text = String(i + 1);
        lbl.y = y - 10;
      }
      for (let i = li; i < labels.length; i++) (labels[i] as PIXI.Text).visible = false;
    } else {
      for (const c of this.measureLayer.children) (c as PIXI.Text).visible = false;
    }

    // ── Beat lines ──────────────────────────────────────────────────────────
    if ((this.opts.showBeatLines ?? false) && this.opts.beatStarts?.length) {
      this.beatLayer.clear();
      // Build a Set of measure-start times (×100 for int comparison) for styling
      const mSet = new Set((this.opts.measureStarts ?? []).map((s) => Math.round(s * 100)));
      for (const sec of this.opts.beatStarts) {
        const timeUntil = sec - currentSeconds;
        if (timeUntil < -0.3 || timeUntil > viewportSeconds + 0.3) continue;
        const y = Math.round(hitY - timeUntil * pxPerSec);
        if (y < 0 || y > height + 1) continue;
        const isMeasure = mSet.has(Math.round(sec * 100));
        const dark = this.opts.darkMode !== false;
        this.beatLayer.rect(0, y, this.opts.width, isMeasure ? 1.5 : 1);
        // Dark mode: light blue-gray at low opacity. Light mode: darker blue-gray at higher opacity.
        this.beatLayer.fill({
          color: dark ? 0x8896b8 : 0x4a5568,
          alpha: isMeasure ? (dark ? 0.2 : 0.35) : dark ? 0.08 : 0.15,
        });
      }
    } else if (!(this.opts.showBeatLines ?? false)) {
      this.beatLayer.clear();
    }

    // ── Sustain pedal - "Ped" / "✱" markers + left-edge connector line ────────
    // "Ped" appears at the press position (bottom of each range, reaches the hit
    // line first).  "✱" appears at the release position (top of range, arrives
    // later).  A 1px line connects them on the left edge - same layout as printed
    // sheet music pedal notation, without any full-width bands obscuring notes.
    if ((this.opts.showSustainPedal ?? false) && this.opts.sustainRanges?.length) {
      this.sustainLineLayer.clear();
      const pool = this.sustainTextLayer.children as PIXI.Text[];
      for (const t of pool) t.visible = false;
      let ti = 0;

      const LABEL_H = 16; // approximate text height + gap
      let prevRelY = -999; // Y of the last "✱" placed - guards Ped overlap from above

      for (const range of this.opts.sustainRanges) {
        const startTimeUntil = range.startSeconds - currentSeconds;
        const endTimeUntil = range.endSeconds - currentSeconds;
        if (endTimeUntil < -0.5 || startTimeUntil > viewportSeconds + 0.5) continue;

        // topY = release (end) - higher on canvas (later in time)
        // botY = press  (start) - lower on canvas (sooner, approaches hit line first)
        const topY = Math.max(0, hitY - endTimeUntil * pxPerSec);
        const botY = Math.min(height + 14, hitY - startTimeUntil * pxPerSec);
        if (botY <= topY) continue;

        // 1 px connecting line on the left edge
        this.sustainLineLayer.rect(9, topY, 1, botY - topY);
        this.sustainLineLayer.fill({ color: 0xa855f7, alpha: 0.55 });

        const pedY = Math.min(botY - 14, height - 14);
        const relY = Math.max(2, topY - 13);

        // "Ped" - skip if it would sit on top of the previous "✱"
        const pedClear = pedY - prevRelY > LABEL_H;
        if (pedClear && ti < pool.length && botY >= -4 && botY <= height + 14) {
          const t = pool[ti++];
          t.text = "Ped";
          t.y = pedY;
          t.visible = true;
        }

        // "✱" - only if the band is tall enough to show both labels without crowding
        const bandPx = botY - topY;
        if (bandPx >= LABEL_H * 2 && ti < pool.length && topY >= -4 && topY <= height) {
          const t = pool[ti++];
          t.text = "✱";
          t.y = relY;
          t.visible = true;
          prevRelY = relY;
        }
      }
    } else if (!(this.opts.showSustainPedal ?? false)) {
      this.sustainLineLayer.clear();
      for (const t of this.sustainTextLayer.children as PIXI.Text[]) t.visible = false;
    }
  }

  showGhost(note: NoteEvent | null) {
    this.wake();
    if (!note) {
      this.ghostBar.visible = false;
      return;
    }
    const white = isWhite(note.midi);
    const w = (white ? this.whiteW : this.blackW) - 2;
    const x = this.noteX(note.midi) + 1;
    this.ghostBar.clear();
    this.ghostBar.roundRect(x, this.opts.height - 22, w, 16, 3);
    this.ghostBar.fill({ color: 0x6366f1, alpha: 0.5 });
    this.ghostBar.visible = true;
  }

  reset() {
    this.wake();
    for (const [, bar] of this.active) {
      bar.reset();
      this.pool.push(bar);
    }
    this.active.clear();
    this.sporeHitTimes = [];
    // Impact flashes only advance while ticking: one left over would hang there
    for (const f of this.flashes) if (f.active) f.reset();
    this.particles = [];
    this.totalParticlesSpawned = 0;
    this.clearParticles();
    this.sustainedNotes.clear();
    this.sustainedNoteLayer?.clear();
    this.ghostBar.visible = false;
  }

  /**
   * Fade the stage from transparent to fully opaque over `durationMs`.
   * Call this when playback starts from a stopped state so the first notes
   * materialize gently rather than snapping into view.
   */
  fadeIn(durationMs = 420) {
    this.wake(durationMs + 200);
    if (!this._initialized) return;
    this.app.stage.alpha = 0;
    // Frames at 60 fps; clamp to at least 1 to avoid division by zero.
    const frames = Math.max(1, Math.round((durationMs / 1000) * 60));
    const step = 1 / frames;
    const onTick = () => {
      const next = Math.min(1, this.app.stage.alpha + step);
      this.app.stage.alpha = next;
      if (next >= 1) this.app.ticker.remove(onTick);
    };
    this.app.ticker.remove(onTick); // guard against double-call
    this.app.ticker.add(onTick);
  }

  setOptions(opts: Partial<FallingNotesOptions>) {
    this.wake();
    // Check whether any colour-affecting option actually CHANGED before merging,
    // because "x in opts" is always true when callers always pass the full options
    // object - triggering spurious resets that wipe all visible note bars.
    const needsReset =
      ("blackThemeIndex" in opts && opts.blackThemeIndex !== this.opts.blackThemeIndex) ||
      ("colorTheme" in opts && opts.colorTheme !== this.opts.colorTheme) ||
      ("customColors" in opts && opts.customColors !== this.opts.customColors) ||
      ("pitchPalette" in opts && opts.pitchPalette !== this.opts.pitchPalette) ||
      ("noteFilter" in opts && opts.noteFilter !== this.opts.noteFilter) ||
      ("showHandColors" in opts && opts.showHandColors !== this.opts.showHandColors) ||
      ("useFlats" in opts && opts.useFlats !== this.opts.useFlats) ||
      ("fallingNotesLabelMode" in opts &&
        opts.fallingNotesLabelMode !== this.opts.fallingNotesLabelMode) ||
      ("showNoteOutline" in opts && opts.showNoteOutline !== this.opts.showNoteOutline);

    // Fingering toggle is cheaper - re-label active bars in place rather than
    // resetting (which would briefly clear all bars from the screen).
    const fingeringChanged =
      "showFingering" in opts && opts.showFingering !== this.opts.showFingering;

    Object.assign(this.opts, opts);
    if (!this._initialized) return;

    if (needsReset) {
      for (const g of this.gradientCache.values()) g.destroy();
      this.gradientCache.clear();
      this.reset();
    } else if (fingeringChanged) {
      for (const [, bar] of this.active) {
        if (bar.note) bar.relabel(this.noteLabel(bar.note));
      }
    }
    if ("showGrid" in opts) this.gridLayer.visible = !!opts.showGrid;
    if ("impactStyle" in opts) {
      this.particles = [];
      this.clearParticles();
    }
    if ("darkMode" in opts || "blackThemeIndex" in opts) this.drawHitLine();
    if ("showBeatLines" in opts && !opts.showBeatLines) this.beatLayer.clear();
    if ("showSustainPedal" in opts && !opts.showSustainPedal) {
      this.sustainLineLayer.clear();
      for (const t of this.sustainTextLayer.children as PIXI.Text[]) t.visible = false;
    }
    // Turning off sustained notes: discard ghost state and clear the layer
    if ("showSustainedNotes" in opts && !opts.showSustainedNotes) {
      this.sustainedNotes.clear();
      this.sustainedNoteLayer?.clear();
    }
  }

  resize(width: number, height: number) {
    this.wake();
    if (!this._initialized) return;
    this.opts.width = width;
    this.opts.height = height;
    labelResolution = notesResolution(
      width,
      height,
      window.devicePixelRatio || 1,
      this.noteQuality
    );
    this.app.renderer.resize(width, height, labelResolution);
    this.computeLayout();
    this.reset();
    this.drawHitLine();
    if (CLAVIER_LOOK) this.drawSky();
  }

  private clearParticles() {
    this.particleLastTime = 0;
    this.particleBurstTimes = [];
    for (const p of this.particles) {
      if (p.sprite) {
        p.sprite.visible = false;
        p.sprite = undefined;
      }
    }
    this.particles = [];
    if (this.particleLayer) {
      this.spritePool.length = 0;
      for (const layer of [this.particleLayer, this.smokeLayer]) {
        if (!layer) continue;
        for (const child of layer.children) {
          child.visible = false;
          if (child instanceof PIXI.Sprite) this.spritePool.push(child);
        }
      }
    }
    for (const b of this.blooms) {
      b.glow.visible = false;
      b.core.visible = false;
    }
    this.blooms = [];
  }

  /** Strike line bloom above a key that was just hit. */
  private addBloom(cx: number, w: number, color: number) {
    if (!this.glowTex) return;
    let b = this.blooms.find((x) => !x.glow.visible);
    if (!b) {
      const glow = new PIXI.Sprite(this.glowTex.bokeh);
      const core = new PIXI.Sprite(this.glowTex.ember);
      glow.anchor.set(0.5);
      core.anchor.set(0.5);
      this.bloomLayer.addChild(glow, core);
      b = { x: cx, w, color, age: 0, glow, core };
      this.blooms.push(b);
    }
    Object.assign(b, { x: cx, w, color, age: 0 });
    b.glow.visible = true;
    b.core.visible = true;
  }

  private updateBlooms(dts: number) {
    const y = this.opts.height - 3;
    for (const b of this.blooms) {
      if (!b.glow.visible) continue;
      b.age += dts;
      const t = b.age / 0.55;
      if (t >= 1) {
        b.glow.visible = false;
        b.core.visible = false;
        continue;
      }
      const fade = (1 - t) * (1 - t);
      b.glow.tint = b.color;
      b.glow.x = b.x;
      b.glow.y = y - 10 - t * 18;
      b.glow.width = b.w * (2.6 + t * 1.2);
      b.glow.height = b.w * (2.8 + t * 2.2);
      b.glow.alpha = 0.75 * fade;
      b.core.tint = mixColor(b.color, 0xffffff, 0.7);
      b.core.x = b.x;
      b.core.y = y;
      b.core.width = b.w * (1.3 + t * 0.6);
      b.core.height = 10 + t * 6;
      b.core.alpha = 0.95 * fade;
    }
  }

  destroy() {
    if (!this._initialized) return;
    for (const g of this.gradientCache.values()) g.destroy();
    this.gradientCache.clear();
    this.app.destroy(false, { children: true });
  }
}
