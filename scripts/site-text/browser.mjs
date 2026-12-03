/**
 * Launches Chromium for the site-text scripts. Playwright wants the exact
 * browser build it shipped with; when that one is not on this machine, use the
 * newest headless shell already downloaded instead of fetching another.
 */
import { chromium } from "playwright";
import { existsSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";

function newestInstalledShell() {
  const cache = path.join(homedir(), "Library", "Caches", "ms-playwright");
  if (!existsSync(cache)) return undefined;
  const builds = readdirSync(cache)
    .filter((name) => name.startsWith("chromium_headless_shell-"))
    .sort((a, b) => Number(b.split("-")[1]) - Number(a.split("-")[1]));
  return builds
    .map((name) =>
      path.join(cache, name, "chrome-headless-shell-mac-arm64", "chrome-headless-shell"),
    )
    .find((file) => existsSync(file));
}

export async function launchBrowser(options = {}) {
  const wanted = process.env.PW_CHROMIUM || chromium.executablePath();
  const executablePath = existsSync(wanted) ? wanted : newestInstalledShell();
  return chromium.launch({ ...options, executablePath });
}
