import { describe, expect, it } from "vitest";
import { Midi } from "@tonejs/midi";
import {
  BUILTIN_SONGS,
  DIFFICULTY_LABEL,
  DIFFICULTY_ORDER,
  builtinSongByTitle,
  songCardCredit,
  type Difficulty,
} from "../songs/builtinSongs";
import { BUILTIN_SHEETS } from "../songs/builtinSheets";
import { localizedSongTitle } from "../songs/songTitles";
import { recommendPss } from "../utils/pssRecommendations";

const ID = "shakira-cant-remember-originale";
const STANDARD_LEVELS: Difficulty[] = ["very-easy", "easy", "intermediate"];

async function readPublic(file: string): Promise<Uint8Array & { toString(enc: string): string }> {
  const fs = await import(/* @vite-ignore */ "node:fs" + "");
  const { fileURLToPath } = await import(/* @vite-ignore */ "node:url" + "");
  return fs.readFileSync(fileURLToPath(new URL("../../public/" + file, import.meta.url)));
}

describe("Song #57 — Can't Remember to Forget You — Originale", () => {
  it("exists as #57 with the new 'original' class ordered above intermediate", () => {
    const song = BUILTIN_SONGS.find((s) => s.id === ID);
    expect(song).toBeDefined();
    expect(song!.order).toBe(57);
    expect(song!.difficulty).toBe("original");
    expect(song!.allowAboveIntermediate).toBe(true);
    expect(DIFFICULTY_LABEL.original).toBe("Original");
    expect(DIFFICULTY_ORDER.original).toBeGreaterThan(DIFFICULTY_ORDER.intermediate);
    expect(DIFFICULTY_ORDER.intermediate).toBeGreaterThan(DIFFICULTY_ORDER.easy);
    expect(DIFFICULTY_ORDER.easy).toBeGreaterThan(DIFFICULTY_ORDER["very-easy"]);
  });

  it("enforces <= intermediate for every other built-in song (exception only for flagged songs)", () => {
    for (const s of BUILTIN_SONGS) {
      if (s.allowAboveIntermediate) {
        expect(s.difficulty).toBe("original");
      } else {
        expect(STANDARD_LEVELS, s.id).toContain(s.difficulty);
        expect(DIFFICULTY_ORDER[s.difficulty], s.id).toBeLessThanOrEqual(
          DIFFICULTY_ORDER.intermediate
        );
      }
    }
    const flagged = BUILTIN_SONGS.filter((s) => s.allowAboveIntermediate);
    expect(flagged.map((s) => s.id)).toEqual([ID, "eternia-originale"]);
  });

  it("uses the requested FR/EN titles, artist line, credits, reference and PSS voice", async () => {
    const song = BUILTIN_SONGS.find((s) => s.id === ID)!;
    expect(localizedSongTitle(song.title, "en")).toBe("Can't Remember to Forget You — Original");
    expect(localizedSongTitle(song.title, "fr")).toBe("Can't Remember to Forget You — Originale");
    expect(builtinSongByTitle("Can't Remember to Forget You — Original")?.id).toBe(ID);
    expect(builtinSongByTitle("Can't Remember to Forget You — Originale")?.id).toBe(ID);
    expect(songCardCredit(song)).toBe("57 · Shakira & Rihanna");
    expect(song.reference).toContain("https://youtu.be/wwhVqpdQse0");
    expect(song.reference).toContain("Piano Go Life");
    expect(BUILTIN_SHEETS).toContainEqual([
      song.title,
      "songs/shakira-cant-remember-originale.musicxml",
    ]);

    const rec = recommendPss(ID);
    expect([1, 2]).toContain(rec.voice.no);

    const xml = (await readPublic(song.sheet!)).toString("utf8");
    expect(xml).toContain('<creator type="composer">Shakira &amp; Rihanna</creator>');
    expect(xml).toContain('<creator type="transcriber">PassCool, after Piano Go Life</creator>');
    expect(xml).toContain("https://youtu.be/wwhVqpdQse0");
  });

  it("has both hands, B minor key, video tempo (138 BPM), and every note inside C2-C5 (36-72)", async () => {
    const song = BUILTIN_SONGS.find((s) => s.id === ID)!;
    const raw = await readPublic(song.file);
    const midi = new Midi(raw);
    const rh = midi.tracks[0]?.notes ?? [];
    const lh = midi.tracks[1]?.notes ?? [];
    expect(rh.length).toBeGreaterThan(400);
    expect(lh.length).toBeGreaterThan(1000);
    expect(Math.round(midi.header.tempos[0]?.bpm ?? 0)).toBe(138);

    const all = [...rh, ...lh];
    const minMidi = Math.min(...all.map((n) => n.midi));
    const maxMidi = Math.max(...all.map((n) => n.midi));
    expect(minMidi).toBeGreaterThanOrEqual(36);
    expect(maxMidi).toBeLessThanOrEqual(72);

    // Pure B minor diatonic notes (B, C#, D, E, F#, G, A)
    const bMinor = new Set([11, 1, 2, 4, 6, 7, 9]);
    const nonDiatonic = all.filter((n) => !bMinor.has(n.midi % 12));
    expect(nonDiatonic.length).toBe(0);
    // Uses F# and C# (B minor black keys)
    expect(all.some((n) => n.midi % 12 === 6)).toBe(true);
    expect(all.some((n) => n.midi % 12 === 1)).toBe(true);
  });
});
