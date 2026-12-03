/**
 * The rules every saved piece of site wording has to pass. Pure functions with
 * no imports from the store, so the API route, the store and the browser
 * editor all apply the same ones.
 */

/** Longest wording one spot may hold. The longest default today is 166. */
export const SITE_TEXT_MAX_LENGTH = 600;

/**
 * Plain words only: tags stripped, line breaks and runs of spaces folded to a
 * single space, trimmed, capped. The site renders the result as text, so a tag
 * could never run. Stripping it keeps stray markup from showing as words.
 */
export function cleanSiteText(raw: string): string {
  const plain = raw
    .replace(/<[^>]*>/g, "")
    .replace(/[\t\n\r\f\v ]+/g, " ")
    .trim();
  return Array.from(plain).slice(0, SITE_TEXT_MAX_LENGTH).join("").trim();
}

export type SiteTextPlan =
  | { ok: true; set: Record<string, string>; remove: string[] }
  | { ok: false; unknownKeys: string[] };

/**
 * Turns a posted `{ key: wording }` map into what the store should do.
 * Any key the code does not know rejects the whole save. Wording that is empty
 * after cleaning, or equal to the default, removes the override so the spot
 * follows the default again.
 */
export function planSiteTextChanges(
  changes: Readonly<Record<string, string>>,
  defaults: Readonly<Record<string, string>>,
): SiteTextPlan {
  const keys = Object.keys(changes);
  const unknownKeys = keys.filter((k) => !Object.hasOwn(defaults, k));
  if (unknownKeys.length > 0) return { ok: false, unknownKeys };

  const cleaned = keys.map((k) => [k, cleanSiteText(changes[k])] as const);
  const isReset = ([k, v]: readonly [string, string]) => v === "" || v === defaults[k];
  return {
    ok: true,
    set: Object.fromEntries(cleaned.filter((entry) => !isReset(entry))),
    remove: cleaned.filter(isReset).map(([k]) => k),
  };
}

/** Keeps only saved overrides the code still knows, as non-empty strings. */
export function keepKnownSiteText(
  stored: unknown,
  defaults: Readonly<Record<string, string>>,
): Record<string, string> {
  if (!stored || typeof stored !== "object") return {};
  return Object.fromEntries(
    Object.entries(stored as Record<string, unknown>).filter(
      (entry): entry is [string, string] =>
        Object.hasOwn(defaults, entry[0]) && typeof entry[1] === "string" && entry[1] !== "",
    ),
  );
}
