import { describe, expect, test } from 'vitest';
import { coverageFailures, muscleCoverage } from '../../public/js/shared/coverage.js';
import { exercises, routineA, routineB, routineC } from './sample-plan.js';

describe('muscleCoverage', () => {
  test('counts each exercise once over the rotation, and skips cardio', () => {
    // press-banca is in Rutina A and Rutina C; intervalos (cardio) also lists quadriceps and calves.
    const coverage = muscleCoverage([routineA(), routineB(), routineC()], exercises);
    expect(coverage.pectorals).toEqual({ focused: 1, related: 1 });
    expect(coverage.lats).toEqual({ focused: 2, related: 2 });
    expect(coverage.biceps).toEqual({ focused: 0, related: 2 });
    expect(coverage.quadriceps).toEqual({ focused: 1, related: 1 });
    expect(coverage.calves).toBeUndefined();
  });

  test('skips deleted routines', () => {
    const b = { ...routineB(), deleted: true };
    expect(muscleCoverage([routineA(), b], exercises).quadriceps).toBeUndefined();
  });
});

describe('coverageFailures', () => {
  test('a muscle passes with 1 focused or 3 related exercises, else it fails', () => {
    const coverage = {
      a: { focused: 1, related: 1 },
      b: { focused: 0, related: 3 },
      c: { focused: 0, related: 2 },
    };
    expect(coverageFailures(coverage, ['a', 'b', 'c', 'd'])).toEqual([
      { muscle: 'c', focused: 0, related: 2 },
      { muscle: 'd', focused: 0, related: 0 },
    ]);
  });

  test('the sample plan fails where it should', () => {
    const coverage = muscleCoverage([routineA(), routineB()], exercises);
    const failing = coverageFailures(coverage, ['pectorals', 'biceps', 'erector_spinae', 'calves']).map((f) => f.muscle);
    expect(failing).toEqual(['biceps', 'erector_spinae', 'calves']);
  });
});
