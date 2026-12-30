import { describe, it, expect } from "vitest";
import { BUILTIN_SONGS, songCardCredit } from "../songs/builtinSongs";

describe("home song cards (QA 2026-12-22)", () => {
  it("cards 1 and 2 show a credit, never a difficulty", () => {
    const [a, b] = BUILTIN_SONGS;
    expect(songCardCredit(a)).toBe("1 · PassCool");
    expect(songCardCredit(b)).toBe("2 · Traditional");
    for (const s of BUILTIN_SONGS) expect(songCardCredit(s)).not.toMatch(/Easy|Facile/);
    expect(songCardCredit({ order: 5 })).toBe("5");
  });
  it("shortens long composer names so phone cards do not truncate", () => {
    const long = BUILTIN_SONGS.filter((s) =>
      /Ludwig van Beethoven|James Lord Pierpont/.test(s.composer ?? "")
    );
    expect(long.length).toBeGreaterThan(0);
    for (const s of long) expect(songCardCredit(s).length).toBeLessThanOrEqual(20);
  });
});
