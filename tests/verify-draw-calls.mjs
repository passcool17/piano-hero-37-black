// Count WebGL draw calls and measure FPS in the dense passage of song #57.
// Usage: node tests/verify-draw-calls.mjs <url> [1340x800|1920x1080|all] [screenshot.png]
// Optional: SONG=eternia-piano-solo (measures 16–37 s), SNAPSHOT=8, REPORT=1
import assert from "node:assert/strict";
import { chromium } from "/workspace/stage-live/node_modules/playwright-core/index.mjs";
import { spawnSync } from "node:child_process";

const url = process.argv[2];
if (!url)
  throw new Error(
    "Usage: node tests/verify-draw-calls.mjs <url> [1340x800|1920x1080|all] [screenshot.png]"
  );
const size = process.argv[3] || "all";
const shot = process.argv[4] || "";
if (size === "all") {
  let failed = false;
  for (const s of ["1340x800", "1920x1080"]) {
    const r = spawnSync(process.execPath, [process.argv[1], url, s, s === "1340x800" ? shot : ""], {
      stdio: "inherit",
      env: process.env,
    });
    if (r.status !== 0) failed = true;
  }
  process.exit(failed ? 1 : 0);
}
const [width, height] = size.split("x").map(Number);
const song = process.env.SONG || "shakira-cant-remember-originale";
const dense = song === "shakira-cant-remember-originale";
const from = Number(process.env.FROM || (dense ? 161 : 16));
const to = Math.min(
  Number(process.env.TO || (dense ? 181 : 37)),
  from + Number(process.env.DURATION || 1000)
);

const browser = await chromium.launch({
  executablePath: "/usr/bin/google-chrome",
  args: ["--no-sandbox"],
});
let result;
try {
  const ctx = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: 1,
    serviceWorkers: "block",
  });
  await ctx.route("**/assets/index-*.js", async (route) => {
    const res = await route.fetch();
    let body = await res.text();
    const re = /async init\(([\w$]+)\)\{(?:[\s\S]{0,400}?)await this\.app\.init\(/;
    if (re.test(body)) body = body.replace(re, (m) => m.replace("{", "{window.__notes=this;"));
    body = body.replace(/constructor\(\)\{([\w$]+)\.heroListen=this\.state\.listen/, (m, v) =>
      m.replace("{", "{window.__sync=" + v + ";")
    );
    const headers = { ...res.headers() };
    delete headers["content-encoding"];
    delete headers["content-length"];
    await route.fulfill({ status: res.status(), headers, body });
  });
  await ctx.addInitScript(() => {
    const d = (window.__draws = { count: 0, keyboard: 0, byCanvas: new Map() });
    for (const C of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) {
      if (!C) continue;
      for (const k of [
        "drawElements",
        "drawArrays",
        "drawElementsInstanced",
        "drawArraysInstanced",
      ]) {
        const p = C.prototype;
        if (!p[k]) continue;
        const o = p[k];
        p[k] = function (...args) {
          d.count++;
          const key = window.__notes?.app?.canvas === this.canvas ? "notes" : "other";
          d.byCanvas.set(key, (d.byCanvas.get(key) || 0) + 1);
          return o.apply(this, args);
        };
      }
    }
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(20000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  await page.goto(url + "?lang=fr", { waitUntil: "load" });
  await page.waitForFunction(() => window.__sync);
  const picker = page.locator("[data-testid=start-song-picker]");
  await picker.waitFor({ state: "visible" });
  await page.evaluate(() => localStorage.setItem("ph37b-play-mode", "listen"));
  await picker.locator('[data-song-id="' + song + '"]').click();
  const ok = page.locator("[data-testid=pss-recommend-ok]");
  await ok.waitFor({ state: "visible", timeout: 5000 }).catch(() => {});
  if (await ok.isVisible().catch(() => false)) await ok.click();
  await page.waitForFunction(() => window.__notes?._initialized);
  if (process.env.TIER) {
    await page.evaluate((tier) => {
      Object.defineProperty(window.__notes, "qualityTier", {
        get: () => tier,
        set() {},
        configurable: true,
      });
    }, process.env.TIER);
  }
  await page
    .locator("button")
    .filter({ hasText: /^Démo$|^Demo$/ })
    .first()
    .click();
  await page.waitForTimeout(400);
  if (
    !(await page
      .locator(
        'button.t-btn.primary[aria-label="Pause"], button.t-btn.primary[aria-label="Pause playback"]'
      )
      .count())
  ) {
    const play = page
      .locator(
        'button.t-btn.primary[aria-label="Lecture"], button.t-btn.primary[aria-label="Play"]'
      )
      .first();
    if (await play.isVisible().catch(() => false)) await play.click();
  }
  await page.waitForFunction(() => window.__sync.state.currentSeconds > 0.5, null, {
    timeout: 30000,
  });
  await page.evaluate((from) => window.__sync.seek(from - 3), from);
  await page.waitForFunction(
    (from) => {
      const t = window.__sync.state.currentSeconds;
      return t >= from && t < from + 30;
    },
    from,
    { timeout: 30000, polling: 20 }
  );

  result = await page.evaluate(
    ({ from, to, shotTime }) =>
      new Promise((resolve) => {
        const d = window.__draws;
        let start = performance.now(),
          lastCount = d.count,
          lastNotes = d.byCanvas.get("notes") || 0;
        const draws = [],
          noteDraws = [];
        let frames = 0,
          snap = false;
        const finish = (t) => {
          const n = window.__notes;
          const stat = (a) => {
            const s = [...a].sort((x, y) => x - y);
            return {
              median: s[Math.floor(s.length / 2)] ?? 0,
              p95: s[Math.floor((s.length - 1) * 0.95)] ?? 0,
              max: s[s.length - 1] ?? 0,
            };
          };
          resolve({
            from,
            to: +t.toFixed(2),
            frames,
            fps: +((frames * 1000) / (performance.now() - start)).toFixed(1),
            draws: stat(draws),
            notesDraws: stat(noteDraws),
            over100: draws.filter((x) => x > 100).length,
            tier: n.qualityTier,
            particles: n.particles.length,
            active: n.active.size,
            theme: document.documentElement.dataset.blackTheme,
          });
        };
        const frame = () => {
          const t = window.__sync.state.currentSeconds;
          const notes = d.byCanvas.get("notes") || 0;
          const count = d.count - lastCount;
          draws.push(count);
          noteDraws.push(notes - lastNotes);
          lastCount = d.count;
          lastNotes = notes;
          frames++;
          if (shotTime && !snap && t >= shotTime) {
            snap = true;
            return finish(t);
          }
          if (
            t >= to ||
            window.__sync.state.status !== "playing" ||
            performance.now() - start > 60000
          )
            return finish(t);
          requestAnimationFrame(frame);
        };
        requestAnimationFrame(frame);
      }),
    { from, to, shotTime: process.env.SNAPSHOT ? from + Number(process.env.SNAPSHOT) : 0 }
  );

  if (shot) await page.screenshot({ path: shot });
  result = { song, size, ...result, errors };
} finally {
  await browser.close();
}
console.log(JSON.stringify(result));
if (process.env.REPORT !== "1") {
  const expected = process.env.SNAPSHOT ? from : to - 0.5;
  assert.ok(
    result.frames > 10 && result.to >= expected,
    "Measurement did not cover the requested window"
  );
  assert.ok(
    result.draws.max > 0 && result.draws.max <= 100,
    "Draw calls per frame must be <= 100; max was " + result.draws.max
  );
  assert.deepEqual(result.errors, [], "Browser errors");
}
