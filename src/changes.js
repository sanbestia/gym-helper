// Parse a push once, where it enters the Worker (docs/design/sync.md).
// Inside, the store gets only checked records with a normalized updatedAt.
import { HttpError } from './http.js';

export const TABLES = ['exercises', 'routines', 'sessions', 'settings', 'drafts'];
export const MAX_BODY_BYTES = 1_000_000;
export const MAX_RECORD_BYTES = 100_000;
export const MAX_FUTURE_MS = 24 * 60 * 60 * 1000;
const ID_PATTERN = /^[A-Za-z0-9_-]{1,100}$/;

// { exercises: [record], routines: [...], sessions: [...], settings: [...], drafts: [...] } from the body text.
export function parsePush(text, nowMs) {
  if (new TextEncoder().encode(text).length > MAX_BODY_BYTES) throw new HttpError(413, 'too-large');
  const body = parseJson(text);
  if (!isObject(body)) throw new HttpError(400, 'bad-body');
  const unknown = Object.keys(body).filter((key) => !TABLES.includes(key));
  if (unknown.length) throw new HttpError(400, 'bad-table');
  return Object.fromEntries(TABLES.map((table) => [table, parseRecords(body[table] ?? [], nowMs)]));
}

function parseRecords(list, nowMs) {
  if (!Array.isArray(list)) throw new HttpError(400, 'bad-body');
  const records = list.map((r) => parseRecord(r, nowMs));
  if (new Set(records.map((r) => r.id)).size !== records.length) throw new HttpError(400, 'duplicate-id');
  return records;
}

function parseRecord(record, nowMs) {
  if (!isObject(record)) throw new HttpError(400, 'bad-record');
  if (typeof record.id !== 'string' || !ID_PATTERN.test(record.id)) throw new HttpError(400, 'bad-id');
  if (typeof record.deleted !== 'boolean') throw new HttpError(400, 'bad-deleted');
  const updatedMs = typeof record.updatedAt === 'string' ? Date.parse(record.updatedAt) : NaN;
  if (Number.isNaN(updatedMs)) throw new HttpError(400, 'bad-updated-at');
  // A device clock that is very wrong must not make an old edit win.
  if (updatedMs > nowMs + MAX_FUTURE_MS) throw new HttpError(400, 'updated-at-in-future');
  const parsed = { ...record, updatedAt: new Date(updatedMs).toISOString() };
  if (new TextEncoder().encode(JSON.stringify(parsed)).length > MAX_RECORD_BYTES) throw new HttpError(413, 'record-too-large');
  return parsed;
}

function parseJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    throw new HttpError(400, 'bad-json');
  }
}

const isObject = (x) => typeof x === 'object' && x !== null && !Array.isArray(x);
