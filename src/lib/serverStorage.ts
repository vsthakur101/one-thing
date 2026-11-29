import type { StateStorage } from 'zustand/middleware';

/**
 * Storage adapter that keeps the app state in the local SQLite database through /api/state.
 *
 * Safety rule: nothing is ever written until the database has been read successfully once.
 * Otherwise a failed load would leave an empty in-memory state that the next save
 * could write over real data.
 */
let loadedOk = false;
let timer: ReturnType<typeof setTimeout> | null = null;
let pending: string | null = null;
let chain: Promise<void> = Promise.resolve();

export function databaseReady(): boolean {
  return loadedOk;
}

const stateOf = (json: string) => (JSON.parse(json) as { state: unknown }).state;

async function put(json: string, keepalive = false): Promise<void> {
  const res = await fetch('/api/state', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ state: stateOf(json) }),
    keepalive,
  });
  if (!res.ok) throw new Error(`save failed (${res.status})`);
}

function reportSaveError(e: unknown) {
  console.error('[one-thing] could not save', e);
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('one-thing:save-error'));
}

function flush(keepalive = false) {
  if (timer) clearTimeout(timer);
  timer = null;
  if (pending === null || !loadedOk) return;
  const json = pending;
  pending = null;
  // Saves go out one at a time and in order, so an older save can never land last.
  chain = chain.then(() => put(json, keepalive)).catch(reportSaveError);
}

if (typeof window !== 'undefined') {
  // Do not lose the last change if the tab is closed right after an action.
  window.addEventListener('pagehide', () => flush(true));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flush(true);
  });
}

export const serverStorage: StateStorage = {
  async getItem(name) {
    const res = await fetch('/api/state', { cache: 'no-store' });
    if (!res.ok) throw new Error(`load failed (${res.status})`);
    const { state } = (await res.json()) as { state: unknown | null };

    if (state) {
      loadedOk = true;
      return JSON.stringify({ state, version: 0 });
    }

    // Empty database: bring over data from the older browser-storage version, once.
    const legacy = typeof localStorage !== 'undefined' ? localStorage.getItem(name) : null;
    if (legacy) {
      await put(legacy); // if this fails the error propagates and nothing counts as loaded
      loadedOk = true;
      return legacy;
    }

    loadedOk = true; // a genuinely fresh install
    return null;
  },

  setItem(_name, value) {
    pending = value;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => flush(), 150);
  },

  removeItem() {
    /* the app never clears its own data */
  },
};
