import { describe, it, expect } from "vitest";
import { BUILTIN_SONGS, WARMUP_SONGS } from "../songs/builtinSongs";
import { PSS_VOICES, SONG_MOODS, recommendPss } from "../utils/pssRecommendations";

describe("PSS-A50 recommended settings", () => {
  it("covers all 49 built-in songs", () => {
    expect(BUILTIN_SONGS).toHaveLength(49);
    for (const song of BUILTIN_SONGS) {
      expect(SONG_MOODS[song.id], song.id).toBeTruthy();
      const rec = recommendPss(song.id);
      expect(PSS_VOICES[rec.voice.no].name).toBe(rec.voice.name);
    }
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
});
