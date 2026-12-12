import { describe, expect, test } from 'vitest';
import { incomingWins, winners } from '../../public/js/shared/merge.js';

const record = (id, updatedAt, name = id) => ({ id, updatedAt, deleted: false, name });

describe('incomingWins', () => {
  test('the newer copy wins and the older loses', () => {
    const stored = record('r1', '2026-12-01T10:00:00.000Z');
    expect(incomingWins(stored, record('r1', '2026-12-01T10:00:01.000Z'))).toBe(true);
    expect(incomingWins(stored, record('r1', '2026-12-01T09:59:59.000Z'))).toBe(false);
  });

  test('on a tie the stored copy stays, also when the times are written differently', () => {
    const stored = record('r1', '2026-12-01T10:00:00Z');
    expect(incomingWins(stored, record('r1', '2026-12-01T07:00:00.000-03:00'))).toBe(false);
  });

  test('a record that is not stored yet wins', () => {
    expect(incomingWins(undefined, record('r1', '2026-12-01T10:00:00.000Z'))).toBe(true);
  });
});

describe('winners', () => {
  test('a second merge with the same records changes nothing', () => {
    const store = new Map([['r1', record('r1', '2026-12-01T10:00:00.000Z', 'old')]]);
    const incoming = [record('r1', '2026-12-02T10:00:00.000Z', 'new'), record('r2', '2026-12-02T10:00:00.000Z')];
    const first = winners(store, incoming);
    expect(first.map((r) => r.name)).toEqual(['new', 'r2']);
    for (const r of first) store.set(r.id, r);
    expect(winners(store, incoming)).toEqual([]);
  });
});
