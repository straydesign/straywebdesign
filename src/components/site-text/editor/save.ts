export type SaveResult =
  | { ok: true; text: Readonly<Record<string, string>> }
  | { ok: false; message: string };

const TRY_AGAIN = 'Not saved. Your changes are still here. Press Save to try again.';
const SIGNED_OUT = 'Not saved. You are signed out. Sign in again in a new tab, then press Save.';

/** The save route answers `{ ok: true, text: { key: wording } }`. */
function savedText(json: unknown): Readonly<Record<string, string>> | null {
  if (!json || typeof json !== 'object') return null;
  const { ok, text } = json as { ok?: unknown; text?: unknown };
  if (ok !== true || !text || typeof text !== 'object') return null;
  const entries = Object.entries(text as Record<string, unknown>);
  return entries.every(([, v]) => typeof v === 'string')
    ? (Object.fromEntries(entries) as Record<string, string>)
    : null;
}

/** POST only the changed keys. Every failure comes back as a plain sentence. */
export async function saveChanges(changes: Readonly<Record<string, string>>): Promise<SaveResult> {
  let res: Response;
  try {
    res = await fetch('/api/manage/site-text', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ changes }),
    });
  } catch {
    // No connection. The words stay in the page and in this tab's storage.
    return { ok: false, message: TRY_AGAIN };
  }
  if (res.status === 401) return { ok: false, message: SIGNED_OUT };
  if (!res.ok) return { ok: false, message: TRY_AGAIN };

  const text = savedText(await res.json().catch(() => null));
  return text ? { ok: true, text } : { ok: false, message: TRY_AGAIN };
}

export type OwnerCheck = 'owner' | 'refused' | 'unknown';

/** Ask the server whether this browser is the owner's. */
export async function checkOwner(): Promise<OwnerCheck> {
  try {
    const res = await fetch('/api/manage/whoami', { cache: 'no-store', credentials: 'same-origin' });
    // 401 = not signed in, 503 = editing is not set up on this deploy.
    return res.ok ? 'owner' : 'refused';
  } catch {
    // Offline or blocked: cannot tell, so do not turn editing on.
    return 'unknown';
  }
}
