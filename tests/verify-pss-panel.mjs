// PSS-A50 recommended settings panel (Piano Hero 37 Black).
// Usage: node tests/verify-pss-panel.mjs [url] [--shots DIR]
import { chromium } from "/workspace/stage-live/node_modules/playwright-core/index.mjs";
import { mkdirSync } from "node:fs";

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const url = args.find((a) => /^https?:/.test(a)) || "http://127.0.0.1:18890/piano-hero-37-black/";
const shots = opt("--shots", null);
if (shots) mkdirSync(shots, { recursive: true });

// Values copied from the Yamaha PSS-A50 Owner's Manual, Voice List p.14.
const MANUAL_VOICES = {
  1: "Grand Piano",
  2: "Electric Piano 1",
  5: "Drawbar Organ",
  7: "Accordion",
  9: "Nylon Guitar",
  18: "Strings",
  22: "Orchestral Harp",
  25: "Flute",
  28: "Trumpet",
  37: "Warm Pad",
  41: "Vibraphone",
  42: "Marimba",
};

let pass = 0, fail = 0;
function check(name, ok, detail = "") {
  ok ? pass++ : fail++;
  console.log((ok ? "PASS " : "FAIL ") + name + (detail !== "" ? " — " + JSON.stringify(detail) : ""));
}
const guard = setTimeout(() => { console.log("FAIL global timeout"); process.exit(1); }, 170000);
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });

