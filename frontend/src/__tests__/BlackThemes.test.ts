import { describe, it, expect } from "vitest";
import {
  BLACK_THEMES,
  blackThemeAt,
  blackThemeById,
  nextBlackThemeIndex,
  blackThemeLabel,
  blackNoteColor,
  rgbDistance,
} from "../utils/blackThemes";

describe("Piano Hero 37 Black themes", () => {
  it("defines exactly 3 distinct themes", () => {
    expect(BLACK_THEMES).toHaveLength(3);
    const ids = new Set(BLACK_THEMES.map((t) => t.id));
    expect(ids.size).toBe(3);
  });

  it("rotates deterministically through all 3 themes and wraps around", () => {
    let idx = 0;
    const seq = [blackThemeAt(idx).id];
    idx = nextBlackThemeIndex(idx);
    seq.push(blackThemeAt(idx).id);
    idx = nextBlackThemeIndex(idx);
    seq.push(blackThemeAt(idx).id);
    idx = nextBlackThemeIndex(idx);
    seq.push(blackThemeAt(idx).id);
    expect(seq).toEqual(["gold-ember", "prism", "cyan-abyss", "gold-ember"]);
  });

  it("maintains strong visual contrast between left and right hands in every theme", () => {
    for (const t of BLACK_THEMES) {
      expect(rgbDistance(t.left, t.right)).toBeGreaterThanOrEqual(120);
      // Also check black-key notes across C2..C5
      for (const midi of [36, 42, 48, 55, 60, 66, 72]) {
        const lh = blackNoteColor(t, "left", midi, false, true);
        const rh = blackNoteColor(t, "right", midi, false, true);
        expect(rgbDistance(lh, rh)).toBeGreaterThanOrEqual(110);
      }
    }
  });

  it("returns localized French and English theme names", () => {
    const t = blackThemeById("gold-ember");
    expect(blackThemeLabel(t, "fr")).toBe("Or & Braise");
    expect(blackThemeLabel(t, "en")).toBe("Gold & Ember");
  });
});
