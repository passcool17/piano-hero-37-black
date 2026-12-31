import { describe, it, expect } from "vitest";
import { BUILTIN_SONGS, WARMUP_SONGS } from "../songs/builtinSongs";
import {
  PSS_VOICES,
  SONG_MOODS,
  pickPssOutput,
  pssVoiceMessages,
  recommendPss,
} from "../utils/pssRecommendations";

describe("PSS-A50 recommended settings", () => {
  it("covers all 57 built-in songs", () => {
    expect(BUILTIN_SONGS).toHaveLength(57);
    for (const song of BUILTIN_SONGS) {
      expect(SONG_MOODS[song.id], song.id).toBeTruthy();
      const rec = recommendPss(song.id);
      expect(PSS_VOICES[rec.voice.no].name).toBe(rec.voice.name);
    }
  });

  it("builds channel 1 bank select and program change from the voice list", () => {
    // Vibraphone: voice 41, MSB 0, LSB 0, list program 12, so MIDI program 11.
    expect(pssVoiceMessages(PSS_VOICES[41])).toEqual([
      [0xb0, 0, 0],
      [0xb0, 32, 0],
      [0xc0, 11],
    ]);
    // Grand Piano: list program 1, so MIDI program 0.
    expect(pssVoiceMessages(PSS_VOICES[1])[2]).toEqual([0xc0, 0]);
  });

  it("uses Grand Piano as the default for an unknown song", () => {
    const rec = recommendPss("not-a-song");
    expect(rec.voice.no).toBe(1);
    expect(rec.voice.name).toBe("Grand Piano");
    expect(rec.octave).toBe("00");
    expect(rec.volume).toBe(13);
  });

  it("recommends Vibraphone for Carol of the Bells", () => {
    expect(recommendPss("carol-of-the-bells").voice.name).toBe("Vibraphone");
    expect(recommendPss("carol-of-the-bells").voice.no).toBe(41);
  });

  it("covers warm-up songs too", () => {
    for (const song of WARMUP_SONGS) expect(SONG_MOODS[song.id]).toBeTruthy();
  });
  it("matches a Digital Keyboard output to the Digital Keyboard MIDI 1 input", () => {
    const output = { id: "output-2", name: "Digital Keyboard", manufacturer: "Yamaha" };
    const picked = pickPssOutput(
      [{ id: "output-0", name: "Midi Through Port-0", manufacturer: "" }, output],
      [{ id: "input-2", name: "Digital Keyboard MIDI 1", manufacturer: "Yamaha" }]
    );
    expect(picked).toBe(output);
  });

  it("matches an output whose port name differs when the manufacturer is Yamaha", () => {
    const output = { id: "out-9", name: "Port 2", manufacturer: "Yamaha" };
    const picked = pickPssOutput(
      [{ id: "out-0", name: "Midi Through Port-0", manufacturer: "" }, output],
      [{ id: "in-1", name: "Digital Keyboard MIDI 1", manufacturer: "Yamaha" }]
    );
    expect(picked).toBe(output);
  });
});
