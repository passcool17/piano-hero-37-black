/**
 * Recommended Yamaha PSS-A50 settings shown when a song opens.
 * Voice numbers and names: PSS-A50 Owner's Manual, Voice List, p.14.
 * Voice buttons: p.9. Octave and master volume: p.8. Arpeggio off: p.9.
 * Motion Effect is applied only while [MOTION EFFECT] is held: p.10.
 */

export interface PssVoice {
  no: number;
  name: string;
  button: string;
  /** MIDI Program Change No. as printed in the list (1-128). */
  listProgram: number;
  msb: number;
  lsb: number;
}

export const PSS_VOICES: Record<number, PssVoice> = {
  1: { no: 1, name: "Grand Piano", button: "PIANO", listProgram: 1, msb: 0, lsb: 0 },
  2: { no: 2, name: "Electric Piano 1", button: "PIANO", listProgram: 5, msb: 0, lsb: 0 },
  5: { no: 5, name: "Drawbar Organ", button: "ORGAN", listProgram: 17, msb: 0, lsb: 0 },
  7: { no: 7, name: "Accordion", button: "ORGAN", listProgram: 22, msb: 0, lsb: 0 },
  9: { no: 9, name: "Nylon Guitar", button: "GUITAR", listProgram: 25, msb: 0, lsb: 0 },
  18: { no: 18, name: "Strings", button: "STRINGS", listProgram: 49, msb: 0, lsb: 0 },
  22: { no: 22, name: "Orchestral Harp", button: "STRINGS", listProgram: 47, msb: 0, lsb: 0 },
  25: { no: 25, name: "Flute", button: "W.WIND", listProgram: 74, msb: 0, lsb: 0 },
  28: { no: 28, name: "Trumpet", button: "BRASS", listProgram: 57, msb: 0, lsb: 0 },
  37: { no: 37, name: "Warm Pad", button: "SY.PAD", listProgram: 90, msb: 0, lsb: 0 },
  41: { no: 41, name: "Vibraphone", button: "DRUM/PERC.", listProgram: 12, msb: 0, lsb: 0 },
  42: { no: 42, name: "Marimba", button: "DRUM/PERC.", listProgram: 13, msb: 0, lsb: 0 },
};

export type PssMood =
  | "piano"
  | "electric"
  | "bells"
  | "lullaby"
  | "strings"
  | "organ"
  | "harp"
  | "flute"
  | "guitar"
  | "brass"
  | "pad"
  | "folk";

const MOOD_VOICE: Record<PssMood, number> = {
  piano: 1,
  electric: 2,
  bells: 41,
  lullaby: 42,
  strings: 18,
  organ: 5,
  harp: 22,
  flute: 25,
  guitar: 9,
  brass: 28,
  pad: 37,
  folk: 7,
};

/** Mood chosen for each of the 49 built-in songs, plus the warm-ups. */
export const SONG_MOODS: Record<string, PssMood> = {
  eternia: "brass",
  "auld-lang-syne": "folk",
  "mary-had-a-little-lamb": "piano",
  "au-clair-de-la-lune": "piano",
  "frere-jacques": "piano",
  "twinkle-twinkle-little-star": "piano",
  "row-row-row-your-boat": "piano",
  "london-bridge": "piano",
  "ode-to-joy": "piano",
  "happy-birthday": "piano",
  alouette: "piano",
  "when-the-saints-go-marching-in": "brass",
  "a-la-claire-fontaine": "folk",
  "hes-a-pirate-v2": "strings",
  "neverending-story-v2": "pad",
  "carol-of-the-bells": "bells",
  "lotr-the-shire": "flute",
  "hes-a-pirate-facile": "strings",
  "neverending-story-facile": "pad",
  "jingle-bells": "bells",
  "brahms-lullaby": "lullaby",
  "silent-night": "organ",
  "we-wish-you-a-merry-christmas": "piano",
  "o-come-all-ye-faithful": "organ",
  "amazing-grace": "organ",
  "new-world-largo": "strings",
  "scarborough-fair": "guitar",
  greensleeves: "guitar",
  "swan-lake-theme": "strings",
  "morning-mood": "flute",
  "gymnopedie-no-1": "electric",
  "fur-elise": "piano",
  "carol-of-the-bells-facile": "bells",
  "lotr-the-shire-facile": "flute",
  "hes-a-pirate-intermediaire": "strings",
  "neverending-story-intermediaire": "pad",
  "canon-in-d": "strings",
  "ave-maria": "organ",
  "van-gogh": "electric",
  "minuet-in-g-major": "piano",
  "air-on-the-g-string": "strings",
  "gnossienne-no-1": "electric",
  "je-te-laisserai-des-mots": "electric",
  "chopin-prelude-e-minor": "piano",
  "spring-four-seasons": "strings",
  "clair-de-lune": "piano",
  "moonlight-sonata": "piano",
  "carol-of-the-bells-intermediaire": "bells",
  "lotr-the-shire-intermediaire": "flute",
  "warmup-c-major-scale": "piano",
  "warmup-five-finger": "piano",
  "warmup-basic-chords": "piano",
  "warmup-two-hands": "piano",
};

export interface PssRecommendation {
  songId: string | null;
  mood: PssMood;
  voice: PssVoice;
  octave: "00";
  volume: 13;
  arpeggio: "off";
  motionEffect: "off";
}

export function recommendPss(songId: string | null | undefined): PssRecommendation {
  const mood = (songId && SONG_MOODS[songId]) || "piano";
  const voice = PSS_VOICES[MOOD_VOICE[mood]];
  return {
    songId: songId ?? null,
    mood,
    voice,
    octave: "00",
    volume: 13,
    arpeggio: "off",
    motionEffect: "off",
  };
}

export const PSS_PANEL_KEY = "ph37b-pss-recommend";

export function pssPanelEnabled(): boolean {
  try {
    return localStorage.getItem(PSS_PANEL_KEY) !== "0";
  } catch {
    return true;
  }
}

export function setPssPanelEnabled(on: boolean): void {
  try {
    localStorage.setItem(PSS_PANEL_KEY, on ? "1" : "0");
  } catch {
    /* ignore */
  }
}

/** Bytes for channel 1: Bank Select MSB (CC0), Bank Select LSB (CC32), Program Change.
 *  The voice list prints Program Change as 1-128, so the transmitted value is listProgram - 1
 *  (Owner's Manual p.14). */
export function pssVoiceMessages(voice: PssVoice): number[][] {
  return [
    [0xb0, 0, voice.msb],
    [0xb0, 32, voice.lsb],
    [0xc0, voice.listProgram - 1],
  ];
}

export type PssApplyResult = "sent" | "no-output" | "unsupported" | "error";

export async function applyPssVoice(voice: PssVoice): Promise<PssApplyResult> {
  if (typeof navigator === "undefined" || !navigator.requestMIDIAccess) return "unsupported";
  try {
    const access = await navigator.requestMIDIAccess({ sysex: false });
    const outputs = [...access.outputs.values()];
    const out =
      outputs.find((o) => /pss-?a50/i.test(o.name || "")) ??
      (outputs.length === 1 ? outputs[0] : undefined);
    if (!out) return "no-output";
    for (const msg of pssVoiceMessages(voice)) out.send(msg);
    return "sent";
  } catch {
    return "error";
  }
}
