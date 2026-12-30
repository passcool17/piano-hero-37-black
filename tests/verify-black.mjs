// Piano Hero 37 Black automated verification (Kassia look, pure black bg, no weather, 3 rotating themes, LH/RH colours, particles, reduced-motion, crisp letters, FPS).
// Usage: node tests/verify-black.mjs <url> [--shots DIR] [--perf] [--og PATH]
import { chromium } from "/workspace/stage-live/node_modules/playwright-core/index.mjs";
import { mkdirSync, writeFileSync } from "node:fs";
import os from "node:os";

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const url = args.find((a) => /^https?:/.test(a)) || "http://127.0.0.1:18879/piano-hero-37-black/";
const shots = opt("--shots", null);
const ogPath = opt("--og", null);
if (shots) mkdirSync(shots, { recursive: true });
const DPR = 2.625;
let pass = 0, fail = 0;

function check(name, ok, detail = "") {
  ok ? pass++ : fail++;
  console.log((ok ? "PASS " : "FAIL ") + name + (detail !== "" ? " — " + JSON.stringify(detail) : ""));
}

const guard = setTimeout(() => { console.log("FAIL global timeout"); process.exit(1); }, 170000);
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });

async function openContext({ viewport = { width: 915, height: 412 }, reducedMotion = "no-preference", lang = "fr" } = {}) {
  const ctx = await browser.newContext({
    viewport,
    deviceScaleFactor: DPR,
    hasTouch: true,
    isMobile: true,
    serviceWorkers: "block",
    reducedMotion,
  });
  await ctx.route("**/assets/index-*.js", async (route) => {
    const res = await route.fetch();
    let body = await res.text();
    const re = /async init\(([\w$]+)\)\{await this\.app\.init\(\{canvas:\1,width:this\.opts\.width,height:this\.opts\.height,backgroundColor:/;
    if (re.test(body)) {
      body = body.replace(re, (m) => "async init(" + m.match(re)[1] + "){window.__notes=this;await " + m.slice(m.indexOf("await ") + 6));
    }
    const headers = { ...res.headers() };
    delete headers["content-encoding"];
    delete headers["content-length"];
    await route.fulfill({ status: res.status(), headers, body });
  });
  await ctx.addInitScript(() => {
    try { localStorage.setItem("ph37b-pss-recommend", "0"); } catch {}
  });
  const page = await ctx.newPage();
  page.errors = [];
  page.weatherRequests = [];
  page.on("pageerror", (e) => page.errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") page.errors.push(m.text()); });
  page.on("request", (req) => {
    const u = req.url();
    if (/open-meteo|geocoding-api|weather/i.test(u)) page.weatherRequests.push(u);
  });
  await page.goto(url + (url.includes("?") ? "&" : "?") + "lang=" + lang, { waitUntil: "domcontentloaded", timeout: 30000 });
  await page.locator("[data-piano-keyboard] canvas").waitFor({ state: "attached", timeout: 30000 });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(500);
  return { ctx, page };
}

async function openSong(page, songId) {
  const switcher = page.locator('[data-testid="song-switcher"] button').last();
  if (await switcher.isVisible().catch(() => false)) {
    await switcher.click();
    await page.waitForTimeout(500);
  }
  const btn = page.locator(`.builtin-songs > button[data-song-id="${songId}"]`);
  await btn.waitFor({ state: "visible", timeout: 20000 });
  await btn.click();
  await page.locator("[data-testid=hero-hud]").waitFor({ timeout: 20000 });
  await page.waitForTimeout(700);
  const pssOk = page.locator('[data-testid="pss-recommend-ok"]');
  if (await pssOk.isVisible().catch(() => false)) {
    await pssOk.click();
    await page.waitForTimeout(300);
  }
}

async function startPlaybackPastCountdown(page) {
  const playBtn = page.locator("button.t-btn.primary[aria-label=Lecture], button.t-btn.primary[aria-label=Play]").first();
  await playBtn.click({ force: true });
  // Wait for countdown to finish and song to advance
  await page.waitForFunction(() => {
    const cd = document.querySelector("[data-testid=song-countdown]");
    if (cd && cd.offsetParent !== null) return false;
    const s = document.querySelector('[role="slider"]');
    const f = s && [...s.querySelectorAll("div")].find((d) => /%$/.test(d.style.width) && d.className.includes("absolute"));
    return f && parseFloat(f.style.width) > 0.5;
  }, null, { timeout: 25000, polling: 100 });
  await page.waitForTimeout(900);
}

try {
  // 1. Main verification context
  const { ctx, page } = await openContext();

  // Check title
  const title = await page.title();
  check("title is Piano Hero 37 Black", /Piano Hero 37 Black/i.test(title), title);

  // Check no weather UI on home screen or in settings
  const hasWeatherChip = (await page.locator('[data-testid="weather-chip"], .weather-chip').count()) > 0;
  const hasLiveSkyAttr = await page.evaluate(() => document.documentElement.dataset.liveSky !== undefined);
  check("no liveSky attribute on html", !hasLiveSkyAttr, { liveSky: hasLiveSkyAttr });
  check("no WeatherChip on page", !hasWeatherChip);

  // Open settings to verify no Sky & weather section
  const settingsBtn = page.locator("button[aria-label='Paramètres'], button[aria-label='Settings']").first();
  let hasSkySettings = false;
  if (await settingsBtn.isVisible().catch(() => false)) {
    await settingsBtn.click();
    await page.waitForTimeout(400);
    hasSkySettings = await page.evaluate(() => /ciel et météo|sky & weather/i.test(document.body.innerText));
    await page.keyboard.press("Escape");
    await page.waitForTimeout(300);
  }
  check("no Sky & weather section in Settings", !hasSkySettings);

  // Open 3 consecutive songs and check theme rotation
  const songs = ["carol-of-the-bells", "lotr-the-shire", "ode-to-joy"];
  const themesSeen = [];
  for (let i = 0; i < songs.length; i++) {
    await openSong(page, songs[i]);
    const themeId = await page.evaluate(() => document.documentElement.dataset.blackTheme || null);
    const pillText = await page.locator('[data-testid="black-theme-pill"]').textContent().catch(() => null);
    themesSeen.push(themeId);

    if (i === 0) {
      // Check pure black background on play screen
      const bgInfo = await page.evaluate(() => {
        const skyCanvas = document.querySelector('[data-testid="sky-backdrop"], canvas.sky-backdrop');
        const notesCanvas = window.__notes?.app?.canvas;
        const rendererBg = window.__notes?.app?.renderer?.background?.color?.toHex?.() ?? null;
        const rendererAlpha = window.__notes?.app?.renderer?.background?.alpha ?? null;
        const bodyBg = getComputedStyle(document.body).backgroundColor;
        const starCount = window.__notes?.stars?.length ?? 0;
        const hasMoon = !!window.__notes?.moonSprite;
        return { hasSkyCanvas: !!skyCanvas, hasNotesCanvas: !!notesCanvas, rendererBg, rendererAlpha, bodyBg, starCount, hasMoon };
      });
      check("no SkyBackdrop canvas", !bgInfo.hasSkyCanvas);
      check("pure black play screen (no stars/moon, #000000 bg)",
        bgInfo.rendererBg === "#000000" && bgInfo.rendererAlpha === 1 && bgInfo.starCount === 0 && !bgInfo.hasMoon,
        bgInfo);

      // Verify actual rendered top-left empty sky pixels are pure black (<= 4 RGB)
      const shot = await page.screenshot({ scale: "device" });
      const rgb = await page.evaluate(async (b64) => {
        const blob = new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], { type: "image/png" });
        const bmp = await createImageBitmap(blob);
        const c = document.createElement("canvas");
        c.width = bmp.width; c.height = bmp.height;
        const g = c.getContext("2d");
        g.drawImage(bmp, 0, 0);
        // Sample 5 points in the upper-left/mid-left empty sky region (y ~ 22% height, x ~ 8..18%)
        const samples = [];
        for (const [fx, fy] of [[0.02, 0.45], [0.03, 0.52], [0.46, 0.16], [0.97, 0.45], [0.97, 0.52]]) {
          const px = g.getImageData(Math.floor(bmp.width * fx), Math.floor(bmp.height * fy), 1, 1).data;
          samples.push([px[0], px[1], px[2]]);
        }
        return samples;
      }, shot.toString("base64"));
      const pureBlackCount = rgb.filter(([r, g, b]) => r <= 5 && g <= 5 && b <= 5).length;
      check("sampled sky pixels are pure black", pureBlackCount >= 4, { samples: rgb });

      // Check LH vs RH distinct colours on 2-hand song
      const handColors = await page.evaluate(() => {
        const n = window.__notes;
        if (!n) return { left: [], right: [] };
        const left = new Set(), right = new Set();
        for (const bar of n.active.values()) {
          if (bar.note?.hand === "left") left.add(bar.baseColor);
          if (bar.note?.hand === "right") right.add(bar.baseColor);
        }
        return { left: [...left], right: [...right] };
      });
      const colorDist = (a, b) => {
        const dr = ((a >> 16) & 255) - ((b >> 16) & 255);
        const dg = ((a >> 8) & 255) - ((b >> 8) & 255);
        const db = (a & 255) - (b & 255);
        return Math.round(Math.hypot(dr, dg, db));
      };
      const dist = (handColors.left.length && handColors.right.length)
        ? colorDist(handColors.left[0], handColors.right[0]) : 0;
      check("LH and RH note colours clearly differ", dist >= 80, { left: handColors.left.map(c => c.toString(16)), right: handColors.right.map(c => c.toString(16)), dist });

      const pssOk = page.locator('[data-testid="pss-recommend-ok"]');
      if (await pssOk.isVisible().catch(() => false)) {
        await pssOk.click();
        await page.waitForTimeout(300);
      }

      // Check crisp letters at 915x412 and 412x915
      for (const [w, h] of [[412, 915], [915, 412]]) {
        await page.setViewportSize({ width: w, height: h });
        await page.waitForTimeout(700);
        await page.addStyleTag({ content: '[data-testid="portrait-guard"]{display:none!important}' });
        const info = await page.evaluate(({ w, h }) => {
          const n = window.__notes;
          if (!n) return null;
          const c = n.app.canvas, r = c.getBoundingClientRect();
          const labels = [...n.active.values()].filter((b) => b.label.visible && b.label.text && b.container.alpha > 0.8 && b.container.visible);
          let best = null;
          for (const b of labels) {
            const q = b.label.getBounds();
            const cy = q.y + q.height / 2, cx = q.x + q.width / 2;
            if (b.label.text !== "G" || cy < 90 || cy > r.height - 25) continue;
            if (w > h && cx > 450) continue;
            if (!best || cy > best.y - r.y) best = { x: r.x + cx, y: r.y + cy, text: b.label.text };
          }
          const fractional = labels.filter((b) => {
            const l = b.label;
            const dx = (b.container.x + l.x) * devicePixelRatio;
            const dy = (b.container.y + l.y) * devicePixelRatio;
            return Math.abs(dx - Math.round(dx)) > 0.02 || Math.abs(dy - Math.round(dy)) > 0.02;
          }).length;
          return { labels: labels.length, fractional, best };
        }, { w, h });
        const tag = w + "x" + h;
        check(tag + ": letters aligned to device pixels", !!info && info.labels > 0 && info.fractional === 0, info);
        if (info?.best) {
          const png = await page.screenshot({ scale: "device" });
          const lap = await page.evaluate(async ({ data, best, dpr }) => {
            const blob = new Blob([Uint8Array.from(atob(data), (ch) => ch.charCodeAt(0))], { type: "image/png" });
            const bmp = await createImageBitmap(blob);
            const size = 60;
            const c = document.createElement("canvas");
            c.width = size; c.height = size;
            const g = c.getContext("2d");
            g.drawImage(bmp, Math.round(best.x * dpr) - size / 2, Math.round(best.y * dpr) - size / 2, size, size, 0, 0, size, size);
            const d = g.getImageData(0, 0, size, size).data;
            const lum = new Float64Array(size * size);
            for (let k = 0; k < lum.length; k++) lum[k] = 0.2126 * d[k * 4] + 0.7152 * d[k * 4 + 1] + 0.0722 * d[k * 4 + 2];
            let sum = 0, sq = 0, cnt = 0;
            for (let y = 1; y < size - 1; y++) for (let x = 1; x < size - 1; x++) {
              const k = y * size + x;
              const l = 4 * lum[k] - lum[k - 1] - lum[k + 1] - lum[k - size] - lum[k + size];
              sum += l; sq += l * l; cnt++;
            }
            return +(sq / cnt - (sum / cnt) ** 2).toFixed(1);
          }, { data: png.toString("base64"), best: info.best, dpr: DPR });
          check(tag + ": falling letter is sharp", lap >= (w < h ? 2800 : 1800), { letter: info.best.text, laplacian: lap });
        }
      }
      await page.setViewportSize({ width: 915, height: 412 });
      await page.waitForTimeout(400);
    }

    // Start playback to verify particles (on first song) and capture mid-song screenshots (if --shots)
    if (i === 0 || shots) {
      await startPlaybackPastCountdown(page);
      if (i === 0) {
        const pInfo = await page.evaluate(() => ({
          activeParticles: window.__notes?.particles?.length ?? 0,
          totalSpawned: window.__notes?.totalParticlesSpawned ?? 0,
          activeBlooms: window.__notes?.blooms?.filter(b => b.glow.visible)?.length ?? 0,
        }));
        check("particles appear during playback/hit", pInfo.activeParticles > 0 || pInfo.totalSpawned > 0, pInfo);
      }
      if (shots && themeId) {
        // Landscape 915x412 mid-song
        await page.setViewportSize({ width: 915, height: 412 });
        await page.waitForTimeout(500);
        await page.screenshot({ path: `${shots}/theme-${i + 1}-${themeId}-915x412.png` });
        // OG card 1200x630 from theme 1 if requested (wait for notes + bloom to fill the 1200x630 stage)
        if (i === 0 && ogPath) {
          await page.setViewportSize({ width: 1200, height: 630 });
          await page.waitForTimeout(2800);
          await page.screenshot({ path: ogPath });
        }
        // Portrait 412x915 mid-song (hide portrait guard only to show the play screen cleanly)
        await page.setViewportSize({ width: 412, height: 915 });
        await page.addStyleTag({ content: '[data-testid="portrait-guard"]{display:none!important}' });
        await page.waitForTimeout(2200);
        await page.screenshot({ path: `${shots}/theme-${i + 1}-${themeId}-412x915.png` });
        await page.setViewportSize({ width: 915, height: 412 });
        await page.waitForTimeout(300);
      }
      // Pause before switching songs
      const pauseBtn = page.locator("button.t-btn.primary[aria-label=Pause]").first();
      if (await pauseBtn.isVisible().catch(() => false)) await pauseBtn.click();
    }
    check(`song ${i + 1} (${songs[i]}) has theme pill`, !!pillText && pillText.trim().length > 0, { themeId, pillText });
  }

  const uniqueThemes = new Set(themesSeen.filter(Boolean));
  check("3 consecutive songs rotate across 3 distinct themes", uniqueThemes.size === 3, themesSeen);
  check("zero weather/geocoding network requests", page.weatherRequests.length === 0, page.weatherRequests);
  check("zero console/page errors", page.errors.length === 0, page.errors);
  await ctx.close();

  // 2. Reduced-motion verification: zero particles spawned
  const { ctx: rmCtx, page: rmPage } = await openContext({ reducedMotion: "reduce" });
  await openSong(rmPage, "carol-of-the-bells");
  await startPlaybackPastCountdown(rmPage);
  const rmInfo = await rmPage.evaluate(() => ({
    reduceMotion: window.__notes?.reduceMotion ?? null,
    activeParticles: window.__notes?.particles?.length ?? -1,
    totalSpawned: window.__notes?.totalParticlesSpawned ?? -1,
  }));
  check("prefers-reduced-motion spawns zero particles",
    rmInfo.reduceMotion === true && rmInfo.activeParticles === 0 && (rmInfo.totalSpawned === 0 || rmInfo.totalSpawned === -1),
    rmInfo);
  await rmCtx.close();

  // 3. Optional FPS benchmark (1x and 4x CPU throttle at 915x412 DPR 2.625)
  if (args.includes("--perf")) {
    for (const throttle of [1, 4]) {
      const { ctx: pCtx, page: pPage } = await openContext();
      const cdp = await pCtx.newCDPSession(pPage);
      await cdp.send("Performance.enable");
      if (throttle > 1) await cdp.send("Emulation.setCPUThrottlingRate", { rate: throttle });
      await openSong(pPage, "carol-of-the-bells");
      await startPlaybackPastCountdown(pPage);
      const m0 = Object.fromEntries((await cdp.send("Performance.getMetrics")).metrics.map((x) => [x.name, x.value]));
      const result = await pPage.evaluate(() => new Promise((resolve) => {
        const frames = [];
        let start = 0, last = 0;
        const f = (t) => {
          if (!start) { start = last = t; requestAnimationFrame(f); return; }
          frames.push(t - last); last = t;
          if (t - start < 6000) requestAnimationFrame(f);
          else {
            const s = [...frames].sort((a, b) => a - b);
            resolve({
              fps: +(frames.length * 1000 / (t - start)).toFixed(1),
              medianMs: +s[Math.floor(s.length / 2)].toFixed(1),
              p90Ms: +s[Math.floor(s.length * 0.9)].toFixed(1),
              resolution: window.__notes?.app?.renderer?.resolution ?? null,
              particles: window.__notes?.particles?.length ?? 0,
            });
          }
        };
        requestAnimationFrame(f);
      }));
      const m1 = Object.fromEntries((await cdp.send("Performance.getMetrics")).metrics.map((x) => [x.name, x.value]));
      console.log("PERF " + JSON.stringify({
        viewport: "915x412", dpr: DPR, throttle, ...result,
        taskMsPerSec: Math.round((m1.TaskDuration - m0.TaskDuration) * 1000 / 6),
        load: +os.loadavg()[0].toFixed(1),
        errors: pPage.errors.length,
      }));
      await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
      await pCtx.close();
    }
  }
} catch (e) {
  check("test completed", false, String(e.stack || e));
} finally {
  clearTimeout(guard);
  await browser.close();
}

console.log(pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
