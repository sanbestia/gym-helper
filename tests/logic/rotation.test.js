import { describe, expect, test } from 'vitest';
import { nextRoutineId } from '../../public/js/shared/rotation.js';
import { routineA, routineB, routineC, session } from './sample-plan.js';

// By `order`: B (1), A (2), C (3).
const routines = () => [routineA(), routineB(), routineC()];

describe('nextRoutineId', () => {
  test('is the routine after the routine of the newest session, by order', () => {
    const sessions = [session('rutina-a', '2026-12-01'), session('rutina-b', '2026-11-28')];
    expect(nextRoutineId(routines(), sessions)).toBe('rutina-c');
  });

  test('starts again after the last routine', () => {
    expect(nextRoutineId(routines(), [session('rutina-c', '2026-12-01')])).toBe('rutina-b');
  });

  test('is the first routine when there are no sessions', () => {
    expect(nextRoutineId(routines(), [])).toBe('rutina-b');
  });

  test('on the same date, the session saved last counts', () => {
    const sessions = [
      session('rutina-b', '2026-12-01', '2026-12-01T23:30:00.000Z'),
      session('rutina-a', '2026-12-01', '2026-12-01T21:00:00-03:00'),
    ];
    expect(nextRoutineId(routines(), sessions)).toBe('rutina-c');
  });

  test('skips deleted routines and ignores sessions of routines that no longer exist', () => {
    const list = routines();
    list.find((r) => r.id === 'rutina-c').deleted = true;
    const sessions = [session('rutina-c', '2026-12-05'), session('rutina-b', '2026-12-01')];
    expect(nextRoutineId(list, sessions)).toBe('rutina-a');
    expect(nextRoutineId(list, [session('rutina-a', '2026-12-01')])).toBe('rutina-b');
  });

  test('ignores deleted sessions and imported sessions with no routine', () => {
    const sessions = [
      session('rutina-a', '2026-12-05', undefined, { deleted: true }),
      session(null, '2026-12-04'),
      session('rutina-b', '2026-12-01'),
    ];
    expect(nextRoutineId(routines(), sessions)).toBe('rutina-a');
  });

  test('is null when there is no routine', () => {
    expect(nextRoutineId([], [session('rutina-a', '2026-12-01')])).toBeNull();
  });
});
