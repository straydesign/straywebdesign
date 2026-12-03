#!/usr/bin/env node
/**
 * End-to-end proof for the in-place wording editor, against a PRODUCTION build
 * running on the local file backend (no KV env).
 *
 *   MANAGE_SESSION_SECRET=… node scripts/site-text/e2e.mjs http://localhost:5232 notes/site-text-shots
 *
 * Signs in by minting the same `stray_manage` cookie src/lib/site-text/session.ts
 * checks, so there is no sign-in round trip and no dev-login route.
 * Leaves the store as it found it (every touched key is put back).
 */
import { createHmac } from "node:crypto";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { launchBrowser } from "./browser.mjs";

const [base, shotDir] = process.argv.slice(2);
const secret = process.env.MANAGE_SESSION_SECRET;
if (!base || !shotDir || !secret) {
  console.error("usage: MANAGE_SESSION_SECRET=… e2e.mjs <baseUrl> <screenshotDir>");
  process.exit(2);
}
await mkdir(shotDir, { recursive: true });

const FLAG = "stray-edit-pages";
const KEY = "home.hero.h1.1";
const H1 = `[data-text-key="${KEY}"]`;
const ORIGINAL_H1 = "I build your site.";
const NEW_H1 = `I make your site. (test ${Date.now() % 100000})`;

/** Words inside a link or button: how many, and every mark edit mode could
 *  have left on or beside them. Runs in the page. */
const navMarks = () => {
  const NAV = "a[href], button, [role='button']";
  const spots = [...document.querySelectorAll("[data-text-key]")].filter(
    (el) => !el.closest("[data-st-edit-root]") && el.closest(NAV),
  );
  const keys = new Set(spots.map((el) => el.dataset.textKey));
  const chips = [...document.querySelectorAll("[data-st-pencil], [data-st-putback]")];
  return {
    links: spots.length,
    outlined: spots.filter((el) => getComputedStyle(el).outlineStyle !== "none").length,
    textCursor: spots.filter((el) => getComputedStyle(el).cursor === "text").length,
    marked: spots.filter((el) => el.hasAttribute("data-st-changed")).length,
    editable: spots.filter((el) => el.hasAttribute("contenteditable")).length,
    chips: chips.filter((c) => keys.has(c.dataset.stPencil ?? c.dataset.stPutback)).length,
    pencils: document.querySelectorAll("[data-st-pencil]").length,
  };
};
const navClean = (m) =>
  m.links > 0 && m.outlined + m.textCursor + m.marked + m.editable + m.chips + m.pencils === 0;

const exp = Math.floor(Date.now() / 1000) + 3600;
const token = `v1.${exp}.${createHmac("sha256", secret).update(String(exp)).digest("hex")}`;
const host = new URL(base).hostname;

const results = [];
const check = (name, ok, detail = "") => {
  results.push({ name, ok });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  — ${detail}` : ""}`);
};

const browser = await launchBrowser();
const ownerContext = (opts = {}) =>
  browser
    .newContext({ viewport: { width: 1440, height: 900 }, ...opts })
    .then(async (ctx) => {
      await ctx.addCookies([{ name: "stray_manage", value: token, domain: host, path: "/" }]);
      return ctx;
    });
const barText = (page) => page.locator('[data-st-edit-root] [role="status"]').innerText();
const typeInto = async (page, text) => {
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.type(text);
};
/** A fresh signed-out browser, hard-loading the page until `want` shows. */
const visitorSees = async (want, tries = 20) => {
  for (let i = 1; i <= tries; i++) {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    await page.goto(base + "/", { waitUntil: "domcontentloaded" });
    const text = await page.locator(H1).first().textContent();
    await ctx.close();
    if (text === want) return i;
    await new Promise((r) => setTimeout(r, 1500));
  }
  return 0;
};

/* ── 0. start from the original wording, whatever an earlier run left ── */
{
  const ctx = await ownerContext();
  const reset = await ctx.request.post(base + "/api/manage/site-text", {
    data: { changes: { [KEY]: "" } },
  });
  check("owner save API answers 200", reset.status() === 200, `status ${reset.status()}`);
  await ctx.close();
}

