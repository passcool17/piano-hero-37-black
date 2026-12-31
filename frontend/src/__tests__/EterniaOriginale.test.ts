import { describe, expect, it } from "vitest";
import { Midi } from "@tonejs/midi";
import {
  BUILTIN_SONGS,
  DIFFICULTY_LABEL,
  builtinSongByTitle,
} from "../songs/builtinSongs";
import { localizedSongTitle } from "../songs/songTitles";
import { recommendPss } from "../utils/pssRecommendations";

const ID = "eternia-originale";

async function readPublic(file: string): Promise<Uint8Array & { toString(enc: string): string }> {
  const fs = await import(/* @vite-ignore */ "node:fs" + "");
  const { fileURLToPath } = await import(/* @vite-ignore */ "node:url" + "");
  return fs.readFileSync(fileURLToPath(new URL("../../public/" + file, import.meta.url)));
}

describe("Song #58 — Eternia — Originale", () => {
  it("is #58 in the Originale class, and leaves Eternia #50 unchanged", () => {
    const song = BUILTIN_SONGS.find((s) => s.id === ID);
    expect(song).toBeDefined();
    expect(song!.order).toBe(58);
    expect(song!.difficulty).toBe("original");
    expect(song!.allowAboveIntermediate).toBe(true);
    expect(DIFFICULTY_LABEL.original).toBe("Original");
    const fifty = BUILTIN_SONGS.find((s) => s.id === "eternia-piano-solo");
    expect(fifty!.order).toBe(50);
    expect(fifty!.difficulty).toBe("intermediate");
    expect(fifty!.file).toBe("songs/eternia-piano-solo.mid");
  });

  it("uses the FR/EN titles, arranger credit and Trumpet 028", async () => {
    const song = BUILTIN_SONGS.find((s) => s.id === ID)!;
    expect(localizedSongTitle(song.title, "en")).toBe("Eternia — Original");
    expect(localizedSongTitle(song.title, "fr")).toBe("Eternia — Originale");
    expect(builtinSongByTitle("Eternia — Original")?.id).toBe(ID);
    expect(builtinSongByTitle("Eternia — Originale")?.id).toBe(ID);
    expect(song.arranger).toBe("rmxmusicprojects");
    expect(recommendPss(ID).voice.no).toBe(28);
    const xml = (await readPublic(song.sheet!)).toString("utf8");
    expect(xml).toContain('<creator type="composer">Daniel Pemberton</creator>');
    expect(xml).toContain('<creator type="arranger">rmxmusicprojects</creator>');
    expect(xml).toContain("<fifths>1</fifths><mode>minor</mode>");
    expect(xml).toContain("<per-minute>130</per-minute>");
  });

  it("plays the full sheet at 130 BPM, both hands, inside C2-C5", async () => {
    const song = BUILTIN_SONGS.find((s) => s.id === ID)!;
    const midi = new Midi(await readPublic(song.file));
    const rh = midi.tracks.find((t) => t.name === "Right hand")?.notes ?? [];
    const lh = midi.tracks.find((t) => t.name === "Left hand")?.notes ?? [];
    expect(rh.length).toBe(949);
    expect(lh.length).toBe(617);
    expect(Math.round(midi.header.tempos[0]?.bpm ?? 0)).toBe(130);
    const all = [...rh, ...lh];
    expect(Math.min(...all.map((n) => n.midi))).toBeGreaterThanOrEqual(36);
    expect(Math.max(...all.map((n) => n.midi))).toBeLessThanOrEqual(72);
  });
});
