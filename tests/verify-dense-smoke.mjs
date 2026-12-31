// Dense-passage smoke check. Forces the desktop (high) tier so slow test machines still test it.
// Usage: node tests/verify-dense-smoke.mjs <url> [before-or-after.png] [1920x1080|1340x800|all]

import { chromium } from "/workspace/stage-live/node_modules/playwright-core/index.mjs";
const url = process.argv[2];
const prefix = process.argv[3] || "";
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
if (process.argv[4] === "all") {
  await browser.close();
  const { spawnSync } = await import("node:child_process");
  let failed=false;
  for (const size of ["1920x1080","1340x800"]) {
    const r=spawnSync(process.execPath,[process.argv[1],url,size==="1920x1080"?prefix:"",size],{stdio:"inherit",env:process.env});
    if(r.status!==0)failed=true;
  }
  process.exit(failed?1:0);
}
const [width,height]=(process.argv[4]||"1920x1080").split("x").map(Number);
const tier=process.env.TIER||"high";
const song=process.env.SONG||"carol-of-the-bells";
const ctx = await browser.newContext({ viewport: { width, height }, serviceWorkers: "block" });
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
const btn = page.locator('.builtin-songs > button[data-song-id="' + song + '"]');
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

await page.waitForFunction(()=>window.__notes,null,{timeout:15000});
await page.evaluate(tier=>{
 const n=window.__notes;
 if(tier!=="auto"){
  Object.defineProperty(n,"qualityTier",{get:()=>tier,set:()=>{},configurable:true});
  Object.defineProperty(n,"particleScale",{get:()=>1,set:()=>{},configurable:true});
 }
},tier);
const demo=page.locator("button",{hasText:/^Démo$|^Demo$/}).first();
if(await demo.isVisible().catch(()=>false))await demo.click({force:true});
const samples=[];
let best=null,bestScore=-1;
for(const clock of [3,5,7,9]){
 await page.waitForFunction(c=>window.__notes.clock>=c,clock,{timeout:25000,polling:50});
 const d=await page.evaluate(()=>{
  const n=window.__notes;
  const smoke=n.particles.filter(p=>p.kind==="smoke");
  let peak=0,above=0,above20=0,count=0,sum=0;
  if(smoke.some(p=>p.sprite)){
   const canvas=n.app.renderer.extract.canvas({target:n.smokeLayer,resolution:0.5,clearColor:"#000000",antialias:false});
   const c=document.createElement("canvas");c.width=canvas.width;c.height=canvas.height;
   const ctx=c.getContext("2d");ctx.drawImage(canvas,0,0);
   const data=ctx.getImageData(0,0,c.width,c.height).data;
   for(let i=0;i<data.length;i+=4){
    const l=.2126*data[i]+.7152*data[i+1]+.0722*data[i+2];
    peak=Math.max(peak,l);sum+=l;
    if(l>=30)above++;
    if(l>=20)above20++;
   }
  }
  const screen=n.opts.width*n.opts.height*.25;
  return {clock:+n.clock.toFixed(2),tier:n.qualityTier,smoke:smoke.length,
   spores:n.particles.filter(p=>p.kind==="spore").length,
   peak:+peak.toFixed(1),
   above30Pct:+(100*above/screen).toFixed(2),
   above20Pct:+(100*above20/screen).toFixed(2),
   blend:String(n.smokeLayer.blendMode)};
 });
 samples.push(d);
}
if(prefix)await page.screenshot({path:prefix});
console.log(JSON.stringify({url,width,height,song,samples}));

const limits={peak:80,above30Pct:7,smoke:process.env.TIER==="tablet"?12:32};
const ok=samples.length===4 && samples.every(d=>d.smoke>0 && d.smoke<=limits.smoke && d.peak<=limits.peak && d.above30Pct<=limits.above30Pct);
console.log((ok?"PASS ":"FAIL ")+"dense smoke at "+width+"x"+height+" — limits "+JSON.stringify(limits));
if(!ok)process.exitCode=1;
await browser.close();
