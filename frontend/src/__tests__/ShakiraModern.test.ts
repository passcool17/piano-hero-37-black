import { describe, expect, it } from "vitest";
import { Midi } from "@tonejs/midi";
import { BUILTIN_SONGS, builtinSongByTitle, songCardCredit } from "../songs/builtinSongs";
import { BUILTIN_SHEETS } from "../songs/builtinSheets";
import { localizedSheetXml, localizedSongTitle } from "../songs/songTitles";
import { currentLang } from "../i18n";
import { recommendPss, SONG_MOODS } from "../utils/pssRecommendations";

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

const levels = ["very-easy", "easy", "intermediate"] as const;
const suffixes = ["", "-facile", "-intermediaire"];
const entries = ["classique", "moderne"].flatMap((style, v) =>
  levels.map((difficulty, i) => ({
    style,
    difficulty,
    order: 51 + v * 3 + i,
    id: (v === 0 ? "shakira-cant-remember" : "shakira-cant-remember-moderne") + suffixes[i],
  }))
);

function expectedTitle(style: string, i: number, lang: "fr" | "en") {
  const variant =
    style === "classique"
      ? lang === "fr"
        ? "Classique"
        : "Classic"
      : lang === "fr"
        ? "Moderne"
        : "Modern";
  const level = (
    lang === "fr"
      ? ["Très facile", "Facile", "Intermédiaire"]
      : ["Very Easy", "Easy", "Intermediate"]
  )[i];
  return "Can't Remember to Forget You — " + variant + " (" + level + ")";
}

function decode(s: string) {
  return s.replace(/&apos;|&#39;/g, "'").replace(/&amp;/g, "&");
}

describe("Can't Remember to Forget You — Classic and Modern", () => {
  it("lists six distinct arrangements and levels as songs 51-56, at most intermediate", () => {
    const songs = BUILTIN_SONGS.filter(
      (s) => s.id.startsWith("shakira-cant-remember") && !s.allowAboveIntermediate
    );
    expect(songs.map((s) => [s.id, s.order, s.difficulty])).toEqual(
      entries.map((e) => [e.id, e.order, e.difficulty])
    );
    expect(new Set(songs.map((s) => s.title)).size).toBe(6);
    const lang = currentLang();
    songs.forEach((s, n) => {
      const e = entries[n];
      expect(["very-easy", "easy", "intermediate"]).toContain(s.difficulty);
      expect(s.title).toBe(expectedTitle(e.style, n % 3, lang));
      expect(s.title.length).toBeLessThan(60);
      expect(BUILTIN_SONGS[e.order - 1].id).toBe(e.id);
      for (const l of ["fr", "en"] as const)
        expect(localizedSongTitle(expectedTitle(e.style, n % 3, l))).toBe(s.title);
      expect(songCardCredit(s)).toBe(e.order + " · Shakira & Rihanna");
    });
    // Documents saved before the classic arrangement was renamed still open it.
    const previous = "Shakira ft. Rihanna — Can't Remember to Forget You";
    expect(builtinSongByTitle(previous)?.id).toBe("shakira-cant-remember");
    expect(builtinSongByTitle(previous + " (Facile)")?.id).toBe("shakira-cant-remember-facile");
    expect(builtinSongByTitle(previous + " (Intermediate)")?.id).toBe(
      "shakira-cant-remember-intermediaire"
    );
  });

  for (const e of entries) {
    it("#" + e.order + " has both hands within C2-C5, matching sheet and credits", async () => {
      const song = BUILTIN_SONGS.find((s) => s.id === e.id);
      expect(song, e.id).toBeTruthy();
      const midi = new Midi(await read(song!.file));
      const tracks = midi.tracks.filter((t) => t.notes.length);
      expect(tracks).toHaveLength(2);
      const left = tracks.find((t) => /LH/.test(t.name))!;
      const right = tracks.find((t) => /RH/.test(t.name))!;
      expect(left.notes.length).toBeGreaterThan(0);
      expect(right.notes.length).toBeGreaterThan(0);
      const notes = tracks.flatMap((t) => t.notes);
      const xml = (await read(song!.sheet!)).toString("utf8");
      expect(written(xml).length).toBe(notes.length);
      for (const p of [...notes.map((n) => n.midi), ...written(xml)]) {
        expect(p).toBeGreaterThanOrEqual(36);
        expect(p).toBeLessThanOrEqual(72);
      }
      const decodeTitle = (x: string) =>
        decode(x.split("<work-title>")[1].split("</work-title>")[0]);
      expect(decodeTitle(localizedSheetXml(xml))).toBe(song!.title);
      expect(BUILTIN_SHEETS.some(([t, f]) => t === song!.title && f === song!.sheet)).toBe(true);
      expect(song!.composer).toBe("Shakira ft. Rihanna");
      expect(song!.arranger).toBe("PassCool");
      expect(xml).toContain('<creator type="arranger">PassCool</creator>');
      if (e.style === "moderne") {
        const ref = "Reference: Piano Go Life, piano tutorial, https://youtu.be/wwhVqpdQse0";
        expect(song!.reference).toBe(ref);
        expect(xml).toContain(ref);
        expect(SONG_MOODS[e.id]).toBe("electric");
        expect(recommendPss(e.id).voice.no).toBe(2);
        expect(Math.max(...left.notes.map((n) => n.midi))).toBeLessThan(
          Math.min(...right.notes.map((n) => n.midi))
        );
        expect(midi.duration).toBeGreaterThanOrEqual(30);
        expect(midi.duration).toBeLessThanOrEqual(60);
        for (let i = 0; i < notes.length; i++) {
          const a = notes[i];
          const held = notes.filter(
            (x) => x.ticks <= a.ticks && a.ticks < x.ticks + x.durationTicks
          );
          expect(held.length).toBeLessThanOrEqual(4);
          for (let j = i + 1; j < notes.length; j++) {
            const b = notes[j];
            if (
              a.midi === b.midi &&
              a.ticks < b.ticks + b.durationTicks &&
              b.ticks < a.ticks + a.durationTicks
            )
              throw new Error("overlap");
          }
        }
      }
    });
  }

  it("modern levels get denser and differ from the classic arrangements", async () => {
    const totals: number[] = [];
    for (let i = 0; i < 3; i++) {
      const song = BUILTIN_SONGS.find((s) => s.id === entries[3 + i].id);
      expect(song).toBeTruthy();
      const classic = BUILTIN_SONGS.find((s) => s.id === entries[i].id)!;
      const a = new Midi(await read(song!.file));
      const b = new Midi(await read(classic.file));
      totals.push(a.tracks.flatMap((t) => t.notes).length);
      expect(a.header.tempos[0].bpm).toBeGreaterThan(b.header.tempos[0].bpm);
      expect(
        a.tracks.flatMap((t) => t.notes).some((n) => [1, 3, 6, 8, 10].includes(n.midi % 12))
      ).toBe(true);
    }
    expect(totals[0]).toBeLessThan(totals[1]);
    expect(totals[1]).toBeLessThan(totals[2]);
  });
});
