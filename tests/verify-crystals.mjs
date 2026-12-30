// Crystal notes + share tags + PSS panel fit for Piano Hero 37 Black.
// Usage: node tests/verify-crystals.mjs [url]
import { chromium } from "/workspace/stage-live/node_modules/playwright-core/index.mjs";

const url = process.argv.find((a) => /^https?:/.test(a)) || "http://127.0.0.1:18892/piano-hero-37-black/";
let pass = 0, fail = 0;
function check(name, ok, detail = "") {
  ok ? pass++ : fail++;
  console.log((ok ? "PASS " : "FAIL ") + name + (detail !== "" ? " — " + JSON.stringify(detail) : ""));
}

const html = await (await fetch(url)).text();
const count = (re) => (html.match(re) || []).length;
check("exactly one og:image", count(/property=["']og:image["']/g) === 1, count(/property=["']og:image["']/g));
check("exactly one og:url", count(/property=["']og:url["']/g) === 1, count(/property=["']og:url["']/g));
check("exactly one twitter:image", count(/name=["']twitter:image["']/g) === 1, count(/name=["']twitter:image["']/g));
check("share urls stay on /piano-hero-37-black/", !html.includes("/bach-to-basics/") && html.includes("https://passcool17.github.io/piano-hero-37-black/og-image.png"));
check("share description says 49 songs", /49/.test(html) && !/12 chansons faciles/.test(html));

const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });

async function open(viewport, reducedMotion = "no-preference") {
  const ctx = await browser.newContext({
    viewport,
    deviceScaleFactor: 2.625,
    hasTouch: true,
    isMobile: true,
    serviceWorkers: "block",
    reducedMotion,
  });
  await ctx.route("**/assets/index-*.js", async (route) => {
    const res = await route.fetch();
    let body = await res.text();
    const re = /async init\(([\w$]+)\)\{(?:[\s\S]{0,240}?)await this\.app\.init\(\{canvas:\1,width:this\.opts\.width,height:this\.opts\.height,backgroundColor:/;
    if (re.test(body)) body = body.replace(re, (m) => m.replace("{", "{window.__notes=this;"));
    const headers = { ...res.headers() };
    delete headers["content-encoding"];
    delete headers["content-length"];
    await route.fulfill({ status: res.status(), headers, body });
  });
  const page = await ctx.newPage();
  page.errors = [];
  page.on("pageerror", (e) => page.errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") page.errors.push(m.text()); });
  await page.goto(url + (url.includes("?") ? "&" : "?") + "lang=fr", { waitUntil: "domcontentloaded", timeout: 30000 });
  await page.locator("[data-piano-keyboard] canvas").waitFor({ state: "attached", timeout: 30000 });
  await page.addStyleTag({ content: '[data-testid="portrait-guard"]{display:none!important}' });
  return { ctx, page };
}

async function openSong(page, id) {
  const btn = page.locator('.builtin-songs > button[data-song-id="' + id + '"]');
  if (!(await btn.isVisible().catch(() => false))) {
    const songs = page.locator('[data-testid="song-switcher"] button', { hasText: /Chansons|Songs/ }).first();
    if (await songs.isVisible().catch(() => false)) await songs.click({ force: true });
  }
  await btn.waitFor({ state: "visible", timeout: 20000 });
  await page.addStyleTag({ content: '[data-testid="portrait-guard"]{display:none!important}' });
  await btn.click({ force: true });
  await page.locator("[data-testid=hero-hud]").waitFor({ timeout: 20000 });
  await page.waitForTimeout(400);
}

try {
  // Panel fit in short landscape.
  for (const vp of [{ width: 915, height: 412 }, { width: 851, height: 393 }]) {
    const { ctx, page } = await open(vp);
    await openSong(page, "carol-of-the-bells");
    const panel = page.locator('[data-testid="pss-recommend"] > div');
    const shown = await panel.isVisible().catch(() => false);
    const fit = shown ? await panel.evaluate((el) => {
      const ok = el.querySelector('[data-testid="pss-recommend-ok"]');
      const hide = el.querySelector('[data-testid="pss-recommend-hide"]');
      const note = el.querySelector('[data-testid="pss-recommend-pc-note"]');
      const box = el.getBoundingClientRect();
      const okBox = ok?.getBoundingClientRect();
      const hideBox = hide?.getBoundingClientRect();
      const inside = (b) => !!b && b.top >= box.top - 1 && b.bottom <= box.bottom + 1 && b.height > 0;
      const noteBox = note?.getBoundingClientRect();
      const clipParent = note?.parentElement;
      const clipBox = clipParent?.getBoundingClientRect();
      const noteClipped = !!note && !!noteBox && !!clipBox && (noteBox.bottom > clipBox.bottom + 1 || noteBox.top < clipBox.top - 1);
      return {
        scrollHeight: el.scrollHeight,
        clientHeight: el.clientHeight,
        okVisible: inside(okBox),
        hideVisible: inside(hideBox),
        details: !!el.querySelector('[data-testid="pss-recommend-details"]'),
        noteClipped,
      };
    }) : null;
    check(
      "PSS panel fits or keeps OK visible at " + vp.width + "x" + vp.height,
      !!fit && fit.okVisible && fit.hideVisible && !fit.noteClipped,
      fit,
    );
    await ctx.close();
  }

  // Crystals, miss dim, storage namespace, settings gear.
  {
    const { ctx, page } = await open({ width: 915, height: 412 });
    await openSong(page, "carol-of-the-bells");
    const ok = page.locator('[data-testid="pss-recommend-ok"]');
    if (await ok.count()) { await ok.click({ force: true }).catch(() => {}); await ok.waitFor({ state: "hidden", timeout: 4000 }).catch(() => {}); }
    await page.waitForTimeout(2800);
    const dbg = await page.evaluate(() => window.__notes?.crystalDebug?.() ?? null);
    check("crystal texture in use", !!dbg && dbg.crystalNotes > 0, dbg);

    const geom = await page.evaluate(() => {
      const n = window.__notes;
      if (!n) return null;
      const canvas = n.app.canvas.getBoundingClientRect();
      const bars = [...n.active.values()].filter((b) => b.crystalUsed && b.crystal.visible && b.container.visible && b.container.alpha > 0.8);
      const bar = bars.find((b) => b.crystal.height > 28 && b.crystal.width > 16) || bars[0];
      if (!bar) return { bars: bars.length };
      return {
        bars: bars.length,
        x: canvas.left + bar.container.x,
        y: canvas.top + bar.container.y,
        w: bar.crystal.width,
        h: bar.crystal.height,
      };
    });
    await page.evaluate(() => {
      for (const sel of ['[data-testid="pss-recommend"]', '[data-testid="hero-score"]', '[data-testid="hero-hud"]', '[data-testid="song-switcher"]']) {
        document.querySelectorAll(sel).forEach((e) => { e.style.visibility = "hidden"; });
      }
    });
    const shot = await page.screenshot({ path: '/tmp/test-sample.png' });
    const pixels = geom && geom.w ? await page.evaluate(async ({ shotB64, geom }) => {
      const img = new Image();
      img.src = "data:image/png;base64," + shotB64;
      await img.decode();
      const c = document.createElement("canvas");
      c.width = img.width;
      c.height = img.height;
      const ctx = c.getContext("2d");
      ctx.drawImage(img, 0, 0);
      const scale = img.width / window.innerWidth;
      const sample = (px, py) => {
        const d = ctx.getImageData(Math.round(px * scale), Math.round(py * scale), 1, 1).data;
        return d[0] + d[1] + d[2];
      };
      const edge = Math.max(
        sample(geom.x + 3.5, geom.y + geom.h * 0.45),
        sample(geom.x + geom.w - 3.5, geom.y + geom.h * 0.45),
      );
      const centre = sample(geom.x + geom.w * 0.5, geom.y + geom.h * 0.32);
      return { edge, centre, w: geom.w, h: geom.h, bars: geom.bars };
    }, { shotB64: shot.toString("base64"), geom }) : geom;
    check("facet rim is brighter than crystal centre", !!pixels && pixels.edge > pixels.centre + 20, pixels);

    const texCorner = await page.evaluate(() => {
      const n = window.__notes;
      const bar = n && [...n.active.values()].find((b) => b.crystal && b.crystal.texture?.source?.resource instanceof HTMLCanvasElement);
      if (!bar) return null;
      const c = bar.crystal.texture.source.resource;
      const ctx = c.getContext("2d");
      const pix = (fx, fy) => {
        const d = ctx.getImageData(Math.round(fx * (c.width - 1)), Math.round(fy * (c.height - 1)), 1, 1).data;
        return { a: d[3], sum: d[0] + d[1] + d[2] };
      };
      return { w: c.width, h: c.height, tl: pix(0.08, 0.05), tr: pix(0.92, 0.05), centre: pix(0.5, 0.4) };
    });
    check(
      "gem texture top corners are transparent and centre is opaque",
      !!texCorner && texCorner.tl.a < 20 && texCorner.tr.a < 20 && texCorner.centre.a > 180,
      texCorner,
    );

    // Let misses happen, then sample missed alpha.
    await page.waitForTimeout(2500);
    const missed = await page.evaluate(() => window.__notes?.crystalDebug?.() ?? null);
    check("missed note alpha drops", !!missed && missed.missedDim > 0 && missed.minMissAlpha <= 0.35, missed);

    const storage = await page.evaluate(async () => {
      const keys = Object.keys(localStorage);
      const dbs = indexedDB.databases ? (await indexedDB.databases()).map((d) => d.name) : [];
      return { keys, dbs };
    });
    const shared = storage.keys.filter((k) => /^(b2b-|piano-hero-)/.test(k));
    check("Black storage keys use ph37b namespace", shared.length === 0 && storage.keys.some((k) => k.startsWith("ph37b-")), storage);
    check("Black IndexedDB is not bach-to-basics", !storage.dbs.includes("bach-to-basics"), storage.dbs);

    check("zero console errors", page.errors.length === 0, page.errors);
    await ctx.close();
  }

  // Hit shatter: play notes by clicking piano keys is hard. Use listen mode so arrival counts as hit.
  {
    const { ctx, page } = await open({ width: 915, height: 412 });
    await page.evaluate(() => localStorage.setItem("ph37b-play-mode", "listen"));
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.locator("[data-piano-keyboard] canvas").waitFor({ state: "attached", timeout: 30000 });
    await page.addStyleTag({ content: '[data-testid="portrait-guard"]{display:none!important}' });
    await openSong(page, "carol-of-the-bells");
    const ok = page.locator('[data-testid="pss-recommend-ok"]');
    if (await ok.count()) { await ok.click({ force: true }).catch(() => {}); await ok.waitFor({ state: "hidden", timeout: 4000 }).catch(() => {}); }
    const demo = page.locator("button", { hasText: /^Démo$|^Demo$/ }).first();
    if (await demo.isVisible().catch(() => false)) await demo.click();
    await page.waitForTimeout(5000);
    const dbg = await page.evaluate(() => window.__notes?.crystalDebug?.() ?? null);
    check("shatter and smoke spawn on hit", !!dbg && dbg.shattered > 0 && dbg.smokeSpawned > 0, dbg);
    await ctx.close();
  }

  {
    const { ctx, page } = await open({ width: 412, height: 915 });
    await page.evaluate(() => localStorage.setItem("ph37b-play-mode", "listen"));
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.locator("[data-piano-keyboard] canvas").waitFor({ state: "attached", timeout: 30000 });
    await page.addStyleTag({ content: '[data-testid="portrait-guard"]{display:none!important}' });
    await openSong(page, "carol-of-the-bells");
    const ok = page.locator('[data-testid="pss-recommend-ok"]');
    if (await ok.count()) { await ok.click({ force: true }).catch(() => {}); await ok.waitFor({ state: "hidden", timeout: 4000 }).catch(() => {}); }
    const demo = page.locator("button", { hasText: /^Démo$|^Demo$/ }).first();
    if (await demo.isVisible().catch(() => false)) await demo.click();
    let first = null;
    const t0 = Date.now();
    while (Date.now() - t0 < 20000) {
      const dbg = await page.evaluate(() => window.__notes?.crystalDebug?.() ?? null);
      if (dbg && dbg.shattered > 0) { first = Date.now(); break; }
      await page.waitForTimeout(80);
    }
    await page.waitForTimeout(700);
    const soon = await page.evaluate(() => window.__notes?.crystalDebug?.() ?? null);
    check("at least 10 spores within 1 s after a hit", !!first && !!soon && (soon.sporeAlive ?? 0) >= 10, { first, soon });
    await page.waitForTimeout(2000);
    const later = await page.evaluate(() => window.__notes?.crystalDebug?.() ?? null);
    check("at least 5 spores still alive 2 s after the hit", !!later && (later.sporeAlive ?? 0) >= 5, later);
    check("particles stay pooled and capped", !!later && later.particles <= 320, later);
    await ctx.close();
  }

  {
    const { ctx, page } = await open({ width: 915, height: 412 }, "reduce");
    await page.evaluate(() => localStorage.setItem("ph37b-play-mode", "listen"));
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.locator("[data-piano-keyboard] canvas").waitFor({ state: "attached", timeout: 30000 });
    await page.addStyleTag({ content: '[data-testid="portrait-guard"]{display:none!important}' });
    await openSong(page, "carol-of-the-bells");
    const ok = page.locator('[data-testid="pss-recommend-ok"]');
    if (await ok.count()) { await ok.click({ force: true }).catch(() => {}); await ok.waitFor({ state: "hidden", timeout: 4000 }).catch(() => {}); }
    await page.waitForTimeout(4500);
    const dbg = await page.evaluate(() => window.__notes?.crystalDebug?.() ?? null);
    check("reduced motion spawns zero shatter particles", !!dbg && dbg.smokeSpawned === 0 && dbg.particles === 0, dbg);
    await ctx.close();
  }

  {
    const { ctx, page } = await open({ width: 412, height: 915 });
    await openSong(page, "carol-of-the-bells");
    const gear = await page.evaluate(() => {
      const el = document.querySelector('button[aria-label="Ouvrir les réglages"], button[aria-label="Open settings"]');
      const r = el?.getBoundingClientRect();
      return r ? { left: r.left, right: r.right, vw: innerWidth } : null;
    });
    check("settings icon fully visible at 412x915", !!gear && gear.right <= gear.vw - 1 && gear.left >= 0, gear);
    await ctx.close();
  }
} catch (e) {
  check("test completed", false, String(e.stack || e));
} finally {
  await browser.close();
}
console.log(pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
