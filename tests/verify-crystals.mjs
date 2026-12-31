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
check("share description says 58 songs", /58 songs/.test(html) && !/12 chansons faciles/.test(html));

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
    const pixels = await page.evaluate(() => {
      const n = window.__notes;
      const bar = n && [...n.active.values()].find((b) => b.crystal && b.crystal.texture?.source?.resource instanceof HTMLCanvasElement);
      if (!bar) return null;
      const c = bar.crystal.texture.source.resource;
      const ctx = c.getContext("2d");
      const img = ctx.getImageData(0, 0, c.width, c.height).data;
      const sumAt = (x, y) => {
        const i = (Math.max(0, Math.min(c.height - 1, y)) * c.width + Math.max(0, Math.min(c.width - 1, x))) * 4;
        if (img[i + 3] < 40) return 0;
        return img[i] + img[i + 1] + img[i + 2];
      };
      const y = Math.round(c.height * 0.5);
      let edge = 0;
      for (let x = 0; x < Math.round(c.width * 0.18); x++) edge = Math.max(edge, sumAt(x, y));
      for (let x = Math.round(c.width * 0.82); x < c.width; x++) edge = Math.max(edge, sumAt(x, y));
      const centre = sumAt(Math.round(c.width * 0.5), Math.round(c.height * 0.42));
      return { edge, centre, w: c.width, h: c.height };
    });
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
      const alphaAt = (x, y) => ctx.getImageData(Math.max(0, Math.min(c.width - 1, Math.round(x))), Math.max(0, Math.min(c.height - 1, Math.round(y))), 1, 1).data[3];
      const widthAt = (fy) => {
        const y = Math.round(fy * (c.height - 1));
        let left = -1, right = -1;
        for (let x = 0; x < c.width; x++) {
          if (alphaAt(x, y) > 40) { if (left < 0) left = x; right = x; }
        }
        return left < 0 ? 0 : right - left + 1;
      };
      return {
        w: c.width, h: c.height,
        tl: pix(0.02, 0.015), tr: pix(0.98, 0.015), bl: pix(0.02, 0.985), br: pix(0.98, 0.985),
        centre: pix(0.5, 0.4),
        widths: [widthAt(0.25), widthAt(0.5), widthAt(0.75)], topWidth: widthAt(0.12),
      };
    });
    const widths = texCorner?.widths ?? [];
    const wMax = Math.max(...widths, 1);
    const wMin = widths.length ? Math.min(...widths) : 0;
    check(
      "emerald cut: chamfered corners transparent, centre opaque, sides parallel",
      !!texCorner && texCorner.tl.a < 20 && texCorner.tr.a < 20 && texCorner.bl.a < 20 && texCorner.br.a < 20 && texCorner.centre.a > 180 && widths.length === 3 && (wMax - wMin) / wMax <= 0.05 && (texCorner.topWidth ?? 0) >= (widths[1] ?? 1) * 0.85,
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
    const { ctx, page } = await open({ width: 1340, height: 800 });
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
    await page.waitForTimeout(1000);
    const soon = await page.evaluate(() => window.__notes?.crystalDebug?.() ?? null);
    check("at least 40 spores about 1 s after a hit", !!first && !!soon && (soon.sporeAlive ?? 0) >= 40, { first, soon });
    await page.waitForTimeout(2000);
    const mid = await page.evaluate(() => window.__notes?.crystalDebug?.() ?? null);
    check("smoke still present about 3 s after a hit", !!mid && (mid.smokeAlive ?? 0) > 0, mid);
    await page.waitForTimeout(1500);
    const later = await page.evaluate(() => window.__notes?.crystalDebug?.() ?? null);
    check("at least 20 spores still alive about 4.5 s after a hit", !!later && (later.sporeAlive ?? 0) >= 20, later);
    check("particles stay pooled and capped", !!later && later.particles <= 2200, later);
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
  {
    const { ctx, page } = await open({ width: 1340, height: 800 });
    await page.evaluate(() => localStorage.setItem("ph37b-play-mode", "listen"));
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.locator("[data-piano-keyboard] canvas").waitFor({ state: "attached", timeout: 30000 });
    await openSong(page, "carol-of-the-bells");
    await page.waitForTimeout(800);
    const stickers = await page.evaluate(() => {
      const el = document.querySelector("[data-stickers]");
      if (!el) return null;
      const data = JSON.parse(el.getAttribute("data-stickers") || "null");
      const keys = (data?.keys || []).filter((k) => k.background && !String(k.label).includes("#"));
      const lum = (hex) => {
        const n = parseInt(String(hex).replace("#", ""), 16);
        const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
        const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
        return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
      };
      const contrast = (a, b) => {
        const L1 = lum(a), L2 = lum(b);
        const hi = Math.max(L1, L2), lo = Math.min(L1, L2);
        return (hi + 0.05) / (lo + 0.05);
      };
      const rows = keys.map((k) => ({
        label: k.label,
        background: k.background,
        textColor: k.textColor,
        originalColor: k.color,
        outlineColor: k.outlineColor ?? null,
        outlineWidth: k.outlineWidth ?? null,
        contrast: k.outlineColor ? +contrast(k.outlineColor, k.background).toFixed(2) : 0,
      }));
      return rows;
    });
    const ok = Array.isArray(stickers) && stickers.length > 0 && stickers.every((k) =>
      k.background === "#808b98" && k.textColor === k.originalColor &&
      k.outlineWidth >= 1.5 && k.outlineWidth <= 2 && k.contrast >= 4.5);
    check("white-key grey tiles restore original letters with 1.5–2 px outline contrast >= 4.5", ok, stickers && stickers.slice(0, 8));
    await ctx.close();
  }

  // Smoke extent and brightness for a repeatable single hit, compared with 0192cea.
  {
    const { ctx, page } = await open({ width: 1340, height: 800 });
    await page.evaluate(() => localStorage.setItem("ph37b-play-mode", "listen"));
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.locator("[data-piano-keyboard] canvas").waitFor({ state: "attached", timeout: 30000 });
    await openSong(page, "carol-of-the-bells");
    const ok = page.locator('[data-testid="pss-recommend-ok"]');
    if (await ok.isVisible().catch(() => false)) await ok.click({ force: true });
    const demo = page.locator("button", { hasText: /^Démo$|^Demo$/ }).first();
    if (await demo.isVisible().catch(() => false)) await demo.click({ force: true });
    await page.evaluate(() => {
 const tier="tablet";
 (async()=>{
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  const t0=performance.now();
  while(performance.now()-t0<15000){
   const n=window.__notes;
   if(n&&n.clock>0.15&&[...n.active.values()].some(b=>b.note))break;
   await wait(30);
  }
  const n=window.__notes;
  for(const name of ["spawnSmoke","spawnSpores","spawnFragments","trickleHold","spawnTrail","spawnBurst"]){
   const original=n[name];
   n[name]=function(...args){if(window.__allowSingleHit)return original.apply(n,args);};
  }
  n.clearParticles();
  n.qualityTier=tier;
  const cx=n.opts.width/2, cy=n.opts.height-6;
  let seed=1234567;
  const random=Math.random;
  Math.random=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
  window.__allowSingleHit=true;
  try { n.spawnSmoke(cx,cy,40,0xffd452); }
  finally { Math.random=random; window.__allowSingleHit=false; }
  const start=performance.now();
  const smoke=n.particles.filter(p=>p.kind==="smoke");
  await wait(Math.max(0,start+2500-performance.now()));
  await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
  const alive=smoke.filter(p=>n.particles.includes(p)&&p.sprite);
  const left=Math.min(...alive.map(p=>p.x-p.sprite.width/2));
  const right=Math.max(...alive.map(p=>p.x+p.sprite.width/2));
  const top=Math.min(...alive.map(p=>p.y-p.sprite.height/2));
  const bottom=Math.max(...alive.map(p=>p.y+p.sprite.height/2));
  // Draw on an opaque black background to measure the light actually displayed.
  const canvas=n.app.renderer.extract.canvas({target:n.smokeLayer,resolution:1,clearColor:'#000000',antialias:false});
  const c=document.createElement("canvas");
  c.width=canvas.width;c.height=canvas.height;
  const ctx=c.getContext("2d");
  ctx.drawImage(canvas,0,0);
  const data=ctx.getImageData(0,0,c.width,c.height).data;
  let peak=0,peakAlpha=0,sum=0,count=0;
  let minX=c.width,minY=c.height,maxX=-1,maxY=-1;
  for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++){
   const i=(y*c.width+x)*4;
   const a=1;
   const lum=(0.2126*data[i]+0.7152*data[i+1]+0.0722*data[i+2])*a;
   peak=Math.max(peak,lum);peakAlpha=Math.max(peakAlpha,data[i+3]);sum+=lum;
   if(lum>=1){
    count++;minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);
   }
  }
  window.__smoke={
   tier,elapsed:+((performance.now()-start)/1000).toFixed(3),
   count:smoke.length,alive:alive.length,
   sizes:alive.map(p=>+p.sprite.width.toFixed(1)),
   alpha:alive.map(p=>+p.sprite.alpha.toFixed(3)),
   bbox:{width:+(right-left).toFixed(2),height:+(bottom-top).toFixed(2)},
   pixels:{width:maxX-minX+1,height:maxY-minY+1,count,
    peakLuminance:+peak.toFixed(2),peakAlpha,totalLuminance:Math.round(sum)}
  };
 })().catch(e=>window.__smoke={error:String(e.stack||e)});
    });
    await page.waitForFunction(() => window.__smoke, null, { timeout: 30000 });
    const sm = await page.evaluate(() => window.__smoke);
    if (sm) delete sm.isolated;
    const baseline = { width: 117.79, height: 111.36, peak: 40.77 };
    check(
      "smoke at t+2.5 s is at least 1.8x wider and taller than 0192cea without a brighter peak",
      !!sm && sm.alive > 0 && sm.bbox.width >= baseline.width * 1.8 &&
        sm.bbox.height >= baseline.height * 1.8 &&
        sm.pixels.width >= baseline.width * 1.6 && sm.pixels.height >= baseline.height * 1.6 &&
        sm.pixels.peakLuminance > 0 && sm.pixels.peakLuminance <= baseline.peak,
      sm ? { elapsed: sm.elapsed, count: sm.count, bbox: sm.bbox, pixels: sm.pixels, error: sm.error } : sm,
    );
    await ctx.close();
  }

  // Track one hit after other notes have already filled the stage, during normal playback.
  {
    const { ctx, page } = await open({ width: 1340, height: 800 });
    await page.evaluate(() => localStorage.setItem("ph37b-play-mode", "listen"));
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.locator("[data-piano-keyboard] canvas").waitFor({ state: "attached", timeout: 30000 });
    await page.addStyleTag({ content: '[data-testid="portrait-guard"]{display:none!important}' });
    await openSong(page, "carol-of-the-bells");
    const ok = page.locator('[data-testid="pss-recommend-ok"]');
    if (await ok.count()) { await ok.click({ force: true }).catch(() => {}); await ok.waitFor({ state: "hidden", timeout: 4000 }).catch(() => {}); }
    const pending = page.evaluate(async () => {
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      const ready = performance.now();
      while (!window.__notes && performance.now() - ready < 10000) await wait(30);
      const n = window.__notes;
      if (!n) return null;
      let spores = [], smoke = [], start = 0, selected = false;
      const smokeBefore = n.spawnSmoke;
      const sporesBefore = n.spawnSpores;
      n.spawnSmoke = function (...args) {
        const before = new Set(n.particles);
        const result = smokeBefore.apply(n, args);
        if (!selected && n.clock >= 4) {
          smoke = n.particles.filter((p) => p.kind === "smoke" && !before.has(p));
        }
        return result;
      };
      n.spawnSpores = function (...args) {
        const before = new Set(n.particles);
        const result = sporesBefore.apply(n, args);
        if (!selected && n.clock >= 4 && smoke.length > 0) {
          selected = true;
          start = performance.now();
          spores = n.particles.filter((p) => p.kind === "spore" && !before.has(p));
        }
        return result;
      };
      const t0 = performance.now();
      while (!selected && performance.now() - t0 < 20000) await wait(30);
      n.spawnSpores = sporesBefore;
      n.spawnSmoke = smokeBefore;
      if (!selected) return null;
      const initial = { spores: spores.length, smoke: smoke.length };
      await wait(Math.max(0, start + 4800 - performance.now()));
      const current = new Set(n.particles);
      const alive = spores.filter((p) => current.has(p) && p.sprite?.visible && p.sprite.alpha > 0).length;
      const smokeAlive = smoke.filter((p) => current.has(p) && p.sprite?.visible && p.sprite.alpha > 0).length;
      const elapsed = +((performance.now() - start) / 1000).toFixed(2);
      await wait(Math.max(0, start + 5800 - performance.now()));
      const end = new Set(n.particles);
      return {
        tier: n.qualityTier,
        initial,
        elapsed,
        alive,
        smokeAlive,
        afterEnd: spores.filter((p) => end.has(p)).length + smoke.filter((p) => end.has(p)).length,
        total: n.particles.length,
        cap: n.crystalDebug().particleCap,
      };
    });
    const demo = page.locator("button", { hasText: /^Démo$|^Demo$/ }).first();
    if (await demo.isVisible().catch(() => false)) await demo.click({ force: true });
    const life = await pending;
    check(
      "spores and smoke from one hit remain visible at t+4.8 s and end by t+5.8 s",
      !!life && life.initial.spores > 0 && life.alive > 0 && life.smokeAlive > 0 && life.afterEnd === 0 && life.total <= life.cap,
      life,
    );
    await ctx.close();
  }

} catch (e) {
  check("test completed", false, String(e.stack || e));
} finally {
  await browser.close();
}
console.log(pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