/* ── 1. signed-out visitor: no request, no markup, no outline ── */
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const apiCalls = [];
  page.on("request", (r) => new URL(r.url()).pathname.startsWith("/api/") && apiCalls.push(r.url()));
  await page.goto(base + "/", { waitUntil: "load" });
  await page.waitForTimeout(3000);
  const seen = await page.evaluate((sel) => {
    const spot = document.querySelector(sel);
    return {
      root: document.querySelectorAll("[data-st-edit-root]").length,
      htmlAttrs: document.documentElement.getAttributeNames().filter((n) => n.startsWith("data-st")),
      outline: getComputedStyle(spot).outlineStyle,
      spotAttrs: spot.getAttributeNames(),
      editable: document.querySelectorAll("[contenteditable]").length,
      spots: document.querySelectorAll("[data-text-key]").length,
    };
  }, H1);
  check("visitor: no /api request at all", apiCalls.length === 0, `${apiCalls.length} calls`);
  check(
    "visitor: no editor markup, attributes or outlines",
    seen.root === 0 && seen.htmlAttrs.length === 0 && seen.outline === "none" && seen.editable === 0,
    JSON.stringify(seen),
  );
  check(
    "visitor: a spot is a bare span carrying only data-text-key",
    seen.spotAttrs.length === 1 && seen.spotAttrs[0] === "data-text-key",
  );

  // The flag without a session: one 401, no editor, and the flag is dropped.
  await page.evaluate((flag) => localStorage.setItem(flag, "1"), FLAG);
  const whoami = page.waitForResponse((r) => r.url().endsWith("/api/manage/whoami"));
  await page.reload({ waitUntil: "load" });
  const status = (await whoami).status();
  await page.waitForFunction((flag) => localStorage.getItem(flag) === null, FLAG);
  const root = await page.locator("[data-st-edit-root]").count();
  check("flag without sign-in: whoami 401, no editor, flag removed", status === 401 && root === 0, `status ${status}`);

  const post = await ctx.request.post(base + "/api/manage/site-text", {
    data: { changes: { [KEY]: "hacked" } },
  });
  check("signed-out save is refused (401)", post.status() === 401, `status ${post.status()}`);
  const forged = await ctx.request.get(base + "/api/manage/whoami", {
    headers: { cookie: `stray_manage=v1.${exp}.${"0".repeat(64)}` },
  });
  check("forged cookie is refused (401)", forged.status() === 401, `status ${forged.status()}`);
  await ctx.close();
}

/* ── 2. owner: edit, links, save ── */
const owner = await ownerContext();
const page = await owner.newPage();
{
  await page.goto(base + "/", { waitUntil: "load" });
  await page.evaluate((flag) => localStorage.setItem(flag, "1"), FLAG);
  await page.reload({ waitUntil: "load" });
  await page.waitForSelector("[data-st-edit-root]");
  const outline = await page.locator(H1).evaluate((el) => getComputedStyle(el).outlineStyle);
  check("'Show what I can change' is on: spots are dashed", outline === "dashed", outline);
  await page.getByRole("switch", { name: "Show what I can change" }).click();
  await page.mouse.move(5, 5);
  const off = await page.locator(H1).evaluate((el) => getComputedStyle(el).outlineStyle);
  check("switch off: outlines go away", off === "none", off);
  await page.getByRole("switch", { name: "Show what I can change" }).click();

  await page.locator(H1).click();
  check(
    "click a spot: it becomes plaintext-only editable",
    (await page.locator(H1).getAttribute("contenteditable")) === "plaintext-only",
  );
  await typeInto(page, "thrown away");
  await page.keyboard.press("Escape");
  check(
    "Esc puts the words back",
    (await page.locator(H1).textContent()) === ORIGINAL_H1 &&
      (await barText(page)) === "Click any words to change them.",
  );

  await page.locator(H1).click();
  await typeInto(page, NEW_H1);
  await page.keyboard.press("Enter");
  check(
    "Enter commits: bar counts 1 change",
    (await page.locator(H1).textContent()) === NEW_H1 && (await barText(page)) === "1 change not saved",
    await barText(page),
  );

  // Words in links and buttons carry no mark, at rest or under the pointer.
  const cta = page.locator('main a:has([data-text-key="home.hero.cta"])');
  await cta.hover();
  await page.waitForTimeout(600);
  const atRest = await page.evaluate(navMarks);
  const hovered = await cta.locator("[data-text-key]").evaluate((el) => getComputedStyle(el).outlineStyle);
  check(
    "spots on: link words have no pencil, outline or text cursor",
    navClean(atRest) && hovered === "none",
    `${JSON.stringify(atRest)}, hovered ${hovered}`,
  );

  // A link navigates, and edit mode + the unsaved change come along.
  const privacy = page.locator('footer a:has([data-text-key="footer.privacy"])');
  await privacy.scrollIntoViewIfNeeded();
  await privacy.click();
  await page.waitForURL(base + "/privacy");
  await page.waitForSelector("[data-st-edit-root]");
  check(
    "clicking a footer link navigates, edit mode and the unsaved change stay",
    (await page.locator("[contenteditable]").count()) === 0 && (await barText(page)) === "1 change not saved",
    await barText(page),
  );
  await page.goto(base + "/", { waitUntil: "load" });
  await page.waitForSelector("[data-st-edit-root]");
  await page.waitForFunction(
    ([sel, want]) => document.querySelector(sel)?.textContent === want,
    [H1, NEW_H1],
  );
  check("unsaved words survive a reload of the tab", (await barText(page)) === "1 change not saved");

  // A failed save keeps the edits and says so.
  await page.route("**/api/manage/site-text", (r) => r.abort());
  await page.getByRole("button", { name: "Save" }).click();
  await page.waitForSelector('[data-st-status="error"]');
  check(
    "failed save: edits kept, plain message",
    (await barText(page)) === "Not saved. Your changes are still here. Press Save to try again." &&
      (await page.locator(H1).textContent()) === NEW_H1,
    await barText(page),
  );
  await page.unroute("**/api/manage/site-text");

  const posted = page.waitForRequest((r) => r.url().endsWith("/api/manage/site-text"));
  await page.getByRole("button", { name: "Save" }).click();
  const body = (await posted).postDataJSON();
  await page.waitForSelector('[data-st-status="saved"]');
  check("Save posts only the changed keys", JSON.stringify(Object.keys(body.changes)) === `["${KEY}"]`, JSON.stringify(body));
  check(
    "after Save: new words stay, bar says saved",
    (await barText(page)) === "Saved. On the website within a minute." &&
      (await page.locator(H1).textContent()) === NEW_H1,
    await barText(page),
  );

  const unknown = await owner.request.post(base + "/api/manage/site-text", {
    data: { changes: { "not.a.key": "x" } },
  });
  check("unknown key is rejected (422)", unknown.status() === 422, `status ${unknown.status()}`);
  const badShape = await owner.request.post(base + "/api/manage/site-text", { data: { changes: { [KEY]: 5 } } });
  check("non-string wording is rejected (400)", badShape.status() === 400, `status ${badShape.status()}`);
}

