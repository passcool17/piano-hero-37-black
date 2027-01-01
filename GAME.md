# GAME.md — Piano Hero 37 Black

## Concept

Pure-black, luminous crystal falling-notes piano game for 37-key keyboards (C2–C5, tuned to A = 432 Hz by default, 440 Hz for some songs), built for Pascal Coulombe (PassCool_17) on Samsung Galaxy S20 FE (412×915 portrait / 915×412 landscape, DPR 2.625), Galaxy Tab A11+, and Yamaha PSS-A50 MIDI keyboard.

Visually inspired by Kassia piano videos (inspiration only): glowing crystal falling notes with smoky shimmer trails, bright light bloom and sparks on key impact, luminous horizontal light rail, lit pressed keys, and 3 rotating themes with clear left-hand vs right-hand colour distinction.

## Controls

- **MIDI keyboard:** 37 keys C2–C5 (Web MIDI auto-select).
- **Touch:** on-screen 37-key keyboard with colour-coded note stickers.
- **Desktop keyboard (optional):** Z–M / Q–I rows, Spacebar to play/pause.
- **UI:** Song picker, Play/Demo mode toggle, 3-2-1-Go countdown, FR/EN switcher, Settings.

## Current State (2026-12-30)

- QA PASS sous réserve on 5c4adfc. The subsequent change puts smoke and spores behind notes and raises smoke alpha from 0.105 to 0.14; this change has not been tested by QA.
- Smoke remains faint on the tablet tier: isolated single-hit peak luminance at 2.5 s is 13.85 at alpha 0.161 (11.92 at alpha 0.14).

- Separate public GitHub repo `passcool17/piano-hero-37-black`, published on GitHub Pages at `https://passcool17.github.io/piano-hero-37-black/`.
- Pure `#000000` play screen; all weather, geolocation, and time-of-day sky code, UI, and network requests removed.
- 3 rotating themes on each new song: **Gold & Ember** (_Or & Braise_), **Prism** (_Prisme_), **Cyan & Violet**, all maintaining strong LH vs RH contrast.
- Includes all Piano Hero 37 songs (including Carol of the Bells and The Lord of the Rings — The Shire in 3 levels), 3-2-1-Go countdown, scoring, per-song 432/440 Hz tuning, crisp falling-note letters, and PWA manifest (`Piano Hero 37 Black`, scope `/piano-hero-37-black/`).
- Pooled/capped additive particle sprites (max 320), auto-lightening on slow frames, and strict `prefers-reduced-motion` (0 particles/trails).

- #50 Eternia (piano solo), `eternia-piano-solo`: intermediate, 21 bars from page 1, 104 BPM (sheet 130). Existing Eternia #1 unchanged.

- #51–53 Can't Remember to Forget You — Classique / Classic, `shakira-cant-remember`, `-facile`, `-intermediaire`: very easy, easy, intermediate; 20 bars, 100 / 112 / 124 BPM; original key B minor; E2–B4; right hand lowered one octave in bar 15; PSS-A50 009 Nylon Guitar.

- #54–56 Can't Remember to Forget You — Moderne / Modern, `shakira-cant-remember-moderne`, `-facile`, `-intermediaire`: very easy, easy, intermediate; 24 bars, 116 / 128 / 138 BPM; original key B minor; PSS-A50 002 Electric Piano 1.

- #57 Can't Remember to Forget You — Originale / Original, `shakira-cant-remember-originale`: new `original` difficulty class (above intermediate, explicit exception); 116 bars, 138 BPM, 2 503 notes (670 RH, 1 833 LH), 3 min 22 s; original key B minor; C#2–B4 (526 RH notes octave-folded, 113 duplicates removed); PSS-A50 001 Grand Piano.

- #58 Eternia — Originale / Original, eternia-originale: Originale class (allowAboveIntermediate); full piano solo by rmxmusicprojects, 103 bars, 130 BPM, 3 min 10 s; original key E minor (one sharp); 1 566 notes after tie merge and fold (949 RH, 617 LH); 501 notes octave-folded into C2–C5, 243 fold duplicates removed, plus 4 written unisons removed; PSS-A50 028 Trumpet. Eternia #50 unchanged. Video https://youtu.be/iYIfiNYiRUU not checked.

