import { describe, expect, it } from "vitest";
import { Midi } from "@tonejs/midi";
import type { NoteEvent } from "@bach-to-basics/shared";
import { BUILTIN_SONGS } from "../songs/builtinSongs";
import { AudioEngine } from "../engine/AudioEngine";
import { FallingNotesRenderer } from "../components/FallingNotes/FallingNotesRenderer";
import { PianoKeyboard } from "../components/PianoKeyboard/PianoKeyboard";
import { keySticker } from "../utils/keyStickers";
import { recommendPss } from "../utils/pssRecommendations";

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

const ids = [
  "shakira-cant-remember",
  "shakira-cant-remember-facile",
  "shakira-cant-remember-intermediaire",
  "shakira-cant-remember-moderne",
  "shakira-cant-remember-moderne-facile",
  "shakira-cant-remember-moderne-intermediaire",
];

describe("Can't Remember to Forget You in the original B minor", () => {
  ids.forEach((id, index) => {
    it("#" + (51 + index) + " is B minor, C2-C5, labels black keys and plays at A4 = 440 Hz", async () => {
      const song = BUILTIN_SONGS.find((s) => s.id === id)!;
      expect(song.order).toBe(51 + index);
      const midi = new Midi(await read(song.file));
      const xml = (await read(song.sheet!)).toString("utf8");
      expect(xml).toContain("<key><fifths>2</fifths><mode>minor</mode></key>");
      const notes = midi.tracks.flatMap((t) => t.notes);
      const all = [...written(xml), ...notes.map((n) => n.midi)];
      // B natural minor: B, C#, D, E, F#, G, A. Modern also uses A#, E# and G# as dominants.
      const allowed = index < 3 ? [11, 1, 2, 4, 6, 7, 9] : [11, 1, 2, 4, 6, 7, 9, 10, 5, 8];
      for (const p of all) {
        expect(p).toBeGreaterThanOrEqual(36);
        expect(p).toBeLessThanOrEqual(72);
        expect(allowed).toContain(p % 12);
      }
      const right = midi.tracks.find((t) => t.name.endsWith("RH"))!;
      const finalBar = (index < 3 ? 19 : 23) * 1920;
      expect(right.notes.some((n) => n.ticks >= finalBar && n.midi % 12 === 11)).toBe(true);

      const black = [...new Set(notes.map((n) => n.midi))].filter((p) => [1, 3, 6, 8, 10].includes(p % 12));
      expect(black.length).toBeGreaterThan(0);
      const falling = FallingNotesRenderer.prototype as unknown as {
        pitchLabelFor(midi: number): string;
        noteLabel(note: NoteEvent): string;
      };
      const keyboard = PianoKeyboard.prototype as unknown as { noteLabel(midi: number): string };
      const gems = { opts: { fallingNotesLabelMode: "all", useFlats: false }, pitchLabelFor: falling.pitchLabelFor };
      for (const p of black) {
        const expected = ({ 1: "C#", 3: "D#", 6: "F#", 8: "G#", 10: "A#" } as Record<number, string>)[p % 12];
        const event = { id: String(p), midi: p } as NoteEvent;
        expect(falling.noteLabel.call(gems, event)).toBe(expected);
        expect(keyboard.noteLabel.call({ opts: { noteLabelMode: "all", useFlats: false } }, p)).toBe(expected);
        expect(keySticker(p)).toMatchObject({ label: expected, white: false, textColor: "#ffffff" });
      }

      type Played = { note: number; detune: number };
      const songCalls: Played[] = [];
      const keyCalls: Played[] = [];
      const engine = {
        tuningCents: 0,
        stopAll: () => {},
        _loaded: true,
        ctx: { resume: () => Promise.resolve() },
        songPlayer: { start: (o: Played) => songCalls.push(o) },
        player: { start: (o: Played) => keyCalls.push(o) },
      };
      AudioEngine.prototype.setTuning.call(engine as never, song.tuningA);
      for (const n of notes) {
        AudioEngine.prototype.playNote.call(engine as never, { id: String(n.ticks), midi: n.midi, velocity: 90 } as NoteEvent);
        AudioEngine.prototype.playMidi.call(engine as never, n.midi);
      }
      expect(songCalls).toHaveLength(notes.length);
      expect(keyCalls).toHaveLength(notes.length);
      for (const calls of [songCalls, keyCalls]) {
        calls.forEach((c, i) => {
          expect(c.note).toBe(notes[i].midi);
          const hz = 440 * 2 ** ((c.note - 69) / 12) * 2 ** (c.detune / 1200);
          expect(hz).toBeCloseTo(440 * 2 ** ((notes[i].midi - 69) / 12), 6);
          // Normalize this note to A4.
          expect(hz / 2 ** ((c.note - 69) / 12)).toBeCloseTo(440, 6);
        });
      }
      const a = notes.find((n) => n.midi === 69);
      expect(a, id + " contains A4").toBeTruthy();
      expect(recommendPss(id)).toMatchObject({ octave: "00", voice: { no: index < 3 ? 9 : 2 } });
    });
  });
});
