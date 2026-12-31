// Browser check: smoke and spores render behind notes; base smoke alpha is 0.161.
// Usage: node tests/verify-particles-behind.mjs <url> [screenshot.png] [tablet|high]
import assert from "node:assert/strict";

import { chromium } from "/workspace/stage-live/node_modules/playwright-core/index.mjs";
const url = process.argv[2];
if (!url) throw new Error("Usage: node tests/verify-particles-behind.mjs <url> [screenshot] [tablet|high]");
const prefix = process.argv[3] || "";
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const ctx = await browser.newContext({ viewport: { width: 1340, height: 800 }, serviceWorkers: "block" });
await ctx.route("**/assets/index-*.js", async (route) => {
  const res = await route.fetch();
  let body = await res.text();
  const re = /async init\(([\w$]+)\)\{(?:[\s\S]{0,400}?)await this\.app\.init\(/;
  if (re.test(body)) body = body.replace(re, (m) => m.replace("{", "{window.__notes=this;"));
  const headers = { ...res.headers() };
  delete headers["content-encoding"]; delete headers["content-length"];
  await route.fulfill({ status: res.status(), headers, body });
});
const page = await ctx.newPage();
await page.goto(url + "?lang=fr", { waitUntil: "domcontentloaded", timeout: 30000 });
await page.locator("[data-piano-keyboard] canvas").waitFor({ state: "attached", timeout: 30000 });
await page.addStyleTag({ content: '[data-testid="portrait-guard"]{display:none!important}' });
await page.evaluate(() => localStorage.setItem("ph37b-play-mode", "listen"));
await page.reload({ waitUntil: "domcontentloaded" });
await page.locator("[data-piano-keyboard] canvas").waitFor({ state: "attached", timeout: 30000 });
await page.addStyleTag({ content: '[data-testid="portrait-guard"]{display:none!important}' });
const btn = page.locator('.builtin-songs > button[data-song-id="carol-of-the-bells"]');
if (!(await btn.isVisible().catch(() => false))) {
  const songs = page.locator('[data-testid="song-switcher"] button', { hasText: /Chansons|Songs/ }).first();
  if (await songs.isVisible().catch(() => false)) await songs.click({ force: true });
}
await btn.waitFor({ state: "visible", timeout: 20000 });
await btn.click({ force: true });
await page.waitForTimeout(400);
for (let k = 0; k < 8; k++) {
  const ok = page.locator('[data-testid="pss-recommend-ok"]');
  if (await ok.isVisible().catch(() => false)) { await ok.click({ force: true }); break; }
  await page.waitForTimeout(150);
}
const demo = page.locator("button", { hasText: /^Démo$|^Demo$/ }).first();
if (await demo.isVisible().catch(() => false)) await demo.click({ force: true });



const fs = await import("node:fs");
const tier = process.argv[4] || "tablet";
await page.evaluate((tier) => {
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
  try { n.spawnSmoke(cx,cy,40,0xffd452); n.spawnSpores(cx,cy,40,0xffd452); }
  finally { Math.random=random; window.__allowSingleHit=false; }
  const start=performance.now();
  const smoke=n.particles.filter(p=>p.kind==="smoke");
  await wait(Math.max(0,start+1000-performance.now()));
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
   depth:(()=>{
     const stage=n.app.stage;
     const bar=[...n.active.values()].find(b=>b.note) || n.pool[0];
     let note=bar.container;
     while(note.parent && note.parent!==stage) note=note.parent;
     const order=[...stage.children];
     if(stage.sortableChildren) order.sort((a,b)=>a.zIndex-b.zIndex);
     const top=o=>{while(o&&o.parent&&o.parent!==stage)o=o.parent;return order.indexOf(o);};
     const spores=n.particles.filter(p=>p.kind==="spore"&&p.sprite);
     return {
       smoke:alive.length?top(alive[0].sprite): -1,
       spores:spores.length?top(spores[0].sprite):-1,
       notes:order.indexOf(note),
       background:order.indexOf(n.skyLayer),
       grid:order.indexOf(n.gridLayer),
       sporesCount:spores.length,
       allParticlesBehind:[...alive,...spores].every(p=>top(p.sprite)<order.indexOf(note)),
       opacities:alive.map(p=>p.smokeOpacity??1)
     };
   })(),

   tier,elapsed:+((performance.now()-start)/1000).toFixed(3),
   count:smoke.length,alive:alive.length,
   sizes:alive.map(p=>+p.sprite.width.toFixed(1)),
   alpha:alive.map(p=>+p.sprite.alpha.toFixed(3)),
   bbox:{width:+(right-left).toFixed(2),height:+(bottom-top).toFixed(2)},
   pixels:{width:maxX-minX+1,height:maxY-minY+1,count,
    peakLuminance:+peak.toFixed(2),peakAlpha,totalLuminance:Math.round(sum)},
   isolated:c.toDataURL("image/png")
  };
 })().catch(e=>window.__smoke={error:String(e.stack||e)});
 },tier);
await page.waitForFunction(()=>window.__smoke,null,{timeout:30000,polling:20});
if(prefix) await page.screenshot({path:prefix});
const result=await page.evaluate(()=>window.__smoke);
delete result.isolated;
console.log(JSON.stringify(result));
await browser.close();
if(result.error)throw new Error(result.error);
const d=result.depth;
 assert.ok(result.alive>0&&d.sporesCount>0,"Smoke and spores must be present");
 assert.ok(d.smoke<d.notes&&d.spores<d.notes&&d.allParticlesBehind,"Smoke and spores must render behind notes");
 assert.ok(d.smoke>d.background&&d.spores>d.background&&d.smoke>d.grid&&d.spores>d.grid,"Particles must remain above background and grid");
 for(let i=0;i<result.alpha.length;i++){
   const expected=Number((0.161*d.opacities[i]).toFixed(3));
   assert.ok(Math.abs(result.alpha[i]-expected)<=0.001,"Smoke alpha must be 0.161 times its density factor: "+result.alpha[i]);
   assert.ok(Math.abs(result.alpha[i]/d.opacities[i]-0.161)<=0.0015,"Base smoke alpha must be 0.161");
 }