- Per-song tuning (`tuningA` in `frontend/src/songs/builtinSongs.ts`, default 432 Hz): #51–56 (Shakira Classique and Moderne) and #58 (Eternia — Originale) play at A4 = 440 Hz. All other songs, including #57 Shakira Originale and #50 Eternia (piano solo), stay at A4 = 432 Hz. The keys are unchanged. Song cards show the tuning, and the PSS-A50 panel and Settings tell the player to use Function → Tuning → 440.0 or 432.0 Hz; octave recommendation remains 00.

- Saved built-in songs remember their song id and the content hash of their MIDI and sheet music. When either file changes, unmodified auto-saved copies are updated in the same library card, and restoring the last song opens the new version. Edited copies are kept and labelled "(old version)" / « (ancienne version) ». Test: frontend/src/**tests**/BuiltinLibraryUpdate.test.ts.

## Resources & Licences

- Can't Remember to Forget You — Originale / Original: Transcription : PassCool, d'après Piano Go Life / Transcription: PassCool, after Piano Go Life. Source tutorial: https://youtu.be/wwhVqpdQse0. Copyrighted music; personal non-commercial transcription.

- Can't Remember to Forget You — Moderne / Modern: Arrangement : PassCool / Arrangement: PassCool. Listening reference only: Piano Go Life, piano tutorial, https://youtu.be/wwhVqpdQse0. Copyrighted music; personal non-commercial arrangement.

- Shakira ft. Rihanna — Can't Remember to Forget You: Arrangement : PassCool / Arrangement: PassCool. Listening reference only: Peter PlutaX, Synthesia tutorial, https://youtu.be/6laH4p0ihZQ. Copyrighted music; simplified hand-written arrangement for this personal game.

- Eternia — Originale / Original: Arrangement : rmxmusicprojects / Arrangement: rmxmusicprojects. Music by Daniel Pemberton. Source sheet: Eternia-piano-solo-rmxmusicprojects.pdf. Copyrighted music; personal non-commercial transcription of the full piano solo.

- Eternia (piano solo): Masters of the Universe (2026), music by Daniel Pemberton, piano solo arrangement by rmxmusicprojects (PDF supplied by Pascal). Copyrighted music; simplified for this personal game.

- Base engine & UI: React 19, PixiJS 8, Tone.js, smplr, AlphaTab, Vite 8, `vite-plugin-pwa` (MIT / respective OSS licences; forked from `gigliof/bach-to-basics`, MIT).
- Built-in songs: public-domain / traditional arrangements and personal simplified arrangements (e.g. Howard Shore — The Shire, personal non-commercial arrangement).
- Visual inspiration: Kassia (`https://www.youtube.com/@Kassiapiano/videos`) — visual inspiration only; all shaders/graphics/particles are original procedural PixiJS code.
- OG/Twitter preview image (`frontend/public/og-image.png`): captured from live gameplay.

## Next Ideas

- Optional manual theme picker pill (tap the theme badge to preview or lock a theme).
- Subtle combo-reactive light rail intensity boost at x3 / x4 multiplier.
- Real-device 60 fps check on Samsung Galaxy S20 FE and Yamaha PSS-A50 MIDI latency check.

## Recommended PSS-A50 settings (2026-12-30)

