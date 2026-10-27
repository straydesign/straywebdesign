// Renders creative.html to feed-4x5.png (1080x1350) and feed-1x1.png (1080x1080) at 2x.
// Run: /opt/homebrew/opt/node@22/bin/node render.mjs   (uses installed Google Chrome, no Playwright download)
import pw from "/Users/tomsesler/projects/seacave-keystatic/node_modules/playwright/index.js";
import path from "node:path";
const { chromium } = pw;
const here = path.dirname(new URL(import.meta.url).pathname);
const b = await chromium.launch({ channel: "chrome" });
for (const [name, h, sq] of [["feed-4x5", 1350, false], ["feed-1x1", 1080, true]]) {
  const p = await b.newPage({ viewport: { width: 1080, height: h }, deviceScaleFactor: 2 });
  await p.goto("file://" + path.join(here, "creative.html"));
  if (sq) await p.evaluate(() => document.body.classList.add("sq"));
  await p.evaluate(() => document.fonts.ready);
  await p.waitForTimeout(600);
  await p.screenshot({ path: path.join(here, `${name}.png`) });
  console.log(name, "ok");
  await p.close();
}
await b.close();
