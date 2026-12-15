import { expect, test } from 'vitest';
import { stampChanges } from '../../public/js/db.js';

const OLD = '2026-11-02T10:00:00.000Z';
const NOW = new Date('2026-12-15T21:30:00-03:00');
const stored = [
  { id: 'rutina-a', name: 'Rutina A', order: 1, deleted: false, updatedAt: OLD, items: [{ exercise: 'press-banca', sets: [{ kg: 40, reps: 10 }] }] },
];

test('a save stamps only the records that changed or are new', () => {
  const same = { items: [{ sets: [{ reps: 10, kg: 40 }], exercise: 'press-banca' }], deleted: false, order: 1, name: 'Rutina A', id: 'rutina-a', updatedAt: OLD };
  const renamed = { ...stored[0], name: 'Rutina A2' };
  const added = { id: 'rutina-b', name: 'Rutina B', order: 2, deleted: false, items: [] };
  expect(stampChanges([same], stored, NOW)).toEqual([]);
  expect(stampChanges([renamed, added], stored, NOW)).toEqual([
    { ...renamed, updatedAt: NOW.toISOString() },
    { ...added, updatedAt: NOW.toISOString() },
  ]);
});

test('the same edit saved twice is stamped once', () => {
  const edit = { ...stored[0], items: [{ exercise: 'press-banca', sets: [{ kg: 42.5, reps: 10 }] }] };
  const first = stampChanges([edit], stored, NOW);
  expect(first).toHaveLength(1);
  expect(stampChanges([edit], first, new Date(NOW.getTime() + 60_000))).toEqual([]);
});
