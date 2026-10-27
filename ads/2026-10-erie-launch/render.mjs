// One Chrome run: shoots the site tiles (desktop 1280x800 and phone 390x844), then renders both creatives at 4:5 and 1:1, 2x.
// Run: /opt/homebrew/opt/node@22/bin/node render.mjs [--no-shoot] [--reshoot]   (installed Google Chrome, no Playwright download)
import pw from "/Users/tomsesler/projects/seacave-keystatic/node_modules/playwright/index.js";
import fs from "node:fs";
import path from "node:path";
const { chromium } = pw;
const here = path.dirname(new URL(import.meta.url).pathname);
const argv = process.argv.slice(2);

// The Butch's demo, reskinned on the fly so the ad shows a nameless breakfast place (Tom 10-27: "change the color scheme and logo, say demo breakfast place").
const DEMO_CSS = `
:root{--blue:#1f5a3a!important;--blue-ink:#1f5a3a!important;--sign-blue:#1f5a3a!important;--red:#d9772b!important;--red-ink:#d9772b!important;--lunch:#d9772b!important;--breakfast:#e8efe4!important}
.bar{--sign-blue:#1f5a3a}
.barLogo svg{display:none!important}
.barLogo .demoMark{display:block;font-family:Georgia,"Times New Roman",serif;font-style:italic;font-weight:700;font-size:clamp(40px,6vw,72px);line-height:1;letter-spacing:-.01em;color:#fff8ee;padding:14px 0 6px}
.barLogo .demoMark small{display:block;font-style:normal;font-weight:400;font-size:.36em;letter-spacing:.22em;text-transform:uppercase;margin-top:6px;color:#f3d9a4}
`;
async function demoReskin(p) {
  await p.addStyleTag({ content: DEMO_CSS });
  await p.evaluate(() => {
    const logo = document.querySelector(".barLogo");
    if (logo) {
      logo.setAttribute("aria-label", "Breakfast Place");
      const m = document.createElement("span");
      m.className = "demoMark";
      m.innerHTML = "Breakfast Place<small>Diner · Erie</small>";
      logo.appendChild(m);
    }
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const subs = [[/Butch['’]s Place Family Restaurant/g, "Breakfast Place"], [/Butch['’]s Place/g, "Breakfast Place"], [/Butch['’]s/gi, "Breakfast Place"], [/\(814\)\s?835-3372/g, "(814) 555-0142"], [/835-3372/g, "555-0142"]];
    let n;
    while ((n = walk.nextNode())) for (const [re, to] of subs) if (re.test(n.nodeValue)) n.nodeValue = n.nodeValue.replace(re, to);
    for (const a of document.querySelectorAll('a[href^="tel:"]')) a.setAttribute("href", "tel:+18145550142");
  });
}

const SHOTS = [
  // name, url, viewport, reskin
  ["seacave", "https://seacaveinc.com/", "desk"],
  ["piff", "https://presqueislefishandfarm.com/", "desk"],
  ["andys", "https://andyspub.com/", "desk"],
  ["demo-breakfast", "https://share.straywebdesign.co/butchs-bb9fb2/", "desk", true],
  ["phone-seacave", "https://seacaveinc.com/", "phone"],
  ["phone-andys", "https://andyspub.com/", "phone"],
  ["phone-piff", "https://presqueislefishandfarm.com/", "phone"],
];
const VIEW = {
  desk: { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, reducedMotion: "reduce" },
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, reducedMotion: "reduce" },
};

const b = await chromium.launch({ channel: "chrome" });
if (!argv.includes("--no-shoot")) {
  for (const [n, u, v, reskin] of SHOTS) {
    const out = path.join(here, "tiles", `${n}.png`);
    if (fs.existsSync(out) && !argv.includes("--reshoot")) continue;
    const p = await b.newPage(VIEW[v]);
    try { await p.goto(u, { waitUntil: "networkidle", timeout: 45000 }); } catch { console.log(n, "timeout, shooting anyway"); }
    if (reskin) await demoReskin(p);
    await p.waitForTimeout(1500);
    await p.screenshot({ path: out });
    console.log("shot", n, "ok");
    await p.close();
  }
}
for (const [file, tag] of [["creative.html", "a"], ["creative-b.html", "b"], ["creative-c.html", "c"]]) {
  for (const [size, h, sq] of [["4x5", 1350, false], ["1x1", 1080, true]]) {
    const p = await b.newPage({ viewport: { width: 1080, height: h }, deviceScaleFactor: 2 });
    await p.goto("file://" + path.join(here, file));
    if (sq) await p.evaluate(() => document.body.classList.add("sq"));
    await p.evaluate(() => document.fonts.ready);
    await p.waitForTimeout(600);
    await p.screenshot({ path: path.join(here, `${tag}-${size}.png`) });
    console.log(tag, size, "ok");
    await p.close();
  }
}
await b.close();
