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
if (process.env.MODE === "adaptive" && !process.env.CHILD_ADAPTIVE) {
  const runs = [
    { name: "#57 dense", song: "shakira-cant-remember-originale", from: 161 },
    { name: "#50 Eternia", song: "eternia-piano-solo", from: 16 },
    { name: "#51 Classic", song: "shakira-cant-remember", from: 16 },
    { name: "#52 Classic easy", song: "shakira-cant-remember-facile", from: 16 },
    { name: "#53 Classic intermediate", song: "shakira-cant-remember-intermediaire", from: 16 },
  ];
  let failed = false;
  for (const r of runs) {
    const duration = Number(process.env.DURATION || 8);
    const child = spawnSync(
      process.execPath,
      [process.argv[1], url, size === "all" ? "1340x800" : size],
      {
        encoding: "utf8",
        env: {
          ...process.env,
          CHILD_ADAPTIVE: "1",
          TIER: "tablet",
          SONG: r.song,
          FROM: String(r.from),
          DURATION: String(duration),
          REPORT: "1",
        },
      }
    );
    process.stdout.write(child.stdout || "");
    process.stderr.write(child.stderr || "");
    try {
      assert.equal(child.status, 0, r.name + " browser run failed");
      const d = JSON.parse((child.stdout || "").trim().split(String.fromCharCode(10))[0]);
      assert.ok(d.frames > 10 && d.to >= r.from + duration - 1);
      assert.deepEqual(d.errors, []);
      const tablet = d.tier === "tablet";
      assert.ok(d.probe, "Controlled spore sequence missing");
      const sum = (a) => a.reduce((x, y) => x + y, 0);
      if (r.song === "shakira-cant-remember-originale") {
        // Before adaptive spores, this window held about 500 live spores on tablet.
        assert.ok(
          d.sporesAverage > 0 && d.sporesAverage <= (tablet ? 400 : 1400),
          r.name + ": too many live spores: " + d.sporesAverage
        );
        assert.ok(
          d.probe.live > 0 && d.probe.live <= (tablet ? 400 : 1400),
          r.name + ": controlled spore count " + d.probe.live
        );
      } else {
        // Reference totals and first bursts from the original renderer (2303555).
        const reference = {
          tablet: {
            counts: [
              21, 18, 19, 21, 19, 18, 18, 20, 20, 20, 21, 18, 20, 21, 22, 18, 22, 21, 18, 20, 8, 8,
              8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8,
              8, 8, 8, 8, 8, 8, 8, 8, 8,
            ],
            live: 520,
          },
        }[tablet ? "tablet" : "high"];
        assert.ok(d.sporesAverage > 0, r.name + ": no spores");
        assert.deepEqual(
          { counts: d.probe.counts, live: d.probe.live },
          reference,
          r.name + ": sparse emission changed (" + sum(d.probe.counts) + " spores)"
        );
      }
      console.log("PASS adaptive spores " + r.name);
    } catch (e) {
      failed = true;
      console.error("FAIL adaptive spores " + r.name + ": " + e.message);
    }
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
          noteDraws = [],
          frameTimes = [],
          spores = [],
          visibleNotes = [];
        let lastTime = start;
        const startSpores = window.__notes.sporeSpawned;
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
            frameMs: stat(frameTimes.map((x) => +x.toFixed(1))),
            spores: stat(spores),
            sporesAverage: +(
              spores.reduce((a, b) => a + b, 0) / Math.max(1, spores.length)
            ).toFixed(1),
            sporesSpawned: n.sporeSpawned - startSpores,
            visibleNotes: stat(visibleNotes),
            tier: n.qualityTier,
            particles: n.particles.length,
            active: n.active.size,
            theme: document.documentElement.dataset.blackTheme,
          });
        };
        const frame = () => {
          const t = window.__sync.state.currentSeconds;
          const now = performance.now();
          frameTimes.push(now - lastTime);
          lastTime = now;
          const renderer = window.__notes;
          spores.push(renderer.particles.filter((p) => p.kind === "spore").length);
          let visible = 0;
          for (const b of renderer.active.values()) {
            if (
              b.note &&
              b.container.visible &&
              b.container.y + b.barHeight > 0 &&
              b.container.y < renderer.opts.height
            )
              visible++;
          }
          visibleNotes.push(visible);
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

  if (process.env.CHILD_ADAPTIVE) {
    result.probe = await page.evaluate(() => {
      const n = window.__notes;
      const density = n.crystalDebug?.().sporeDensity ?? null;
      const saved = {
        particles: n.particles,
        spritePool: n.spritePool,
        bursts: n.particleBurstTimes,
        spores: n.sporeSpawned,
      };
      const random = Math.random;
      const perf = performance.now;
      let seed = 1234567;
      let now = perf.call(performance);
      const counts = [];
      try {
        n.particles = [];
        n.spritePool = [];
        n.particleBurstTimes = [];
        Math.random = () => {
          seed = (seed * 1664525 + 1013904223) >>> 0;
          return seed / 4294967296;
        };
        performance.now = () => now;
        for (let i = 0; i < 60; i++) {
          now += 50;
          const before = n.sporeSpawned;
          n.spawnSpores(n.opts.width / 2, n.opts.height - 6, 40, 0xffd452);
          counts.push(n.sporeSpawned - before);
        }
        return {
          counts,
          live: n.particles.filter((p) => p.kind === "spore").length,
          density,
        };
      } finally {
        Math.random = random;
        performance.now = perf;
        n.particles = saved.particles;
        n.spritePool = saved.spritePool;
        n.particleBurstTimes = saved.bursts;
        n.sporeSpawned = saved.spores;
      }
    });
  }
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
