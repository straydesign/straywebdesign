import { NextResponse } from 'next/server';
import { refuseUnlessOwner } from '@/lib/site-text/session';
import { saveSiteText, UnknownSiteTextKeysError } from '@/lib/site-text/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_KEYS = 500;
const MAX_KEY_LENGTH = 120;
const MAX_VALUE_LENGTH = 5000;

type Parsed = { ok: true; changes: Record<string, string> } | { ok: false; error: string };

/** The body must be `{ changes: { key: wording } }` with string values. */
function parseBody(json: unknown): Parsed {
  const changes =
    json && typeof json === 'object' ? (json as { changes?: unknown }).changes : undefined;
  if (!changes || typeof changes !== 'object' || Array.isArray(changes)) {
    return { ok: false, error: 'Bad request.' };
  }
  const entries = Object.entries(changes as Record<string, unknown>);
  if (entries.length === 0) return { ok: false, error: 'No changes sent.' };
  if (entries.length > MAX_KEYS) return { ok: false, error: 'Too many changes in one save.' };
  const valid = entries.every(
    ([k, v]) =>
      k.length > 0 &&
      k.length <= MAX_KEY_LENGTH &&
      typeof v === 'string' &&
      v.length <= MAX_VALUE_LENGTH,
  );
  return valid
    ? { ok: true, changes: Object.fromEntries(entries) as Record<string, string> }
    : { ok: false, error: 'Bad request.' };
}

/**
 * Write surface for wording changed in place on the public pages.
 *
 *   POST { changes: { "home.hero.h1.1": "New words", "home.hero.sub": "" } }
 *
 * Only the keys sent are touched. An empty string puts that spot back to its
 * default. Cleaning (tags, spacing, the 600 cap), the per-key merge and the
 * cache bust all live in the store; this checks the owner and the shape.
 */
export async function POST(req: Request) {
  const refused = refuseUnlessOwner(req);
  if (refused) return refused;

  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return NextResponse.json({ error: 'Bad request.' }, { status: 400 });
  }

  const parsed = parseBody(json);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });

  try {
    const text = await saveSiteText(parsed.changes);
    return NextResponse.json({ ok: true, text });
  } catch (err) {
    if (err instanceof UnknownSiteTextKeysError) {
      return NextResponse.json(
        { error: 'Some of those words cannot be changed here.', unknownKeys: err.unknownKeys },
        { status: 422 },
      );
    }
    console.error('[site-text] save failed', err);
    return NextResponse.json({ error: 'Save failed.' }, { status: 500 });
  }
}
