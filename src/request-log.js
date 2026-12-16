// One log line for each API request, in Workers Logs (docs/design/observability.md). It says what
// the request did: the user id, the route, the status and the record counts, never a record.

// An expired login (401) is normal, so it is not a warning.
const levelOf = (status) => (status >= 500 ? 'error' : status >= 400 && status !== 401 ? 'warn' : 'log');

export function writeRequestLine(log, line) {
  log[levelOf(line.status)](JSON.stringify({ api: line }));
}
