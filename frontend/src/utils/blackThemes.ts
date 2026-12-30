/**
 * Piano Hero 37 Black — 3 Kassia-inspired luminous crystal themes on pure #000000 black.
 * Rotates automatically on every new song with clear left-hand vs right-hand colour contrast.
 */

export type BlackThemeId = "gold-ember" | "prism" | "cyan-abyss";

export interface BlackTheme {
  id: BlackThemeId;
  nameEn: string;
  nameFr: string;
  /** Right hand crystal bar colour */
  rightHex: string;
  right: number;
  rightBlack: number;
  rightCore: number;
  /** Left hand crystal bar colour */
  leftHex: string;
  left: number;
  leftBlack: number;
  leftCore: number;
  /** Unknown hand fallback */
  unknownHex: string;
  unknown: number;
  unknownBlack: number;
  /** Glowing horizontal light rail colours above the keys */
  railColors: number[];
  /** Accent hex for subtle HUD badge */
  accentHex: string;
  /** Subtle pitch-based prismatic tinting (Prism theme only, preserving LH vs RH hue families) */
  prismPitchShift?: boolean;
}

export const BLACK_THEMES: readonly BlackTheme[] = [
  {
    id: "gold-ember",
    nameEn: "Gold & Ember",
    nameFr: "Or & Braise",
    rightHex: "#ffd452",
    right: 0xffd452,
    rightBlack: 0xffe694,
    rightCore: 0xfff8dc,
    leftHex: "#ff4f3d",
    left: 0xff4f3d,
    leftBlack: 0xff8375,
    leftCore: 0xffd9d1,
    unknownHex: "#ffb347",
    unknown: 0xffb347,
    unknownBlack: 0xffd28a,
    railColors: [0xffcf56],
    accentHex: "#ffd452",
  },
  {
    id: "prism",
    nameEn: "Prism",
    nameFr: "Prisme",
    rightHex: "#ff5cd6",
    right: 0xff5cd6,
    rightBlack: 0xff94e6,
    rightCore: 0xffe6f9,
    leftHex: "#2df29e",
    left: 0x2df29e,
    leftBlack: 0x7afac2,
    leftCore: 0xd9fff0,
    unknownHex: "#a78bfa",
    unknown: 0xa78bfa,
    unknownBlack: 0xc4b5fd,
    railColors: [0x2df29e, 0x38d9ff, 0xa855f7, 0xff5cd6],
    accentHex: "#e879f9",
    prismPitchShift: true,
  },
  {
    id: "cyan-abyss",
    nameEn: "Cyan & Violet",
    nameFr: "Cyan & Violet",
    rightHex: "#3cf0ff",
    right: 0x3cf0ff,
    rightBlack: 0x8cf7ff,
    rightCore: 0xdffeff,
    leftHex: "#9d6bff",
    left: 0x9d6bff,
    leftBlack: 0xc2a3ff,
    leftCore: 0xebe0ff,
    unknownHex: "#5ce1e6",
    unknown: 0x5ce1e6,
    unknownBlack: 0x9cf0f4,
    railColors: [0x2ee8ff],
    accentHex: "#3cf0ff",
  },
] as const;

const PRISM_LEFT_FAMILY = [0x2df29e, 0x36e8c9, 0x38d9ff];
const PRISM_RIGHT_FAMILY = [0xe05cff, 0xff5cd6, 0xff6b9e];

export function blackThemeAt(index: number): BlackTheme {
  const n = BLACK_THEMES.length;
  return BLACK_THEMES[((index % n) + n) % n];
}

export function blackThemeById(id: BlackThemeId | undefined): BlackTheme {
  return BLACK_THEMES.find((t) => t.id === id) ?? BLACK_THEMES[0];
}

export function nextBlackThemeIndex(current: number): number {
  return (((current + 1) % BLACK_THEMES.length) + BLACK_THEMES.length) % BLACK_THEMES.length;
}

export function blackThemeLabel(theme: BlackTheme, lang: "fr" | "en"): string {
  return lang === "fr" ? theme.nameFr : theme.nameEn;
}

/** Resolve a falling note's crystal colour for the active Black theme, preserving LH vs RH contrast. */
export function blackNoteColor(
  theme: BlackTheme,
  hand: "left" | "right" | "unknown",
  midi: number,
  isBlack: boolean,
  showHandColors: boolean
): number {
  if (!showHandColors || hand === "unknown") {
    return isBlack ? theme.unknownBlack : theme.unknown;
  }
  if (theme.prismPitchShift) {
    const idx = ((midi % 3) + 3) % 3;
    const base = hand === "left" ? PRISM_LEFT_FAMILY[idx] : PRISM_RIGHT_FAMILY[idx];
    if (!isBlack) return base;
    // Gently brighten black-key crystal bars toward white without washing out the hue
    const r = Math.min(255, ((base >> 16) & 0xff) + 42);
    const g = Math.min(255, ((base >> 8) & 0xff) + 42);
    const b = Math.min(255, (base & 0xff) + 42);
    return (r << 16) | (g << 8) | b;
  }
  if (hand === "left") return isBlack ? theme.leftBlack : theme.left;
  return isBlack ? theme.rightBlack : theme.right;
}

/** Euclidean RGB distance between two 24-bit colours (used to enforce clear LH vs RH distinction). */
export function rgbDistance(a: number, b: number): number {
  const dr = ((a >> 16) & 0xff) - ((b >> 16) & 0xff);
  const dg = ((a >> 8) & 0xff) - ((b >> 8) & 0xff);
  const db = (a & 0xff) - (b & 0xff);
  return Math.hypot(dr, dg, db);
}
