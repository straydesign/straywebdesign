#!/usr/bin/env node
/**
 * Writes the visible words of the public pages to a JSON file, so two builds
 * can be compared: wrapping a string in <T> must not change a single character.
 *
 *   node scripts/site-text/capture-text.mjs http://localhost:5232 out.json
 *   node scripts/site-text/capture-text.mjs --diff before.json after.json
 */
import { launchBrowser } from "./browser.mjs";
import { readFile, writeFile } from "node:fs/promises";

const args = process.argv.slice(2);

if (args[0] === "--diff") {
  const [a, b] = await Promise.all(args.slice(1, 3).map(async (f) => JSON.parse(await readFile(f, "utf8"))));
  const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])];
  const different = keys.filter((k) => a[k] !== b[k]);
  console.log(`${keys.length} blocks compared, ${different.length} different`);
  different.forEach((k) => console.log(`DIFFERENT  ${k}`));
  process.exit(different.length === 0 ? 0 : 1);
}

const [base, out] = args;
if (!base || !out) {
  console.error("usage: capture-text.mjs <baseUrl> <out.json>  |  --diff a.json b.json");
  process.exit(2);
}

const ROUTES = ["/", "/book", "/privacy"];
const WIDTHS = [1440, 390];
const browser = await launchBrowser();
const blocks = {};
for (const width of WIDTHS) {
  const ctx = await browser.newContext({ viewport: { width, height: 900 }, reducedMotion: "reduce" });
  const page = await ctx.newPage();
  for (const route of ROUTES) {
    await page.goto(base + route, { waitUntil: "load" });
    await page.waitForTimeout(1500);
    const seen = await page.evaluate(() =>
      Object.fromEntries(
        ["header", "main", "footer"].flatMap((tag) => {
          const el = document.querySelector(tag);
          return el ? [[`${tag}.innerText`, el.innerText], [`${tag}.textContent`, el.textContent]] : [];
        }),
      ),
    );
    Object.entries(seen).forEach(([k, v]) => {
      blocks[`${width} ${route} ${k}`] = v;
    });
  }
  await ctx.close();
}
await browser.close();
await writeFile(out, JSON.stringify(blocks, null, 2) + "\n");
console.log(`${Object.keys(blocks).length} blocks written to ${out}`);
