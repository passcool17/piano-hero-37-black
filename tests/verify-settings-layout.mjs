// Every settings row fits inside the settings panel, in French and English.
// Usage: node tests/verify-settings-layout.mjs <url> [--shots DIR] [--prefix NAME]
import { chromium } from "/workspace/stage-live/node_modules/playwright-core/index.mjs";
import { mkdirSync } from "node:fs";

const args = process.argv.slice(2);
const option = (n) => { const i = args.indexOf(n); return i < 0 ? null : args[i + 1]; };
const input = args.find((a) => a.startsWith("http"));
if (!input) {
  console.log("usage: node tests/verify-settings-layout.mjs <url> [--shots DIR] [--prefix NAME]");
  process.exit(2);
}
const base = input.endsWith("/") ? input : input + "/";
const shots = option("--shots");
const prefix = option("--prefix") || "after";
if (shots) mkdirSync(shots, { recursive: true });

let failed = 0;
const check = (name, ok, detail = "") => {
  if (!ok) failed++;
  console.log((ok ? "PASS " : "FAIL ") + name + (detail ? " — " + detail : ""));
};
const guard = setTimeout(() => { console.log("FAIL global timeout"); process.exit(1); }, 170000);
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome",
  args: ["--no-sandbox", "--autoplay-policy=no-user-gesture-required"],
});

async function measure(page) {
  return page.evaluate(() => {
    const visible = (e) => {
      const r = e.getBoundingClientRect();
      const cs = getComputedStyle(e);
      return r.width > 0 && r.height > 0 && cs.visibility !== "hidden" && cs.display !== "none";
    };
    const rows = [...document.querySelectorAll(".settings-row")].filter(visible);
    const issues = [];
    for (const row of rows) {
      const rr = row.getBoundingClientRect();
      const name = (row.innerText || row.textContent || "").trim().replace(/\s+/g, " ").slice(0, 65);
      const problems = [];
      if (row.scrollWidth > row.clientWidth) problems.push("row scrollWidth " + row.scrollWidth + " > " + row.clientWidth);
      const outside = (r) => r.left < rr.left - 1 || r.right > rr.right + 1 || r.top < rr.top - 1 || r.bottom > rr.bottom + 1;
      for (const el of row.querySelectorAll("*")) {
        if (!visible(el)) continue;
        const cs = getComputedStyle(el);
        if (el instanceof HTMLElement && el.clientWidth > 0 && el.scrollWidth > el.clientWidth &&
            !(el instanceof HTMLSelectElement) && !(el instanceof HTMLInputElement))
          problems.push(el.tagName.toLowerCase() + " scrollWidth " + el.scrollWidth + " > " + el.clientWidth);
        if (el instanceof HTMLElement && el.clientHeight > 0 && el.scrollHeight > el.clientHeight + 1 &&
            (cs.overflowY === "hidden" || cs.overflowY === "clip"))
          problems.push(el.tagName.toLowerCase() + " vertical clipping");
        if (outside(el.getBoundingClientRect())) problems.push(el.tagName.toLowerCase() + " outside row: " + (el.textContent || "").trim().slice(0, 35));
      }
      const walker = document.createTreeWalker(row, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        if (!n.textContent.trim() || !n.parentElement || !visible(n.parentElement)) continue;
        const range = document.createRange();
        range.selectNodeContents(n);
        for (const r of range.getClientRects()) {
          if (!r.width || !r.height) continue;
          if (outside(r)) { problems.push("text outside row: " + n.textContent.trim().slice(0, 40)); break; }
          let clipped = false;
          for (let a = n.parentElement; a; a = a.parentElement) {
            const cs = getComputedStyle(a);
            const ar = a.getBoundingClientRect();
            if ((cs.overflowX === "hidden" || cs.overflowX === "clip") && (r.left < ar.left - 1 || r.right > ar.right + 1)) {
              clipped = true; break;
            }
            if (a === row) break;
          }
          if (clipped) { problems.push("text clipped: " + n.textContent.trim().slice(0, 40)); break; }
        }
      }
      if (problems.length) issues.push({ row: name, problems: [...new Set(problems)].slice(0, 5) });
    }
    const tuning = document.querySelector('[data-testid="settings-pss-tuning"]');
    const tr = tuning?.closest(".settings-row");
    const left = tr?.firstElementChild?.getBoundingClientRect();
    return { rows: rows.length, issues, tuning: tuning?.textContent ?? null, descriptionWidth: left ? Math.round(left.width) : 0 };
  });
}

try {
  for (const [width, height] of [[1340, 800], [1920, 1080]]) {
    for (const lang of ["fr", "en"]) {
      const tag = width + "x" + height + " " + lang;
      const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: width === 1340, serviceWorkers: "block" });
      const page = await ctx.newPage();
      page.setDefaultTimeout(15000);
      const errors = [];
      page.on("pageerror", (e) => errors.push(String(e)));
      page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
      try {
        await page.goto(base + "?lang=" + lang, { waitUntil: "load" });
        await page.locator('[data-testid="start-song-picker"] [data-song-id="eternia"]').click();
        const ok = page.locator("[data-testid=pss-recommend-ok]");
        await ok.waitFor({ state: "visible", timeout: 4000 }).catch(() => undefined);
        if (await ok.count()) await ok.click();
        await page.waitForTimeout(800);
        const pause = page.locator('button.t-btn.primary[aria-label="Pause"]');
        if (await pause.count()) await pause.first().click();
        await page.locator('header button[aria-label="Réglages"], header button[aria-label="Ouvrir les réglages"], header button[aria-label="Open settings"]').first().click();
        const tuning = page.locator('[data-testid="settings-pss-tuning"]');
        await tuning.waitFor({ state: "visible" });
        await tuning.scrollIntoViewIfNeeded();
        await page.waitForTimeout(400);
        if (shots) await page.screenshot({ path: shots + "/" + prefix + "-settings-" + lang + "-" + width + "x" + height + ".png" });

        for (const mode of ["normal", "advanced"]) {
          if (mode === "advanced") {
            const adv = page.locator('[role="switch"][aria-label="Advanced controls"], [role="switch"][aria-label="Fonctions avancées"], input[aria-label="Advanced controls"], input[aria-label="Fonctions avancées"], button[aria-label="Advanced controls"], button[aria-label="Fonctions avancées"]').first();
            if (await adv.count()) {
              await adv.click();
              await page.waitForTimeout(400);
              check(tag + " advanced controls enabled", (await adv.getAttribute("aria-checked")) === "true");
            } else {
              check(tag + " advanced controls switch found", false);
              continue;
            }
          }
          const m = await measure(page);
          check(tag + " " + mode + ": all settings rows fit", m.rows > 0 && m.issues.length === 0,
            m.rows + " rows" + (m.issues.length ? "; " + JSON.stringify(m.issues) : ""));
          if (mode === "normal")
            check(tag + " tuning description has room", m.descriptionWidth >= 160, m.descriptionWidth + " px; " + m.tuning);
        }
        check(tag + " 0 console errors", errors.length === 0, errors.join(" | "));
      } catch (e) {
        check(tag, false, String(e).split("\n")[0]);
      } finally {
        await ctx.close();
      }
    }
  }
} finally {
  clearTimeout(guard);
  await browser.close();
}
console.log(failed ? "RESULT FAIL " + failed : "RESULT PASS");
process.exit(failed ? 1 : 0);
