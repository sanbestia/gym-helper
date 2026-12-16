// The errors of the app on this device (docs/design/observability.md). Each one waits in the
// device store and goes to the Worker after the next good sync, so an error that happens
// offline, at the gym, still arrives. The same error again only counts up.
export const MAX_QUEUED = 20;
const QUEUE_KEY = 'errors';
const MAX_MESSAGE_CHARS = 300;
const MAX_STACK_CHARS = 2000;

// What a report holds: the message, the stack (file names and lines of the app), where it was
// caught, the time and the screen. Never the data of a record.
export function errorEntry(error, where, now = new Date(), page = globalThis.location?.hash ?? '') {
  return {
    message: String(error?.message ?? error).slice(0, MAX_MESSAGE_CHARS),
    stack: typeof error?.stack === 'string' ? error.stack.slice(0, MAX_STACK_CHARS) : '',
    where, at: now.toISOString(), page: page.slice(0, 100), count: 1,
  };
}

// The same error: the same message, caught in the same place, thrown at the same line.
const thrownAt = (stack) => stack.split('\n').slice(0, 2).join('\n');
const sameError = (a, b) => a.message === b.message && a.where === b.where && thrownAt(a.stack) === thrownAt(b.stack);

export function addToQueue(queue, entry) {
  const known = queue.find((queued) => sameError(queued, entry));
  if (known) return queue.map((queued) => (queued === known ? { ...known, count: known.count + 1, at: entry.at } : queued));
  return [...queue, entry].slice(-MAX_QUEUED);
}

// A report that cannot be stored is lost: an error here must never make a new report.
export async function queueError(db, entry) {
  try {
    const tx = db.transaction('meta', 'readwrite');
    tx.store.put(addToQueue((await tx.store.get(QUEUE_KEY)) ?? [], entry), QUEUE_KEY);
    await tx.done;
  } catch {
    // nothing more to do on this device
  }
}

// After a good sync. A report that came in during the call stays for the next sync.
export async function sendQueuedErrors(db, api) {
  const sent = (await db.get('meta', QUEUE_KEY)) ?? [];
  if (!sent.length) return;
  await api('/api/errors', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ errors: sent }) });
  const tx = db.transaction('meta', 'readwrite');
  const now = (await tx.store.get(QUEUE_KEY)) ?? [];
  tx.store.put(now.filter((entry) => !sent.some((s) => sameError(s, entry) && s.at === entry.at && s.count === entry.count)), QUEUE_KEY);
  await tx.done;
}

// Errors that no code caught: a thrown error, and a promise that failed with no handler.
export function watchErrors(db, target = globalThis) {
  target.addEventListener('error', (event) => queueError(db, errorEntry(event.error ?? event.message, 'window')));
  target.addEventListener('unhandledrejection', (event) => queueError(db, errorEntry(event.reason, 'promise')));
}
