# Piano Hero 37 Black

**Play live:** https://passcool17.github.io/piano-hero-37-black/

**Piano Hero 37 Black** is a pure-black, luminous crystal falling-notes piano game for 37-key keyboards (C2–C5, e.g. Yamaha PSS-A50) tuned by default to **A = 432 Hz**, built as a dedicated visual edition of [Piano Hero 37](https://passcool17.github.io/bach-to-basics/).

## What is different from Piano Hero 37

- **Pure `#000000` black stage:** all weather, geolocation, and time-of-day sky code paths, settings, and network requests are removed completely.
- **Luminous crystal aesthetics** (visually inspired by [Kassia](https://www.youtube.com/@Kassiapiano/videos)):
  - Falling notes rendered as emerald-cut gemstones: rectangular bodies with chamfered corners, stepped facets, a flat central table, inner glow, and a crisp letter. Long notes keep the same corner size. At impact and at the end of the note, a played note releases a wide, diffuse smoke puff (limited per lane and globally to prevent dense passages from forming a wall) and swirling glowing spores, both rendered behind the falling notes. White keys show the original vivid note letters with a thin black outline on grey tiles. Both last 4.8–5.5 seconds and fade during their final second. While a hit note sounds, the gem is eaten by the keyboard line instead of vanishing at onset, with a small spore trickle. The automatic tablet tier emits fewer particles and keeps the same lifetime. An early release dims the remaining gem and skips the burst. Missed notes fade dim.
  - Glowing horizontal light rail above the keys with smoke puffs and spores on impact, and lit pressed keys.
- **3 rotating themes** (automatic rotation on every new song, shown in a subtle HUD badge), each preserving clear **left-hand vs right-hand** colour separation:
  1. **Gold & Ember** (_Or & Braise_) — Right hand luminous gold (`#ffd452`), left hand crimson ember (`#ff4f3d`).
  2. **Prism** (_Prisme_) — Right hand electric magenta-rose (`#ff5cd6`), left hand emerald-mint (`#2df29e`), multi-colour prismatic rail.
  3. **Cyan & Violet** — Right hand icy electric cyan (`#3cf0ff`), left hand electric violet (`#9d6bff`).
- **Crisp falling-note letters & stickers** on high-DPR phones (Galaxy S20 FE DPR 2.625): pixel-snapped text up to 16 px with a solid 1.5 px stroke and no blur shadow.
- **Performance & accessibility:** pooled/capped additive particle sprites (lingering cap 120, lowered on slow frames), automatic particle-rate scaling on slow frames, and strict `prefers-reduced-motion` support (zero particles/trails, static glow).

## Controls

- **USB / Web MIDI keyboard** (tested with Yamaha PSS-A50, 37 keys C2–C5)
- **Touchscreen piano keys** (with optional PSS-A50 colour stickers)
- **Optional computer keyboard** (Settings → Computer keyboard: `Z–M` lower octave, `Q–I` upper octave)
- **Spacebar:** Play / Pause (with 3-2-1-Go countdown before every song)
- **FR / EN** language toggle in the header

## Eternia (piano solo) (Dec 30, 2026)

New song, separate from Eternia #1 (unchanged). Intermediate arrangement of Eternia from Masters of the Universe (2026), music by Daniel Pemberton, piano solo arrangement by rmxmusicprojects, for this personal game. The music is copyrighted.

- #50 `eternia-piano-solo`: Intermédiaire / Intermediate — page 1 of the sheet (21 bars, 4/4), both hands, about 48 s.

The sheet is marked quarter note = 130. This version plays at 104, with the same proportions between notes, to make the two-handed chords easier on a phone. The arrangement is transposed down a perfect fourth (A minor to E minor). Bars 17–21 are folded by an octave where notes would still fall outside C2–C5. The rest of the sheet (pages 2–4) is not included.

Simplified bars: tied notes across bars 1–2, 3–4, 5–6, 7–8, 9–10, 11–12, 19–20 and 21 (continuing to page 2) are sustained or released without being written as ties. Bar 8 shortens the left-hand pickup to one eighth note. Bars 9–21 reduce repeated eighth and sixteenth notes, inner sustained voices and left-hand octaves, mostly to quarter notes, with at most four notes sounding together. The right hand plays a full chord at the start of each bar, then the melody with one chord tone.

Only an Intermediate version was added; Easy and Very Easy versions would need a separate arrangement.

There were 50 built-in songs after Eternia was added. Browser check: `node tests/verify-songs-eternia-solo.mjs [url] [--shots DIR] [--only 915x412-fr]`.

## Can't Remember to Forget You — Classic (Dec 30, 2026)

Hand-written simplified arrangement by PassCool (20 bars, 4/4, both hands), based on public information about the key, chords and melody. Listening reference only: Peter PlutaX, Synthesia tutorial, https://youtu.be/6laH4p0ihZQ. Copyrighted music; personal non-commercial arrangement.

- #51 `shakira-cant-remember`: Très facile / Very Easy — 100 BPM, one whole note per bar in the left hand.
- #52 `shakira-cant-remember-facile`: Facile / Easy — 112 BPM, added eighth notes, root and fifth in the left hand.
- #53 `shakira-cant-remember-intermediaire`: Intermédiaire / Intermediate — 124 BPM, added harmony notes and a moving left hand.

Songs #51–53 are appended after #50, so songs #1–50 keep their numbers. The original is in B minor; published tempo measurements vary (about 137–138 BPM for the recording, 105–130 BPM in piano arrangements). All three Classic levels are in the original B minor, from E2 to B4. In bar 15, the right-hand phrase is lowered by one octave to stay within C2–C5. Recommended PSS-A50 voice: 009 Nylon Guitar, for the song's guitar-driven ska and reggae feel.

There were 53 built-in songs after the Classic arrangement was added. Browser check: `node tests/verify-songs-shakira.mjs [url] [--shots DIR]`.

## Can't Remember to Forget You — Modern (Dec 30, 2026)

Second hand-written piano-pop arrangement by PassCool (24 bars, 4/4, both hands), in the original B minor key. It opens with a short hook, then plays a pre-chorus, chorus, middle section and final chorus, with syncopated melody and broken chords and octaves in the left hand. Recommended PSS-A50 voice: 002 Electric Piano 1. Listening reference only: Piano Go Life, piano tutorial, https://youtu.be/wwhVqpdQse0. Copyrighted music; personal non-commercial arrangement.

- #54 `shakira-cant-remember-moderne`: Moderne (Très facile) / Modern (Very Easy) — 116 BPM.
- #55 `shakira-cant-remember-moderne-facile`: Moderne (Facile) / Modern (Easy) — 128 BPM.
- #56 `shakira-cant-remember-moderne-intermediaire`: Moderne (Intermédiaire) / Modern (Intermediate) — 138 BPM.

Songs #51–53 are now titled Classique / Classic and keep their numbers. The artist remains on the credit line.

## Can't Remember to Forget You — Original (Dec 30, 2026)

Full-length video transcription of Piano Go Life's piano tutorial (https://youtu.be/wwhVqpdQse0), in the original B minor key at the video's tempo (138 BPM, 116 bars, 3 min 22 s, 2 503 notes: 670 RH, 1 833 LH). Placed in the new **Originale / Original** difficulty class (above Intermediate, explicit exception for this class only). Every note outside C2–C5 (526 RH notes) is octave-folded into C#2–B4, with 113 fold duplicates removed. Recommended PSS-A50 voice: 001 Grand Piano.

- #57 `shakira-cant-remember-originale`: Originale / Original — 138 BPM.

There are now 57 built-in songs.

## Eternia — Original (Dec 30, 2026)

Full piano solo arrangement by rmxmusicprojects of Masters of the Universe (2026) Eternia, music by Daniel Pemberton, transcribed from the supplied sheet at the written tempo (130 BPM, 103 bars, 3 min 10 s) in the original key, E minor. Placed in the Originale / Original class. Notes outside C2–C5 are octave-folded (501 notes); 243 duplicates created by the fold were removed. Credit: Arrangement : rmxmusicprojects / Arrangement: rmxmusicprojects. Recommended PSS-A50 voice: 028 Trumpet. Eternia #50 is unchanged.

- #58 eternia-originale: Originale / Original — 130 BPM.

There are now 58 built-in songs. Browser check: `node tests/verify-songs-shakira-moderne.mjs [url] [--shots DIR]`.

## Development & Verification

```bash
pnpm install
cd frontend && PAGES_BASE=/piano-hero-37-black/ pnpm build   # never build gh-pages without PAGES_BASE
# after the push to gh-pages: bash tests/verify-live-assets.sh
pnpm --filter frontend test -- --run
node tests/verify-black.mjs https://passcool17.github.io/piano-hero-37-black/
```

## Credits & License

- Built on [bach-to-basics](https://github.com/gigliof/bach-to-basics) (MIT License) and [Piano Hero 37](https://github.com/passcool17/bach-to-basics).
- Visual style inspired by [Kassia](https://www.youtube.com/@Kassiapiano/videos) (visual inspiration only; no copyrighted media or audio used).

## Recommended PSS-A50 settings

When a built-in song opens, a small panel **Recommended PSS-A50 settings** suggests a Yamaha PSS-A50 voice (number and name), the voice button, octave `00`, master volume `13`, arpeggio off, and Motion Effect off. **OK** (or Esc) closes the panel and starts the 3-2-1 countdown. **Don't show again** hides it on later song opens; Settings → Recommended PSS-A50 settings turns it back on. The panel is shown when a song opens, not on Replay.

Voice numbers and names come from the [PSS-A50 Owner's Manual](https://usa.yamaha.com/download/files/2090489), Voice List, page 14. An **Apply to keyboard** button sends Bank Select MSB (CC0), Bank Select LSB (CC32) and Program Change on MIDI channel 1, using the bank and program numbers from the Voice List (page 14; the list numbers programs 1–128, so the transmitted program is that number minus 1). Program Change receive must be on (Pon): hold [SHIFT], press the PROGRAM CHANGE key, then [+] (Owner's Manual page 12). The MIDI Implementation Chart (MIDI Reference page 4) lists Program Change 0–127 and Bank Select CC0/CC32 as recognized. MIDI Reference page 2 also says the voice played from the keyboard is maintained and does not change, so the real keyboard still has to confirm what the button changes. This was not tested on a physical PSS-A50.

## Online version (GitHub Pages) has no backend

Builds made with `PAGES_BASE` set (the GitHub Pages builds) define `VITE_STATIC_HOSTING=1`. In that mode the app never calls `/api`, because static hosting answers those requests with HTTP 405.

- MusicXML import: the notes and falling notes are made in the browser (alphaTab).
- MIDI import: the sheet music is drawn in the browser from the MIDI notes (plain grand staff).
- MusicXML export with Transpose on: the transposition is done in the browser.
- PDF or photo of sheet music, audio recordings (MP3, WAV...), ABC files, PDF export, MP3 export and automatic finger numbers need the server. They show a short message instead, for example "Importing a PDF or photo of sheet music isn't available in the online version. The built-in songs and MIDI / MusicXML files work." Use Export > Print to save the sheet as PDF, and Export > WAV audio instead of MP3.
- Error messages no longer start with "Error:".

Check: `node tests/verify-no-api-405.mjs <url>` (phone size, fresh profile, service workers allowed and blocked, `--portrait` for the PDF/photo path at 412x915). It fails on any non-GET request to the site, any 4xx/5xx response, a raw "Error:"/405 toast, or a console error.

## Storage

Black keeps its own local data: localStorage keys are prefixed `ph37b-`, and the IndexedDB database is `piano-hero-37-black`. It does not share records or settings with Piano Hero 37.

Share tags: one `og:image`, one `og:url`, and one `twitter:image`, all under `/piano-hero-37-black/`. The description mentions 58 songs.

## Song picker at launch

Every launch (first visit, reload, installed PWA) opens the **Songs** (**Chansons**) window. Choose a song to open it, or close the window to go to the normal play view. MIDI auto-select keeps running in the background.

Check: `node tests/verify-start-song-picker.mjs <url> [--shots DIR]`

## Sheet music credits

The sheet shows the composer and, when the MusicXML names one, the arranger as "Arrangement : …" in French or "Arrangement: …" in English. Eternia (piano solo): Daniel Pemberton, arrangement by rmxmusicprojects.
Check: node tests/verify-sheet-credits.mjs <url> [--shots DIR] (1340x800 French, 1366x768 English). The no-API test closes the launch song picker before importing files.

## Saved built-in songs

When a built-in song changes, its unmodified copy in the device library is updated automatically. Copies with the player's edits (fingering, annotations or a custom title) are kept under the label "(old version)" / « (ancienne version) ».

Check: `node tests/verify-draw-calls.mjs <url> all` counts WebGL draw calls during the dense passage of song #57 at 1340×800 and 1920×1080 (maximum 100 per frame).

Check: `node tests/verify-adaptive-spores.mjs <url> [1340x800|1920x1080]` verifies reduced spores in #57 and unchanged spore emission in sparse songs #50–53.

## Per-song tuning

Songs #51–56 (Can't Remember to Forget You — Classic and Modern) and #58 (Eternia — Original) play at **A = 440 Hz**. All other songs, including #57 (Can't Remember to Forget You — Original) and #50 (Eternia — piano solo), play at **A = 432 Hz**. Each song card shows its tuning, and the PSS-A50 recommendation panel and Settings show the matching value for **Function → Tuning**. Set `tuningA: 440` on a song in `frontend/src/songs/builtinSongs.ts` to change it.

## Service worker updates (2026-12-31)

The service worker is now frontend/src/sw.ts (vite-plugin-pwa injectManifest). It keeps the Workbox precache format.

- Navigations are network-first (HTTP cache bypassed). A cached index.html is only used if the bundles it references belong to the current build.
- If a new service worker would precache an index.html from another build (stale CDN copy), it tries a cache-busted fetch. If that is still stale, the install fails and the previous consistent service worker stays in control, so the page is never blank.
- The page checks for updates on load and when it becomes visible again.
- When a new service worker takes over, the page reloads once automatically. If a song is playing or counting down, it waits until the song stops or pauses, and shows a small toast « Nouvelle version — Recharger » / "New version — Reload".
- Pages still on the previous service worker are reloaded once by the new service worker when it activates.
- Piano samples are kept in a runtime cache (piano-samples) for offline play. Songs stay precached.

Check: node tests/verify-sw-update.mjs <fromDir> <toDir> [--saved] [--library] [--stale-index] [--shots DIR] [--label NAME]