When a song opens, before the countdown, a panel recommends PSS-A50 settings for that song's mood. OK or Esc closes it and starts the countdown. “Ne plus afficher” / “Don't show again” is saved under `ph37b-pss-recommend` (separate from the original game's `b2b-settings`). Settings can turn the panel back on. It appears on song open, not on Replay.

Sources (official Yamaha downloads):

- Owner's Manual, English: https://usa.yamaha.com/download/files/2090489
  - p.8: octave default `00` (range -04 to 04); master volume range 00–15, default 13.
  - p.9: Voice buttons; press [ARPEGGIO] to turn arpeggio off (`AoF`).
  - p.10: Motion Effect applies while [MOTION EFFECT] is held.
  - p.14: Voice List — 001 Grand Piano, 002 Electric Piano 1, 005 Drawbar Organ, 007 Accordion, 009 Nylon Guitar, 018 Strings, 022 Orchestral Harp, 025 Flute, 028 Trumpet, 037 Warm Pad, 041 Vibraphone, 042 Marimba, with category buttons.
- MIDI Reference: https://usa.yamaha.com/download/files/2090500
  - p.2: Program Change can be received, “However, the Voice as played from the keyboard is maintained and does not change.”
  - p.3: by default incoming data does not affect the panel voices.
  - p.4: MIDI Implementation Chart, Program Change Recognized = o (0–127).
- **Appliquer au clavier** sends CC0 + CC32 + Program Change on channel 1 to the connected PSS-A50 output. Bank MSB/LSB and list program numbers come from the Voice List, p.14. Transmitted program = list number − 1 (p.14 note).
- Program Change receive on/off: Owner's Manual p.12, hold [SHIFT] and press the PROGRAM CHANGE key, then [+]/[-] for Pon/PoF.
- MIDI Reference p.4: Bank Select 0,32 Recognized = o; Program Change Recognized = o 0–127.
- Caveat, MIDI Reference p.2: received program change can be enabled, “However, the Voice as played from the keyboard is maintained and does not change.” p.3: by default incoming data does not affect the panel voices. Not tested on the real keyboard.

Per-song moods are in `frontend/src/utils/pssRecommendations.ts` for all 49 built-in songs. Unknown songs default to 001 Grand Piano.

## Gemstone notes (2026-12-30)

Pascal asked for notes shaped like illuminated gemstones, bursting into smoke and spore-like particles that stay suspended. Falling notes are pre-rendered emerald-cut gems (chamfered corners, stepped facets, flat central table, bright rim, inner glow), cached by colour and variant. Length still follows duration and the gem stays aligned to its key. LH/RH theme colours stay distinct.

On a played hit, or in Démo, the gem stays while it sounds and is clipped into the keyboard line. A small spore and smoke trickle continues while it is held. A smoke puff and swirling spores appear at impact and again at the end of the note. Both last 4.8–5.5 seconds of real time and fade during their final second. If the key is released early in play mode, the remaining gem dims to alpha 0.28 and does not burst. Missed notes fade to alpha 0.28. Reduced motion: no spores or smoke, static gems.

Particle cap is 2000 on high quality and 520 on the tablet tier.

The PSS-A50 output match accepts the keyboard name “Digital Keyboard” (input often “Digital Keyboard MIDI 1”), not only “PSS-A50”. The long Program Change note is behind **Détails**.

QA follow-ups: duplicate Open Graph tags removed; portrait settings gear kept inside 412 px; storage namespace separated from the original game.

## Song picker at launch

Every launch opens the Songs window (start song picker). Closing it returns to the play view. Check: `tests/verify-start-song-picker.mjs`.

## Sheet credits and sharing (2026-12-30)

Sheet music names the composer and labels the arranger in French or English. Share descriptions give the current number of built-in songs (frontend/src/**tests**/ShareDescription.test.ts). Target screens: desktop and 11-inch tablet in landscape, tested at 1340x800 and 1366x768.

## Emerald cut, smoke and spores (2026-12-30)

Pascal asked for smoke and a mushroom-spore cloud that hangs about 5 seconds, then said the pointed hex gems were too sharp. Notes are emerald-cut: rectangle with chamfered corners, stepped facet rings, flat table. Long notes use the same cut drawn at their aspect, so corners stay the same size. The circular hit bloom and ring are removed; a hit makes a smoke puff. Spores swirl and drift farther, and stay about 5 seconds.

Targets are tablet landscape (~1340x800) and desktop, not phone. Quality tier: high, or tablet when the smoothed frame time stays above 20 ms. Tablet uses fewer spores and smoke sprites.

White-key note tiles use the key grey #808b98. Letters use their original vivid colours with a 2 px black outline (#000000), which gives 6.06:1 contrast against the tile.

## Five-second smoke and spores (2026-12-30)

Smoke and spores age and move according to real elapsed time. In dense passages, new bursts emit fewer particles so existing smoke and spores keep their full lifetime. If the cap is exceeded, short-lived sparks and fragments are removed first; any further thinning is spread across old and new clouds. tests/verify-crystals.mjs tracks one hit after four seconds of playback and checks that its spores and smoke remain visible at 4.8 seconds and are gone by 5.8 seconds.

Compared with 0cb3d8e, spores rise at half the speed and spread 50% farther sideways, while retaining their swirl.

## Wider, softer smoke (2026-12-30)

Compared with 0192cea, smoke puffs, their initial offsets and their velocities are twice as large horizontally and vertically. Smoke sprite alpha is halved from 0.42 to 0.21 and the texture gradient is softer. High quality emits 8–10 puffs per burst; tablet still emits 2. Lifetime and spores are unchanged.

## Smoke accumulation limit (2026-12-30)

Smoke sprite alpha is 0.105 in every tier, with normal blending. Live smoke is capped at 32 puffs globally and 10 per lane on high quality, and 12 globally and 4 per lane on tablet. Repeated hits add fewer puffs; subsequent bursts add 2 on high and 1 on tablet. New puffs become fainter when local density exceeds 4. Existing puffs keep their full lifetime. Run: node tests/verify-dense-smoke.mjs <url> "" all
Initial bursts emit 6–8 puffs on high quality and 2 on tablet. Smoke uses a 32 × 32 texture, and smoke sprites with alpha below 0.01 are not drawn.
On tablet, held-note trickles emit only spores; smoke comes from the initial and final bursts.

## Particles behind notes (2026-12-30)

Smoke and spore layers render above the background and grid, and below the falling-note layer. Smoke sprite alpha is 0.14 in every tier (previously 0.105). Caps, size, motion and lifetime are unchanged.
Run: node tests/verify-particles-behind.mjs <url> [screenshot.png] [tablet|high]

## Smoke opacity adjustment (2026-12-30)

Smoke sprite alpha is 0.161 in every tier (previously 0.14). Smoke and spores remain behind the notes; all other particle settings are unchanged. The dense-smoke check allows up to 7% of the screen above luminance 30 (previously 5%) and keeps the peak limit of 80.

## Batched note rendering (2026-12-30)

Additive sparkles and leading-edge flashes are drawn together after the crystal notes, and note letters are drawn together above them. This avoids switching blend modes for every note in dense songs such as #57. Notes clipped at the strike line keep their original masks. Short notes use at least 12 px letters when the width allows, and normally sized short notes under 12 px high use 15 px instead of 13 px.

Draw-call check (maximum 100 per frame, #57 from 2:41 to 3:01): `node tests/verify-draw-calls.mjs <url> all`

## Adaptive spores (2026-12-30)

In both quality tiers, spore emission and the spore cap scale smoothly with density. The density is the greater of two smoothstep ramps: visible notes from 36 to 60, and initial note hits per second (averaged over the last 2 seconds) from 10 to 16. From the low threshold to the high threshold, the spawn multiplier goes from 1 to 0.5, the tablet spore cap from 520 to 260, and the high-quality spore cap from 2000 to 1000. Existing spores finish their normal lifetime when the cap decreases. Sparse songs #50–53 remain unchanged. Smoke settings are unchanged.

Check: `node tests/verify-adaptive-spores.mjs <url> [1340x800|1920x1080]`

## Song picker band (2026-12-31)

In the Chansons / Songs modal, the sticky filter and stars band sticks to the top of the list and has an opaque background covering the full width, so song cards scroll underneath it.
Check: node tests/verify-picker-band.mjs <url> --shots DIR --prefix after

## Service worker updates (2026-12-31)

The service worker is now frontend/src/sw.ts (vite-plugin-pwa injectManifest). It keeps the Workbox precache format.

- Navigations are network-first (HTTP cache bypassed). A cached index.html is only used if the bundles it references belong to the current build.
- If a new service worker would precache an index.html from another build (stale CDN copy), it tries a cache-busted fetch. If that is still stale, the install fails and the previous consistent service worker stays in control, so the page is never blank.
- The page checks for updates on load and when it becomes visible again.
- When a new service worker takes over, the page reloads once automatically. If a song is playing or counting down, it waits until the song stops or pauses, and shows a small toast « Nouvelle version — Recharger » / "New version — Reload".
- Pages still on the previous service worker are reloaded once by the new service worker when it activates.
- Piano samples are kept in a runtime cache (piano-samples) for offline play. Songs stay precached.

Check: node tests/verify-sw-update.mjs <fromDir> <toDir> [--saved] [--library] [--stale-index] [--shots DIR] [--label NAME]

## Keep screen on (2026-12-31)

While the game page is visible (song select, play and pause), the Screen Wake Lock API keeps the screen from sleeping. The lock is released when the page is hidden and requested again when it becomes visible or when the system drops it. Settings → Interface → « Garder l'écran allumé » / "Keep screen on" is on by default and saved in localStorage as ph37b-keep-screen-on. Browsers without the API, and denied requests, are silently ignored.

Check: node tests/verify-wakelock.mjs <url> [--shots DIR] [--real-only|--live]

## Fixed countdown (2026-12-31)

The countdown 3, 2, 1 shows each number for a fixed 2 seconds (6 seconds in total), with a soft click on each number, whatever the song tempo or playback speed. The song starts right after "1". This applies to Play, Demo, Replay, restarting a paused countdown, sections and section loops. Resuming after a pause in the middle of a song still continues without a countdown. The look and reduced-motion support are unchanged.

Check: node tests/verify-fixed-countdown.mjs <url> [--shots DIR] [--prefix NAME]

## Notes fall from the top (2026-12-31)
During the countdown, the notes already fall on a visual clock that runs before the start of the song, so the first notes enter from the very top of the highway and the first note lands on its beat. This applies to Play, Demo, Replay, sections and loops. If the fall takes longer than the countdown (slow playback speeds or a long view window), the notes start falling before "3"; the countdown itself stays at 2 seconds per number.

Check: `node tests/verify-notes-from-top.mjs <url> [--shots DIR] [--prefix NAME] [--quick]`

## Song list and hand choice (2026-12-31)
The « Plus de chansons » / "More songs" hint was removed from the song list.
A large three-way choice « Main gauche / Deux mains / Main droite » (Left hand / Both hands / Right hand) is shown in the header of the song list, on the home screen, and in a panel above the keyboard before a song starts and while it is paused, and in the PSS-A50 recommended settings window before the countdown. It disappears during playback and the countdown. The choice is saved separately for Pascal and Camille (ph37b-hands, ph37b-hands:camille) and stays in sync with the existing hand controls and the saved setting.

Check: node tests/verify-hands-hint.mjs <url> [--shots DIR] [--prefix NAME]

## Compact hand choice in the bottom bar (2026-12-31)

Before playing and while paused, the hand choice is a compact pill in the middle of the bottom control bar, to the left of Play/Demo. Each of the three labeled buttons is at least 44 px tall and changes the hands in one tap. In full-screen mode it appears below the keyboard. The larger choices in the song list and on the home screen are unchanged.

Check: node tests/verify-hands-panel.mjs <url> [--shots DIR] [--prefix NAME]

## PSS-A50 tuning setting layout (2026-12-31)

The « Accordage PSS-A50 » / "PSS-A50 tuning" value is shown below its label and description. Settings switches keep their touch areas inside their rows, and the hand-volume labels have room for longer French words.

Check: node tests/verify-settings-layout.mjs <url> [--shots DIR] [--prefix NAME]
