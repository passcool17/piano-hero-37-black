# GAME.md — Piano Hero 37 Black

## Concept

Pure-black, luminous crystal falling-notes piano game for 37-key keyboards (C2–C5, tuned to A = 432 Hz), built for Pascal Coulombe (PassCool_17) on Samsung Galaxy S20 FE (412×915 portrait / 915×412 landscape, DPR 2.625), Galaxy Tab A11+, and Yamaha PSS-A50 MIDI keyboard.

Visually inspired by Kassia piano videos (inspiration only): glowing crystal falling notes with smoky shimmer trails, bright light bloom and sparks on key impact, luminous horizontal light rail, lit pressed keys, and 3 rotating themes with clear left-hand vs right-hand colour distinction.

## Controls

- **MIDI keyboard:** 37 keys C2–C5 (Web MIDI auto-select).
- **Touch:** on-screen 37-key keyboard with colour-coded note stickers.
- **Desktop keyboard (optional):** Z–M / Q–I rows, Spacebar to play/pause.
- **UI:** Song picker, Play/Demo mode toggle, 3-2-1-Go countdown, FR/EN switcher, Settings.

## Current State (2026-12-30)

- Separate public GitHub repo `passcool17/piano-hero-37-black`, published on GitHub Pages at `https://passcool17.github.io/piano-hero-37-black/`.
- Pure `#000000` play screen; all weather, geolocation, and time-of-day sky code, UI, and network requests removed.
- 3 rotating themes on each new song: **Gold & Ember** (_Or & Braise_), **Prism** (_Prisme_), **Cyan & Violet**, all maintaining strong LH vs RH contrast.
- Includes all Piano Hero 37 songs (including Carol of the Bells and The Lord of the Rings — The Shire in 3 levels), 3-2-1-Go countdown, scoring, 432 Hz tuning, crisp falling-note letters, and PWA manifest (`Piano Hero 37 Black`, scope `/piano-hero-37-black/`).
- Pooled/capped additive particle sprites (max 320), auto-lightening on slow frames, and strict `prefers-reduced-motion` (0 particles/trails).

## Resources & Licences

- Base engine & UI: React 19, PixiJS 8, Tone.js, smplr, AlphaTab, Vite 8, `vite-plugin-pwa` (MIT / respective OSS licences; forked from `gigliof/bach-to-basics`, MIT).
- Built-in songs: public-domain / traditional arrangements and personal simplified arrangements (e.g. Howard Shore — The Shire, personal non-commercial arrangement).
- Visual inspiration: Kassia (`https://www.youtube.com/@Kassiapiano/videos`) — visual inspiration only; all shaders/graphics/particles are original procedural PixiJS code.
- OG/Twitter preview image (`frontend/public/og-image.png`): captured from live gameplay.

## Next Ideas

- Optional manual theme picker pill (tap the theme badge to preview or lock a theme).
- Subtle combo-reactive light rail intensity boost at x3 / x4 multiplier.
- Real-device 60 fps check on Samsung Galaxy S20 FE and Yamaha PSS-A50 MIDI latency check.
