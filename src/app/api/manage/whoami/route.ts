import { NextResponse } from 'next/server';
import { refuseUnlessOwner } from '@/lib/site-text/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * "Is this browser the owner?" for the public pages' edit mode. The pages are
 * static and must never read cookies, so the browser asks here instead.
 */
export function GET(req: Request) {
  const refused = refuseUnlessOwner(req);
  if (refused) return refused;
  return NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
}
