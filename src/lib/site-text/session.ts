import { createHmac, timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';

/**
 * Owner check for the wording editor's two routes.
 *
 * A session is a signed, expiring token in a cookie:
 *   v1.<expiryEpochSeconds>.<HMAC-SHA256(expiry, MANAGE_SESSION_SECRET)>
 * The secret never leaves the server, so a browser cannot forge one.
 *
 * This site has no sign-in page yet, so nothing here issues that cookie. With
 * MANAGE_SESSION_SECRET unset every guarded route answers 503 and the editor
 * cannot turn on: the feature is inert until the secret and a sign-in exist.
 */

export const SESSION_COOKIE = 'stray_manage';

function cookieValue(header: string | null, name: string): string | null {
  const pair = (header ?? '')
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${name}=`));
  return pair ? pair.slice(name.length + 1) : null;
}

export function verifySessionToken(secret: string, token: string | null, now = Date.now()): boolean {
  if (!token) return false;
  const parts = token.split('.');
  if (parts.length !== 3 || parts[0] !== 'v1') return false;
  const exp = Number(parts[1]);
  if (!Number.isInteger(exp) || exp < Math.floor(now / 1000)) return false;
  const expected = Buffer.from(createHmac('sha256', secret).update(parts[1]).digest('hex'));
  const given = Buffer.from(parts[2]);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

/**
 * Null when the request carries a valid owner session. Otherwise the response
 * to send back: 503 when the secret is not configured, 401 for everyone else.
 */
export function refuseUnlessOwner(req: Request): NextResponse | null {
  const headers = { 'Cache-Control': 'no-store' };
  const secret = process.env.MANAGE_SESSION_SECRET;
  if (!secret) {
    return NextResponse.json({ error: 'Editing is not set up.' }, { status: 503, headers });
  }
  const token = cookieValue(req.headers.get('cookie'), SESSION_COOKIE);
  return verifySessionToken(secret, token)
    ? null
    : NextResponse.json({ error: 'Not signed in.' }, { status: 401, headers });
}