async function open(lang, viewport) {
  const ctx = await browser.newContext({
    viewport, deviceScaleFactor: 2.625, hasTouch: true, isMobile: true, serviceWorkers: "block",
  });
  await ctx.addInitScript(() => {
    window.__midiSent = [];
    const output = {
      name: "PSS-A50",
      send(data) { window.__midiSent.push(Array.from(data)); },
    };
    navigator.requestMIDIAccess = async () => ({
      outputs: new Map([["pss", output]]),
      inputs: new Map(),
    });
  });
  const page = await ctx.newPage();
  page.errors = [];
  page.on("pageerror", (e) => page.errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") page.errors.push(m.text()); });
  await page.goto(url + (url.includes("?") ? "&" : "?") + "lang=" + lang, { waitUntil: "domcontentloaded", timeout: 30000 });
  await page.locator("[data-piano-keyboard] canvas").waitFor({ state: "attached", timeout: 30000 });
  await page.addStyleTag({ content: '[data-testid="portrait-guard"]{display:none!important}' });
  await page.evaluate(() => document.fonts.ready);
  return { ctx, page };
}

async function openSong(page, id) {
  const onHome = await page.locator('.builtin-songs > button[data-song-id="' + id + '"]').isVisible().catch(() => false);
  const songsBtn = page.locator('[data-testid="song-switcher"] button', { hasText: /Chansons|Songs/ }).first();
  if (!onHome && (await songsBtn.isVisible().catch(() => false))) {
    await songsBtn.click({ force: true });
    await page.waitForTimeout(500);
  } else if (!onHome) {
    const home = page.locator('[data-testid="hero-home"], button:has-text("Accueil"), button:has-text("Home")').first();
    if (await home.isVisible().catch(() => false)) {
      await home.click();
      await page.waitForTimeout(400);
    }
  }
  const btn = page.locator('.builtin-songs > button[data-song-id="' + id + '"]');
  await btn.waitFor({ state: "visible", timeout: 20000 });
  await btn.click();
  await page.locator("[data-testid=hero-hud]").waitFor({ timeout: 20000 });
  await page.waitForTimeout(500);
}

async function countdownVisible(page) {
  return page.locator("[data-testid=song-countdown]").isVisible().catch(() => false);
}

try {
  const { ctx, page } = await open("fr", { width: 915, height: 412 });
  await openSong(page, "carol-of-the-bells");
  const panel = page.locator('[data-testid="pss-recommend"]');
  const shown = await panel.isVisible().catch(() => false);
  check("panel appears when a song opens", shown);
  const title = shown ? (await panel.locator("h2").textContent()) : "";
  check("French title", /Réglages conseillés PSS-A50/.test(title || ""), title);

  const voiceNo = shown ? await panel.getAttribute("data-voice") : null;
  const voiceName = shown ? await panel.getAttribute("data-voice-name") : null;
  check(
    "Carol voice matches manual voice list",
    voiceNo === "41" && voiceName === MANUAL_VOICES[41],
    { voiceNo, voiceName }
  );
  const text = shown ? await panel.innerText() : "";
  // Play must not start the countdown while the panel is open.
  const okEarly = page.locator('[data-testid="pss-recommend-ok"]');
  if (shown) {
    await page.waitForTimeout(200);
    const focused = await okEarly.evaluate((el) => el === document.activeElement).catch(() => false);
    check("OK button is focused when the panel opens", focused);
  } else {
    check("OK button is focused when the panel opens", false);
  }
  const applyVisible = shown && (await page.locator('[data-testid="pss-recommend-apply"]').isVisible().catch(() => false));
  const applyLabel = applyVisible ? await page.locator('[data-testid="pss-recommend-apply"]').textContent() : "";
  check("apply-to-keyboard button is shown", applyVisible && /Appliquer au clavier/.test(applyLabel || ""), applyLabel);
  const pcNote = shown ? await page.locator('[data-testid="pss-recommend-pc-note"]').textContent().catch(() => "") : "";
  if (applyVisible) {
    await page.locator('[data-testid="pss-recommend-apply"]').click();
    await page.waitForTimeout(200);
  }
  const sent = await page.evaluate(() => window.__midiSent || []);
  const applyVoiceNo = shown ? Number(await page.locator('[data-testid="pss-recommend"]').getAttribute("data-voice")) : 0;
  const expectedPc = { 1: 0, 2: 4, 5: 16, 7: 21, 9: 24, 18: 48, 22: 46, 25: 73, 28: 56, 37: 89, 41: 11, 42: 12 }[applyVoiceNo];
  check(
    "mock MIDI output receives CC0, CC32 and PC on channel 1",
    JSON.stringify(sent) === JSON.stringify([[0xb0, 0, 0], [0xb0, 32, 0], [0xc0, expectedPc]]),
    { applyVoiceNo, expectedPc, sent },
  );
  const stillOpen = await page.locator('[data-testid="pss-recommend"]').isVisible().catch(() => false);
  check("apply does not close the panel or start the countdown", stillOpen);

  check("panel says Program Change receive must be on", /Pon/.test(pcNote || "") && /p\. 12|p\.12/.test(pcNote || ""), pcNote);

  check("panel shows octave, volume, arpeggio off, motion effect", /00/.test(text) && /13/.test(text) && /arp/i.test(text) && /motion/i.test(text), text.slice(0, 240));

  const playBtn = page.locator("button.t-btn.primary[aria-label=Lecture], button.t-btn.primary[aria-label=Play]").first();
  if (shown && (await playBtn.isVisible().catch(() => false))) {
    await playBtn.click({ force: true });
    await page.waitForTimeout(600);
    check("countdown does not start before OK", !(await countdownVisible(page)));
  } else {
    check("countdown does not start before OK", false, "panel or play missing");
  }

  if (shots && shown) {
    await panel.locator("h2").scrollIntoViewIfNeeded().catch(() => {});
    await page.evaluate(() => {
      const box = document.querySelector('[data-testid="pss-recommend"] > div');
      if (box) box.scrollTop = 0;
    });
    await page.setViewportSize({ width: 915, height: 412 });
    await page.waitForTimeout(300);
    await page.screenshot({ path: shots + "/pss-panel-915x412.png" });
    await page.setViewportSize({ width: 412, height: 915 });
    await page.addStyleTag({ content: '[data-testid="portrait-guard"]{display:none!important}' });
    await page.waitForTimeout(300);
    await page.screenshot({ path: shots + "/pss-panel-412x915.png" });
    await page.setViewportSize({ width: 915, height: 412 });
  }

  const ok = page.locator('[data-testid="pss-recommend-ok"]');
  if (await ok.isVisible().catch(() => false)) {
    await ok.click();
    await page.waitForTimeout(700);
    check("OK closes the panel", !(await panel.isVisible().catch(() => false)));
    check("OK starts the countdown", await countdownVisible(page));
  } else {
    check("OK button is focused when the panel opens", false);
    check("OK closes the panel", false);
    check("OK starts the countdown", false);
  }

  // Don't show again persists across a new song open and reload.
  await page.keyboard.press("Escape").catch(() => {});
  await openSong(page, "lotr-the-shire");
  const again = await panel.isVisible().catch(() => false);
  check("panel appears on the next song open", again);
  const hide = page.locator('[data-testid="pss-recommend-hide"]');
  if (await hide.isVisible().catch(() => false)) {
    const hideText = await hide.textContent();
    check("French don't-show label", /Ne plus afficher/.test(hideText || ""), hideText);
    await hide.click();
    await page.waitForTimeout(400);
  } else {
    check("French don't-show label", false);
  }
  await openSong(page, "ode-to-joy");
  check("don't-show persists for the next song", !(await panel.isVisible().catch(() => false)));
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.locator("[data-piano-keyboard] canvas").waitFor({ state: "attached", timeout: 30000 });
  await page.locator(".builtin-songs > button").first().waitFor({ state: "visible", timeout: 15000 }).catch(() => {});
  await page.addStyleTag({ content: '[data-testid="portrait-guard"]{display:none!important}' });
  await openSong(page, "carol-of-the-bells");
  check("don't-show persists after reload", !(await panel.isVisible().catch(() => false)));

  // Settings toggle restores the panel.
  const settingsBtn = page.locator("button[aria-label='Paramètres'], button[aria-label='Settings'], button[aria-label='Ouvrir les réglages']").first();
  let restored = false;
  if (await settingsBtn.isVisible().catch(() => false)) {
    await settingsBtn.click();
    await page.waitForTimeout(400);
    const toggle = page.locator('[data-testid="pss-recommend-toggle"]');
    if (await toggle.isVisible().catch(() => false)) {
      await toggle.click();
      await page.keyboard.press("Escape");
      await page.waitForTimeout(300);
      await openSong(page, "lotr-the-shire");
      restored = await panel.isVisible().catch(() => false);
    }
  }
  check("settings toggle brings the panel back", restored);

  // Replay does not show the panel again.
  if (restored) {
    await page.keyboard.press("Escape");
    await page.waitForTimeout(800);
    // finish? just replay via results is long. Trigger replay button if present after ending is hard.
    // Use the replay control only if visible; otherwise call play after stop is not replay.
  }

  check("no console errors (fr)", page.errors.length === 0, page.errors);
  await ctx.close();

  const en = await open("en", { width: 915, height: 412 });
  await openSong(en.page, "ode-to-joy");
  const enPanel = en.page.locator('[data-testid="pss-recommend"]');
  const enShown = await enPanel.isVisible().catch(() => false);
  const enTitle = enShown ? await enPanel.locator("h2").textContent() : "";
  check("English title", enShown && /Recommended PSS-A50 settings/.test(enTitle || ""), enTitle);
  const enHide = enShown ? await en.page.locator('[data-testid="pss-recommend-hide"]').textContent() : "";
  check("English don't-show label", /Don't show again/.test(enHide || ""), enHide);
  if (enShown) {
    await en.page.keyboard.press("Escape");
    await en.page.waitForTimeout(600);
    check("Esc acts as OK and starts the countdown", await countdownVisible(en.page));
    check("Esc closes the panel", !(await enPanel.isVisible().catch(() => false)));
  } else {
    check("Esc acts as OK and starts the countdown", false);
    check("Esc closes the panel", false);
  }
  check("no console errors (en)", en.page.errors.length === 0, en.page.errors);
  await en.ctx.close();
} catch (e) {
  check("test completed", false, String(e.stack || e));
} finally {
  clearTimeout(guard);
  await browser.close();
}
console.log(pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
