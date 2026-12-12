import { expect, test } from 'vitest';
import { MUSCLES, rotationEntries, sessionEntries, setsPerMuscle } from '../../public/js/shared/muscles.js';
import { exercises, routineA, routineB, session } from './sample-plan.js';

test('a set counts 1 for a main muscle and 0.5 for a secondary one, and cardio does not count', () => {
  const { sets, users } = setsPerMuscle(rotationEntries([routineA(), routineB()]), exercises);
  // press-banca 3 sets: pectorals main; remo 2 sets: lats main, biceps secondary.
  expect(sets.pectorals).toBe(3);
  expect(sets.anterior_delts).toBe(1.5);
  expect(sets.biceps).toBe(1 + 1);          // remo 2 × 0.5, dominadas 2 × 0.5
  expect(sets.calves).toBeUndefined();      // only the cardio item lists it
  expect(users.lats).toEqual([
    { exercise: 'remo-mancuernas', role: 'principal', sets: 2, where: 'Rutina A' },
    { exercise: 'dominadas', role: 'principal', sets: 2, where: 'Rutina B' },
  ]);
});

test('sessions count only their work sets, from the given day on, and not when deleted', () => {
  const sessions = [
    session('rutina-a', '2026-12-05', undefined, { items: [{ exercise: 'press-banca', sets: [{ kg: 40, reps: 10 }] }] }),
    session('rutina-a', '2026-12-09', undefined, { items: [{ exercise: 'press-banca', sets: [{ kg: 40, reps: 10 }, { kg: 40, reps: 10 }] }] }),
    session('rutina-a', '2026-12-10', undefined, { deleted: true, items: [{ exercise: 'press-banca', sets: [{ kg: 40, reps: 10 }] }] }),
  ];
  expect(setsPerMuscle(sessionEntries(sessions, '2026-12-06'), exercises).sets.pectorals).toBe(2);
});

test('every muscle of the sample plan is in the muscle list', () => {
  const known = new Set(MUSCLES.map((m) => m.id));
  const used = Object.values(exercises).flatMap((ex) => [...ex.muscles.p, ...ex.muscles.s]);
  expect(used.filter((id) => !known.has(id))).toEqual([]);
});
