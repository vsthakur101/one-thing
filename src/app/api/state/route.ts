import { NextResponse } from 'next/server';
import { getDb } from '@/server/db';
import { loadState, saveState } from '@/server/repo';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Local-only app: refuse requests that come from another website.
 * A page on another origin could otherwise POST to localhost while this runs.
 */
function sameOrigin(req: Request): boolean {
  const origin = req.headers.get('origin');
  if (!origin) return true; // same-origin GETs and non-browser tools send none
  try {
    return new URL(origin).host === req.headers.get('host');
  } catch {
    return false;
  }
}

export async function GET(req: Request) {
  if (!sameOrigin(req)) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  try {
    return NextResponse.json({ state: loadState(getDb()) });
  } catch (e) {
    console.error('[one-thing] load failed', e);
    return NextResponse.json({ error: 'load failed' }, { status: 500 });
  }
}

export async function PUT(req: Request) {
  if (!sameOrigin(req)) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  try {
    const body = await req.json();
    saveState(getDb(), body.state);
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error('[one-thing] save failed', e);
    const invalid = e instanceof Error && e.message === 'Invalid state payload';
    return NextResponse.json({ error: invalid ? 'invalid state' : 'save failed' }, { status: invalid ? 400 : 500 });
  }
}
