#!/usr/bin/env node
// Piano Hero 37 - Can't Remember to Forget You.
//   node tests/verify-songs-eternia-solo.mjs [url] [--shots DIR] [--only 1340x800-fr] [--song shakira-cant-remember-moderne-intermediaire] [--full]
import { createRequire } from "node:module";
import { existsSync, mkdirSync, writeSync } from "node:fs";
import { waitForCountdown } from "./countdown-sync.mjs";

const require = createRequire(import.meta.url);
let chromium;
for (const c of [process.env.PLAYWRIGHT_MODULE, "playwright-core", "/workspace/stage-live/node_modules/playwright-core/index.js"].filter(Boolean)) {
  try {
    const mod = require(c);
    chromium = mod.chromium ?? mod.default?.chromium;
    if (chromium) break;
  } catch { /* try next */ }
}
if (!chromium) throw new Error("Playwright not found");

let Midi;
for (const c of [
  new URL("../frontend/package.json", import.meta.url),
  new URL("../node_modules/", import.meta.url),
]) {
  try {
    if (existsSync(c)) Midi = createRequire(c)("@tonejs/midi").Midi;
    if (Midi) break;
  } catch { /* try next */ }
}
if (!Midi) {
  const fallback = "/workspace/games/bach-to-basics/node_modules/.pnpm/@tonejs+midi@2.0.28/node_modules/@tonejs/midi/build/Midi.js";
  Midi = require(fallback).Midi;
}

const args = process.argv.slice(2);
const option = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : null;
};
const shotsDir = option("--shots");
const only = option("--only");
const onlySong = option("--song");
const url = args.find((a, i) => !a.startsWith("--") && !["--shots", "--only", "--song"].includes(args[i - 1])) || "http://localhost:18971/piano-hero-37-black/";
const base = url.endsWith("/") ? url : url + "/";
if (shotsDir) mkdirSync(shotsDir, { recursive: true });

let passed = 0, failed = 0;
function check(name, ok, detail = "") {
  if (ok) passed++; else failed++;
  writeSync(1, (ok ? "PASS " : "FAIL ") + name + (detail ? " — " + detail : "") + "\n");
}

const SONGS = [
  ["shakira-cant-remember", 51],
  ["shakira-cant-remember-facile", 52],
  ["shakira-cant-remember-intermediaire", 53],
  ["shakira-cant-remember-moderne", 54],
  ["shakira-cant-remember-moderne-facile", 55],
  ["shakira-cant-remember-moderne-intermediaire", 56],
].map(([id, order], i) => {
  const title = (lang) => "Can't Remember to Forget You — " +
    (i < 3 ? (lang === "fr" ? "Classique" : "Classic") : (lang === "fr" ? "Moderne" : "Modern")) +
    " (" + (lang === "fr" ? ["Très facile", "Facile", "Intermédiaire"] : ["Very Easy", "Easy", "Intermediate"])[i % 3] + ")";
  return [id, { fr: title("fr"), en: title("en") }, order];
});
const full = args.includes("--full");
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome",
  args: ["--no-sandbox", "--autoplay-policy=no-user-gesture-required"],
});
const guard = setTimeout(() => { writeSync(1, "FAIL global timeout\n"); process.exit(1); }, 170000);

