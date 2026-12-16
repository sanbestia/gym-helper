// The error reports of the app on a device (docs/design/observability.md). Parse them once,
// where they enter the Worker: only known fields, each one a string of limited length.
import { HttpError } from './http.js';

export const MAX_ERRORS_BODY_BYTES = 64_000;
export const MAX_ERRORS = 20;
const FIELD_CHARS = { message: 300, stack: 2000, where: 40, at: 30, page: 100 };

export function parseClientErrors(text) {
  if (new TextEncoder().encode(text).length > MAX_ERRORS_BODY_BYTES) throw new HttpError(413, 'too-large');
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    throw new HttpError(400, 'bad-json');
  }
  if (!Array.isArray(body?.errors) || body.errors.length > MAX_ERRORS) throw new HttpError(400, 'bad-body');
  return body.errors.map(parseError);
}

function parseError(error) {
  if (typeof error !== 'object' || error === null) throw new HttpError(400, 'bad-error');
  const parsed = {};
  for (const [field, chars] of Object.entries(FIELD_CHARS)) {
    if (typeof error[field] === 'string') parsed[field] = error[field].slice(0, chars);
  }
  if (Number.isInteger(error.count) && error.count > 0) parsed.count = error.count;
  if (!parsed.message) throw new HttpError(400, 'bad-error');
  return parsed;
}