/* ── 3. a fresh signed-out browser hard-loads the new words ── */
{
  const loads = await visitorSees(NEW_H1);
  check("fresh visitor context sees the saved words", loads > 0, `on load ${loads}`);
}

/* ── 4. screenshots: edit mode at 390 and 1440, light and dark ── */
for (const scheme of ["light", "dark"]) {
  for (const vp of [
    { name: "1440", width: 1440, height: 900 },
    { name: "390", width: 390, height: 844 },
  ]) {
    const ctx = await ownerContext({
      viewport: { width: vp.width, height: vp.height },
      colorScheme: scheme,
      deviceScaleFactor: 2,
    });
    const p = await ctx.newPage();
    await p.addInitScript((flag) => localStorage.setItem(flag, "1"), FLAG);
    await p.goto(base + "/", { waitUntil: "load" });
    await p.waitForSelector("[data-st-edit-root]");
    await p.waitForTimeout(900);
    await p.screenshot({ path: path.join(shotDir, `edit-${vp.name}-${scheme}.png`) });
    await p.locator(H1).click();
    await p.waitForTimeout(600);
    await p.screenshot({ path: path.join(shotDir, `edit-${vp.name}-${scheme}-typing.png`) });
    await p.keyboard.press("Escape");
    const overflow = await p.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    check(`no sideways scroll in edit mode at ${vp.name} ${scheme}`, overflow <= 0, `${overflow}px`);
    await ctx.close();
  }
}

/* ── 5. "Put back the original" on a saved spot restores the default ── */
{
  await page.reload({ waitUntil: "load" });
  await page.waitForSelector("[data-st-edit-root]");
  await page.locator(`[data-st-putback="${KEY}"]`).first().click();
  check(
    "'Put back the original' shows the default and counts as a change",
    (await page.locator(H1).textContent()) === ORIGINAL_H1 && (await barText(page)) === "1 change not saved",
    await barText(page),
  );
  await page.getByRole("button", { name: "Save" }).click();
  await page.waitForSelector('[data-st-status="saved"]');
  const loads = await visitorSees(ORIGINAL_H1);
  check("fresh visitor context sees the original again", loads > 0, `on load ${loads}`);

  await page.getByRole("button", { name: "Done editing" }).click();
  await page.waitForLoadState("load");
  await page.waitForTimeout(1500);
  const after = await page.evaluate((flag) => ({
    flag: localStorage.getItem(flag),
    root: document.querySelectorAll("[data-st-edit-root]").length,
  }), FLAG);
  check("'Done editing' switches editing off", after.flag === null && after.root === 0, JSON.stringify(after));
}

await browser.close();
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length === 0 ? 0 : 1);