try {
  for (const [wi, vp] of [[1340, 800], [1920, 1080]].entries()) {
    for (const lang of full && only ? [only.split("-")[1]] : ["fr", "en"]) {
      const tag = vp.join("x") + "-" + lang;
      if (only && only !== tag) continue;
      if (!only && !args.includes("--all") && !((wi === 0 && lang === "fr") || (wi === 1 && lang === "en"))) continue;
      for (const [si, [id, suffix, order]] of SONGS.entries()) {
        if (onlySong && onlySong !== id) continue;
        if (!only && !onlySong && !args.includes("--all") && wi === 1 && si !== 5) continue;
        const s = { id };
        const title = suffix[lang];
        const capture = si === 5 || (onlySong === id);
        const ctx = await browser.newContext({ viewport: { width: vp[0], height: vp[1] }, serviceWorkers: "block" });
        await ctx.addInitScript(() => {
          const original = Map.prototype.set;
          Map.prototype.set = function (key, value) {
            if (key === "transport:tick" && Array.isArray(value)) window.__lotrTicks = this;
            return original.call(this, key, value);
          };
        });
        const page = await ctx.newPage();
        page.setDefaultTimeout(10000);
        const errors = [];
        page.on("console", (m) => { if (m.type() === "error") errors.push("console: " + m.text()); });
        page.on("pageerror", (e) => errors.push("pageerror: " + String(e.message)));
        page.on("response", (r) => { if (r.status() >= 400) errors.push("HTTP " + r.status() + " " + r.url()); });
        try {
          await page.goto(base + "?lang=" + lang, { waitUntil: "load" });
          const picker = page.locator('[data-testid="start-song-picker"]');
          await picker.waitFor({ state: "visible" });
          await page.waitForTimeout(700);
          const cards = [];
          for (const [sid] of SONGS) {
            cards.push(await picker.locator('[data-song-id="' + sid + '"]').first().evaluate((b) => b.textContent.replace(/\s+/g, " ").trim()).catch(() => ""));
          }
          if (si === 0 || capture || onlySong) {
            SONGS.forEach(([sid, suf], i) => check(tag + ": picker " + sid,
              cards[i].includes(suf[lang]) && cards[i].includes((51 + i) + " · Shakira & Rihanna"), cards[i] || "missing"));
          }
          const card = picker.locator('[data-song-id="' + id + '"]').first();
          await card.scrollIntoViewIfNeeded();
          if (shotsDir && capture) {
            // Show all three consecutive levels when they fit.
            await picker.locator('[data-song-id="shakira-cant-remember-moderne-intermediaire"]').first().evaluate((b) => b.scrollIntoView({ block: "end" }));
            await page.waitForTimeout(400);
            await page.screenshot({ path: shotsDir + "/picker-" + tag + ".png" });
          }
          if (shotsDir && capture) {
            const visible = await picker.evaluate((el) => {
              const box = el.getBoundingClientRect();
              return [...el.querySelectorAll('[data-song-id^="shakira-cant-remember"]')].map((c) => {
                const r = c.getBoundingClientRect();
                return r.top >= box.top && r.bottom <= box.bottom && r.left >= box.left && r.right <= box.right;
              });
            });
            check(tag + ": picker screenshot contains all six songs", visible.length === 6 && visible.every(Boolean), visible.join(","));
          }
          await card.scrollIntoViewIfNeeded();
          await card.click();
          const pss = page.locator('[data-testid="pss-recommend"]');
          await pss.waitFor({ state: "visible" });
          const pssText = (await pss.innerText()).replace(/\s+/g, " ");
          const voice = si < 3 ? "Nylon Guitar" : "Electric Piano 1";
          check(tag + ": " + id + " recommends " + voice, pssText.includes(voice), voice);
          const shown = (await page.locator("body").innerText()).replace(/\s+/g, " ");
          const top = await page.locator('[data-testid="song-menu-button"]').evaluate((el) => {
            const range = document.createRange();
            range.selectNodeContents(el);
            const r = el.getBoundingClientRect();
            const lines = new Set([...range.getClientRects()].filter((x) => x.width > 0).map((x) => Math.round(x.top))).size;
            return { text: el.textContent, height: r.height, width: r.width, lines };
          });
          check(tag + ": " + id + " opens with its title in a two-line switcher",
            top.text.includes(order + ". " + title) && top.lines <= 2, JSON.stringify(top));

          const res = await fetch(base + "songs/" + id + ".mid");
          const m = new Midi(Buffer.from(await res.arrayBuffer()));
          const all = m.tracks.flatMap((t) => t.notes);
          const notes = all.map((n) => ({ midi: n.midi, t: n.time })).sort((a, b) => a.t - b.t);
          const duration = Math.max(...all.map((n) => n.time + n.duration));
          await page.evaluate(({ notes, duration }) => {
            const el = document.querySelector("[data-piano-keyboard]");
            const canvas = el.querySelector("canvas");
            const press = (midi, down, pid) => {
              const kb = el.getBoundingClientRect();
              const st = JSON.parse(el.getAttribute("data-stickers") || "null");
              const k = st?.keys?.find((q) => q.midi === midi);
              if (!k) return false;
              const x = kb.x + k.key.x + k.key.w / 2;
              const y = k.label.includes("#") ? kb.y + 8 : kb.y + kb.height - 6;
              canvas.dispatchEvent(new PointerEvent(down ? "pointerdown" : "pointerup", {
                bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y,
                pointerId: pid, pointerType: "mouse", isPrimary: pid === 1, button: 0, buttons: down ? 1 : 0,
              }));
              return true;
            };
            // Game clock: transport ticks, with the progress bar as a fallback.
            const clock = () => {
              const slider = document.querySelector('[role="slider"][aria-label="Playback position"]') || document.querySelector('[role="slider"]');
              const fill = slider ? [...slider.querySelectorAll("div")].find((d) => /%$/.test(d.style.width) && d.className.includes("absolute")) : null;
              const pct = fill ? parseFloat(fill.style.width) : NaN;
              return Number.isFinite(pct) ? (pct / 100) * duration : 0;
            };
            window.__songTaps = 0;
            window.__songClockMax = 0;
            window.__countdownPhases = [];
            window.__countdownTaps = 0;
            let i = 0;
            let go = false;
            let active = true;
            const ticks = window.__lotrTicks?.get("transport:tick");
            const phaseNow = () => document.querySelector("[data-testid=song-countdown]")?.getAttribute("data-phase") ?? null;
            const recordPhase = () => {
              const phase = phaseNow();
              if (phase && window.__countdownPhases[window.__countdownPhases.length - 1] !== phase)
                window.__countdownPhases.push(phase);
              // If a slow frame skipped the short "Go!" display, a removed countdown also means it ended.
              if (phase === "go" || (!phase && window.__countdownPhases.length > 0)) go = true;
            };
            let latest = 0;
            const tick = () => {
              if (!active) return;
              recordPhase();
              // Do not send any note before the countdown reaches "go".
              if (!go) return;
              const now = ticks ? latest : clock();
              window.__songClockMax = Math.max(window.__songClockMax, now);
              if (now <= 0) return;
              while (i < notes.length && notes[i].t <= now) {
                const t = notes[i].t;
                const group = [];
                while (i < notes.length && Math.abs(notes[i].t - t) < 0.02) group.push(notes[i++].midi);
                const phase = phaseNow();
                if (phase && phase !== "go") window.__countdownTaps++;
                group.forEach((m, gi) => { if (press(m, true, gi + 1)) window.__songTaps++; });
                setTimeout(() => group.forEach((m, gi) => press(m, false, gi + 1)), 30);
              }
              if (i >= notes.length) cleanup();
            };
            const onTick = ({ seconds }) => {
              latest = seconds;
              tick();
            };
            const observer = new MutationObserver(() => {
              recordPhase();
              if (!ticks) tick();
            });
            const cleanup = () => {
              observer.disconnect();
              if (ticks) {
                const at = ticks.indexOf(onTick);
                if (at >= 0) ticks.splice(at, 1);
              }
              active = false;
            };
            window.__lotrCleanup?.();
            window.__lotrCleanup = cleanup;
            if (ticks) ticks.unshift(onTick);
            observer.observe(document.body, {
              subtree: true,
              attributes: true,
              attributeFilter: ["style", "data-phase"],
              childList: true,
            });
            // In Black, OK on the PSS-A50 recommendation panel starts the countdown.
            const pssOk = document.querySelector('[data-testid="pss-recommend-ok"]');
            if (pssOk) {
              pssOk.click();
            } else {
              const play = [...document.querySelectorAll("button.t-btn.primary")].find((b) => /^(Lecture|Play)$/.test(b.getAttribute("aria-label") || ""));
              play.click();
            }
          }, { notes, duration });

          await waitForCountdown(page, 15000).catch(() => {});
          await page.evaluate((capture) => { window.__shotAt = capture ? 17.6 : 3.2; }, capture && !!shotsDir);
          const started = Date.now();
          if (full) {
            while (Date.now() - started < (duration + 15) * 1000) {
              if (await page.locator("[data-testid=hero-results]").count()) break;
              await page.waitForTimeout(250);
            }
          } else {
            while (Date.now() - started < 24000) {
              if (await page.evaluate(() => window.__songClockMax >= (window.__shotAt ?? 3.2))) break;
              await page.waitForTimeout(200);
            }
          }
          if (shotsDir && capture) await page.screenshot({ path: shotsDir + "/playing-" + tag + ".png" });
          const tally = await page.evaluate(() => ({
            open: !!document.querySelector("[data-testid=hero-results]"),
            accuracy: document.querySelector("[data-testid=victory-accuracy]")?.textContent ?? null,
            taps: window.__songTaps ?? 0,
            clock: window.__songClockMax ?? 0,
            phases: window.__countdownPhases ?? [],
            countdownTaps: window.__countdownTaps ?? 0,
          }));
          check(tag + ": " + id + " countdown and playback",
            tally.taps > 0 && tally.countdownTaps === 0 && tally.phases.some((p) => ["3", "2", "1"].includes(p)),
            JSON.stringify(tally));
          if (full) {
            const acc = Number(String(tally.accuracy ?? "").replace(/[^0-9]/g, ""));
            check(tag + ": " + id + " full play accuracy >= 80%", tally.open && acc >= 80, String(tally.accuracy));
          }
          check(tag + ": " + id + " no console errors", errors.length === 0, errors.join(" | "));
        } catch (e) {
          check(tag + ": " + id, false, String(e));
          if (shotsDir) await page.screenshot({ path: shotsDir + "/error-" + id + "-" + tag + ".png" }).catch(() => {});
        }
        await ctx.close();
      }
    }
  }
} finally {
  clearTimeout(guard);
  await browser.close();
}
writeSync(1, "\n" + passed + "/" + (passed + failed) + " PASS\n");
process.exit(failed ? 1 : 0);
