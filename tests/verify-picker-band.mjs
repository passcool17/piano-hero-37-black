// The Chansons picker band stays opaque and above the scrolling song cards.
// Usage: node tests/verify-picker-band.mjs <url> [--shots DIR] [--prefix before|after|live]
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";

const require = createRequire(import.meta.url);
let chromium;
for (const c of [process.env.PLAYWRIGHT_MODULE, "playwright-core", "playwright", "/workspace/stage-live/node_modules/playwright-core/index.js"].filter(Boolean)) {
  try {
    const m = require(c);
    chromium = m.chromium ?? m.default?.chromium;
    if (chromium) break;
  } catch { /* try the next one */ }
}
if (!chromium) throw new Error("Playwright not found");

const args = process.argv.slice(2);
const option = (name) => {
  const i = args.indexOf(name);
  return i < 0 ? null : args[i + 1];
};
const shots = option("--shots");
const prefix = option("--prefix") || "after";
const input = args.find((a, i) => a.startsWith("http") && args[i - 1] !== "--shots");
if (!input) {
  console.log("usage: node tests/verify-picker-band.mjs <url> [--shots DIR] [--prefix NAME]");
  process.exit(2);
}
const base = input.endsWith("/") ? input : input + "/";
if (shots) mkdirSync(shots, { recursive: true });

let failed = 0;
const check = (name, ok, detail = "") => {
  if (!ok) failed++;
  console.log((ok ? "PASS " : "FAIL ") + name + (detail ? " — " + detail : ""));
};
const guard = setTimeout(() => { console.log("FAIL global timeout"); process.exit(1); }, 170000);
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome",
  args: ["--no-sandbox"],
});

try {
  for (const [width, height] of [[1340, 800], [1920, 1080]]) {
    for (const lang of ["fr", "en"]) {
      const ctx = await browser.newContext({ viewport: { width, height }, serviceWorkers: "block" });
      const page = await ctx.newPage();
      page.setDefaultTimeout(15000);
      const errors = [];
      page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
      page.on("pageerror", (e) => errors.push(String(e)));
      try {
        await page.goto(base + "?lang=" + lang, { waitUntil: "load" });
        const picker = page.locator('[data-testid="start-song-picker"]');
        await picker.waitFor({ state: "visible" });
        await page.waitForTimeout(400);
        for (const position of ["middle", "bottom"]) {
          const tag = width + "x" + height + "-" + lang + "-" + position;
          const result = await page.evaluate(async (position) => {
            const dialog = document.querySelector('[data-testid="start-song-picker"]');
            const scroller = dialog.querySelector("[data-home-scroll]");
            const band = scroller.querySelector('[data-testid="home-bar"]');
            const max = scroller.scrollHeight - scroller.clientHeight;
            scroller.scrollTop = position === "middle" ? Math.round(max / 2) : max;
            await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

            const s = scroller.getBoundingClientRect();
            const b = band.getBoundingClientRect();
            const misses = [];
            let points = 0;
            // From the very top of the scrolling area to the bottom of the band,
            // across the full width: no gap may let a card show through.
            const right = s.left + scroller.clientLeft + scroller.clientWidth;
            for (const y of [s.top + 1, s.top + 6, b.top + 2, b.top + b.height / 2, b.bottom - 2]) {
              for (let i = 0; i <= 12; i++) {
                const x = s.left + scroller.clientLeft + 1 + (right - s.left - scroller.clientLeft - 3) * i / 12;
                const hit = document.elementFromPoint(x, y);
                points++;
                if (!hit || !band.contains(hit)) {
                  misses.push(Math.round(x) + "," + Math.round(y) + ":" +
                    (hit?.closest("[data-song-id]") ? "card" : hit?.getAttribute("data-testid") || hit?.tagName || "none"));
                }
              }
            }

            const canvas = document.createElement("canvas");
            canvas.width = canvas.height = 1;
            const g = canvas.getContext("2d", { willReadFrequently: true });
            const rgba = (color) => {
              g.clearRect(0, 0, 1, 1);
              g.fillStyle = "transparent";
              g.fillStyle = color;
              g.fillRect(0, 0, 1, 1);
              return Array.from(g.getImageData(0, 0, 1, 1).data);
            };
            const style = getComputedStyle(band);
            const behind = getComputedStyle(band, "::before");
            const background = rgba(style.backgroundColor);
            const cover = behind.content !== "none" ? rgba(behind.backgroundColor) : null;
            const modal = rgba(getComputedStyle(dialog).backgroundColor);

            // The check is meaningful only if cards are actually underneath the band.
            scroller.scrollTop = Math.max(0, scroller.scrollTop);
            const overlapping = [...scroller.querySelectorAll("[data-song-id]")].filter((card) => {
              const c = card.getBoundingClientRect();
              return c.top < b.bottom && c.bottom > s.top;
            }).length;
            return {
              scrollTop: scroller.scrollTop,
              max,
              points,
              misses,
              background,
              cover,
              modal,
              opacity: style.opacity,
              zIndex: style.zIndex,
              overlapping,
              bandTop: Math.round(b.top - s.top),
              horizontalOverflow: Math.max(scroller.scrollWidth - scroller.clientWidth, band.scrollWidth - band.clientWidth),
            };
          }, position);
          check(tag + " no horizontal overflow", result.horizontalOverflow <= 1, result.horizontalOverflow + " px");
          if (shots) await page.screenshot({ path: shots + "/" + prefix + "-" + tag + ".png" });
          const scrolled = position === "middle"
            ? result.scrollTop > 0 && result.scrollTop < result.max
            : Math.abs(result.scrollTop - result.max) <= 1;
          check(tag + " scrolled", scrolled, Math.round(result.scrollTop) + "/" + result.max);
          check(tag + " band on top everywhere", result.misses.length === 0,
            result.misses.length + "/" + result.points + " points missed " + result.misses.slice(0, 5).join(" "));
          check(tag + " opaque background matching modal",
            result.background[3] === 255 &&
            result.opacity === "1" &&
            (!result.cover || (result.cover[3] === 255 && result.cover.join() === result.modal.join())),
            JSON.stringify({ background: result.background, cover: result.cover, modal: result.modal, zIndex: result.zIndex, bandTop: result.bandTop }));
        }
        check(width + "x" + height + "-" + lang + " 0 console errors", errors.length === 0, errors.join(" | "));
      } catch (e) {
        check(width + "x" + height + "-" + lang, false, String(e));
      } finally {
        await ctx.close();
      }
    }
  }
} finally {
  clearTimeout(guard);
  await browser.close();
}
process.exit(failed ? 1 : 0);
