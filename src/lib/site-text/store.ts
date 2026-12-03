import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { revalidatePath, revalidateTag, unstable_cache } from "next/cache";
import { SITE_TEXT_DEFAULTS } from "@/lib/site-text/registry";
import { keepKnownSiteText, planSiteTextChanges } from "@/lib/site-text/rules";

/**
 * Durable store for the owner's wording changes on the public pages.
 *
 * One flat map of key → wording. Only overrides are stored: a spot with no
 * entry shows the default from `registry.ts`. Saves merge per key, so
 * two people editing different spots never overwrite each other.
 *
 * Two adapters, picked by env: a Redis HASH in production
 * (HSET / HDEL change single fields, HGETALL reads the lot), and one JSON file
 * under `.data/` when KV is not configured (local runs and tests).
 *
 * Reads go through `unstable_cache`. A raw KV read inside an ISR page throws
 * DYNAMIC_SERVER_USAGE, and the tag is what a save busts.
 */

export const SITE_TEXT_TAG = "site-text";
const KV_SITE_TEXT_KEY = "stray:site-text";

export type SiteTextMap = Readonly<Record<string, string>>;

export class UnknownSiteTextKeysError extends Error {
  constructor(readonly unknownKeys: string[]) {
    super(`Unknown wording keys: ${unknownKeys.join(", ")}`);
    this.name = "UnknownSiteTextKeysError";
  }
}

function kvEnv(): { url: string; token: string } | null {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  return url && token ? { url, token } : null;
}

async function kvCommand(
  env: { url: string; token: string },
  command: readonly string[],
): Promise<unknown> {
  const res = await fetch(env.url, {
    method: "POST",
    headers: { Authorization: `Bearer ${env.token}`, "Content-Type": "application/json" },
    body: JSON.stringify(command),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`KV ${command[0]} failed: ${res.status}`);
  const json = (await res.json()) as { result?: unknown };
  return json.result;
}

/** HGETALL over REST answers a flat [field, value, field, value, …] list. */
function pairsToRecord(result: unknown): Record<string, unknown> {
  if (!Array.isArray(result)) return {};
  const fields = result.filter((_, i) => i % 2 === 0);
  return Object.fromEntries(fields.map((field, i) => [String(field), result[i * 2 + 1]]));
}

/** A fixed path under the project: a path built from an
 *  env var makes the build tracer pull the whole project into the function. */
function filePath(): string {
  return path.join(process.cwd(), ".data", "site-text.json");
}

async function fsRead(): Promise<Record<string, unknown>> {
  let raw: string;
  try {
    raw = await readFile(filePath(), "utf8");
  } catch (err) {
    // No file yet means nothing has been changed. Anything else is a real fault.
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return {};
    throw err;
  }
  const parsed: unknown = JSON.parse(raw);
  return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : {};
}

async function fsWrite(map: SiteTextMap): Promise<void> {
  const file = filePath();
  await mkdir(path.dirname(file), { recursive: true });
  // Write beside the file, then rename: a reader never sees half a file.
  const tmp = `${file}.${process.pid}.tmp`;
  await writeFile(tmp, JSON.stringify(map, null, 2) + "\n", "utf8");
  await rename(tmp, file);
}

async function readStored(): Promise<SiteTextMap> {
  const env = kvEnv();
  const raw = env
    ? pairsToRecord(await kvCommand(env, ["HGETALL", KV_SITE_TEXT_KEY]))
    : await fsRead();
  return keepKnownSiteText(raw, SITE_TEXT_DEFAULTS);
}

const readStoredCached = unstable_cache(readStored, ["stray-site-text"], {
  revalidate: 300,
  tags: [SITE_TEXT_TAG],
});

/** The owner's saved overrides. Safe inside ISR pages and layouts. */
export async function getSiteText(): Promise<SiteTextMap> {
  return readStoredCached();
}

/**
 * Merge a `{ key: wording }` map into the store. Empty wording (or wording equal
 * to the default) removes that override. Throws UnknownSiteTextKeysError if any
 * key is not in the registry, and nothing is written. Returns the map as it
 * now stands.
 */
export async function saveSiteText(changes: Readonly<Record<string, string>>): Promise<SiteTextMap> {
  const plan = planSiteTextChanges(changes, SITE_TEXT_DEFAULTS);
  if (!plan.ok) throw new UnknownSiteTextKeysError(plan.unknownKeys);

  const env = kvEnv();
  const setPairs = Object.entries(plan.set);
  let next: SiteTextMap;
  if (env) {
    if (setPairs.length > 0) {
      await kvCommand(env, ["HSET", KV_SITE_TEXT_KEY, ...setPairs.flat()]);
    }
    if (plan.remove.length > 0) {
      await kvCommand(env, ["HDEL", KV_SITE_TEXT_KEY, ...plan.remove]);
    }
    next = await readStored();
  } else {
    const current = keepKnownSiteText(await fsRead(), SITE_TEXT_DEFAULTS);
    const removed = new Set(plan.remove);
    next = {
      ...Object.fromEntries(Object.entries(current).filter(([k]) => !removed.has(k))),
      ...plan.set,
    };
    await fsWrite(next);
  }

  // Expire now, not stale-while-revalidate: the pages re-rendered by the path
  // bust below must read the new words, or they would cache the old ones again.
  revalidateTag(SITE_TEXT_TAG, { expire: 0 });
  revalidatePath("/", "layout");
  return next;
}
