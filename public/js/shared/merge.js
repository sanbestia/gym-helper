// The merge of one record (docs/design/sync.md): the newest updatedAt wins.
// Push (on the server) and pull (on the device) both use this one function, so a second
// sync with no new changes changes nothing.

// True when the incoming copy must replace the stored one. On a tie, the stored copy stays.
export function incomingWins(stored, incoming) {
  return !stored || Date.parse(incoming.updatedAt) > Date.parse(stored.updatedAt);
}

// The records of `incoming` that win over `storedById` (a Map of id to record).
export function winners(storedById, incoming) {
  return incoming.filter((record) => incomingWins(storedById.get(record.id), record));
}
