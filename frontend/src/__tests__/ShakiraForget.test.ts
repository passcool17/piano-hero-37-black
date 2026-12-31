import { describe, expect, it } from "vitest";
import { Midi } from "@tonejs/midi";
import { BUILTIN_SONGS, songCardCredit } from "../songs/builtinSongs";
import { BUILTIN_SHEETS } from "../songs/builtinSheets";
import { titleWithLevel } from "../songs/songTitles";
import { recommendPss, SONG_MOODS } from "../utils/pssRecommendations";

const BASE = "Shakira ft. Rihanna — Can't Remember to Forget You";
const REF = "Reference: Peter PlutaX, Synthesia tutorial, https://youtu.be/6laH4p0ihZQ";
const ENTRIES = [
  { id: "shakira-cant-remember", order: 51, difficulty: "very-easy" },
  { id: "shakira-cant-remember-facile", order: 52, difficulty: "easy" },
  { id: "shakira-cant-remember-intermediaire", order: 53, difficulty: "intermediate" },
] as const;

async function read(file: string): Promise<Uint8Array & { toString(encoding: string): string }> {
  const fs = await import(/* @vite-ignore */ "node:fs" + "");
  const { fileURLToPath } = await import(/* @vite-ignore */ "node:url" + "");
  return fs.readFileSync(fileURLToPath(new URL("../../public/" + file, import.meta.url)));
}

function written(xml: string): number[] {
  const steps: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  return [...xml.matchAll(/<pitch>([\s\S]*?)<\/pitch>/g)].map(([, p]) => {
    const get = (t: string) => p.match(new RegExp("<" + t + ">([^<]+)<"))?.[1];
    return 12 * (Number(get("octave")) + 1) + steps[get("step")!] + Number(get("alter") ?? 0);
  });
}

describe("Shakira ft. Rihanna — Can't Remember to Forget You", () => {
  it("adds exactly three levels after song 50, none harder than intermediate", () => {
    const songs = BUILTIN_SONGS.filter((s) => s.id.startsWith("shakira-cant-remember"));
    expect(songs.map((s) => [s.id, s.order, s.difficulty])).toEqual(
      ENTRIES.map((e) => [e.id, e.order, e.difficulty]),
    );
    for (const s of songs) expect(["very-easy", "easy", "intermediate"]).toContain(s.difficulty);
    expect(BUILTIN_SONGS.slice(50).map((s) => s.id)).toEqual(ENTRIES.map((e) => e.id));
    expect(BUILTIN_SONGS[49].id).toBe("eternia-piano-solo");
    expect(BUILTIN_SONGS[0].id).toBe("eternia");
  });

  const counts: number[] = [];
  for (const e of ENTRIES) {
    it(e.id + ": both hands, C2-C5, no held overlap on one key, credits and guitar voice", async () => {
      const song = BUILTIN_SONGS.find((s) => s.id === e.id);
      expect(song, e.id + " listed").toBeTruthy();
      expect(song!.title).toBe(e.difficulty === "very-easy" ? BASE : titleWithLevel(BASE, e.difficulty));
      expect(e.difficulty === "very-easy" || song!.title.startsWith(BASE + " (")).toBe(true);
      expect(song!.composer).toBe("Shakira ft. Rihanna");
      expect(song!.arranger).toBe("PassCool");
      expect(song!.reference).toBe(REF);
      expect(songCardCredit(song!)).toBe(e.order + " · Shakira & Rihanna");
      if (e.difficulty === "very-easy") {
        expect(song!.titleLevel).toBeUndefined();
      } else {
        expect(song!.titleLevel).toBe(e.difficulty);
        expect(titleWithLevel(BASE, e.difficulty, "fr")).toBe(BASE + (e.difficulty === "easy" ? " (Facile)" : " (Intermédiaire)"));
        expect(titleWithLevel(BASE, e.difficulty, "en")).toBe(BASE + (e.difficulty === "easy" ? " (Easy)" : " (Intermediate)"));
      }
      expect(BUILTIN_SHEETS.some(([title, file]) => file === song!.sheet && title.startsWith(BASE))).toBe(true);
      expect(SONG_MOODS[e.id]).toBe("guitar");
      expect(recommendPss(e.id).voice.no).toBe(9);
      expect(recommendPss(e.id).voice.name).toBe("Nylon Guitar");

      const midi = new Midi(await read(song!.file));
      const tracks = midi.tracks.filter((t) => t.notes.length);
      expect(tracks).toHaveLength(2);
      const notes = tracks.flatMap((t) => t.notes);
      const xml = (await read(song!.sheet!)).toString("utf8");
      const sheet = written(xml);
      expect(sheet.length).toBe(notes.length);
      expect(notes.length).toBeGreaterThan(0);
      for (const p of [...notes.map((n) => n.midi), ...sheet]) {
        expect(p).toBeGreaterThanOrEqual(36);
        expect(p).toBeLessThanOrEqual(72);
      }
      for (let i = 0; i < notes.length; i++) {
        const a = notes[i];
        const held = notes.filter((x) => x.ticks <= a.ticks && a.ticks < x.ticks + x.durationTicks);
        expect(held.length).toBeLessThanOrEqual(4);
        for (let j = i + 1; j < notes.length; j++) {
          const b = notes[j];
          if (a.midi === b.midi && a.ticks < b.ticks + b.durationTicks && b.ticks < a.ticks + a.durationTicks)
            throw new Error("overlap on MIDI " + a.midi + " at " + a.ticks);
        }
      }
      expect(midi.duration).toBeGreaterThanOrEqual(30);
      expect(midi.duration).toBeLessThanOrEqual(60);
      expect(xml).toContain('<creator type="composer">Shakira ft. Rihanna</creator>');
      expect(xml).toContain('<creator type="arranger">PassCool</creator>');
      expect(xml).toContain(REF);
      counts.push(notes.length);
    });
  }

  it("gets denser from very easy to intermediate", async () => {
    const totals: number[] = [];
    for (const e of ENTRIES) {
      const song = BUILTIN_SONGS.find((s) => s.id === e.id);
      expect(song, e.id).toBeTruthy();
      const midi = new Midi(await read(song!.file));
      totals.push(midi.tracks.flatMap((t) => t.notes).length);
    }
    expect(totals[0]).toBeLessThan(totals[1]);
    expect(totals[1]).toBeLessThan(totals[2]);
    void counts;
  });
});
