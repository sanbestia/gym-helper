import { describe, expect, test } from 'vitest';
import { nextTargets, progressRoutine } from '../../public/js/shared/progression.js';
import { exercises, routineA, routineB } from './sample-plan.js';

const kgs = (sets) => sets.map((s) => s.kg);
const withKgs = (...values) => values.map((kg) => ({ kg, reps: 10 }));
const bench = exercises['press-banca'];

describe('nextTargets, weights', () => {
  test('Fácil steps up one set at a time, as in the example of data.md', () => {
    let sets = withKgs(50, 50, 50);
    const seen = [];
    for (let i = 0; i < 4; i++) {
      sets = nextTargets(bench, sets, 'facil').sets;
      seen.push(kgs(sets));
    }
    expect(seen).toEqual([[52.5, 50, 50], [52.5, 52.5, 50], [52.5, 52.5, 52.5], [55, 52.5, 52.5]]);
  });

  test('Demasiado is the exact reverse of a step up', () => {
    expect(kgs(nextTargets(bench, withKgs(52.5, 52.5, 50), 'demasiado').sets)).toEqual([52.5, 50, 50]);
    expect(kgs(nextTargets(bench, withKgs(50, 50, 50), 'demasiado').sets)).toEqual([50, 50, 47.5]);
  });

  test('says which set changed and by how much, with the step of the exercise', () => {
    const { sets, change } = nextTargets(exercises['remo-mancuernas'], withKgs(24, 22), 'facil');
    expect(kgs(sets)).toEqual([24, 24]);
    expect(change).toEqual({ set: 1, deltaKg: 2 });
  });

  test('Desafiante and no answer keep every weight', () => {
    const sets = withKgs(40, 37.5);
    expect(nextTargets(bench, sets, 'desafiante')).toEqual({ sets, change: null });
    expect(nextTargets(bench, sets, null)).toEqual({ sets, change: null });
  });

  test('never goes below 0 kg', () => {
    const { sets, change } = nextTargets(bench, withKgs(1), 'demasiado');
    expect(kgs(sets)).toEqual([0]);
    expect(change).toEqual({ set: 0, deltaKg: -1 });
  });

  test('small steps add up with no rounding drift', () => {
    const plate = { ...bench, step: 1.25 };
    let sets = withKgs(10.1);
    for (let i = 0; i < 8; i++) sets = nextTargets(plate, sets, 'facil').sets;
    expect(kgs(sets)).toEqual([20.1]);
  });

  test('body-weight and timed exercises keep their target', () => {
    const reps = [{ kg: null, reps: 6 }];
    expect(nextTargets(exercises.dominadas, reps, 'facil')).toEqual({ sets: reps, change: null });
    const time = [{ seconds: 45 }];
    expect(nextTargets(exercises.plancha, time, 'demasiado')).toEqual({ sets: time, change: null });
  });
});

describe('nextTargets, cardio', () => {
  const work = [{ kmh: 12, min: 2 }, { kmh: 12.5, min: 2 }];

  test('Fácil and Demasiado move every work set by 0.5 km/h', () => {
    expect(nextTargets(exercises.intervalos, work, 'facil')).toEqual({
      sets: [{ kmh: 12.5, min: 2 }, { kmh: 13, min: 2 }], change: { deltaKmh: 0.5 },
    });
    expect(nextTargets(exercises.intervalos, work, 'demasiado').sets).toEqual([{ kmh: 11.5, min: 2 }, { kmh: 12, min: 2 }]);
  });

  test('Desafiante keeps the speed', () => {
    expect(nextTargets(exercises.intervalos, work, 'desafiante')).toEqual({ sets: work, change: null });
  });
});

describe('progressRoutine', () => {
  test('starts from the logged numbers, so a long-press change counts', () => {
    const logged = { items: [{ exercise: 'press-banca', feel: 'facil', sets: [{ kg: 42.5, reps: 10 }, { kg: 40, reps: 10 }] }] };
    const next = progressRoutine(routineA(), logged, exercises);
    // Set 3 was not done, so its target stays as the base.
    expect(kgs(next.items[0].sets)).toEqual([42.5, 42.5, 37.5]);
    expect(next.items[0].reason).toEqual({ feel: 'facil', change: { set: 1, deltaKg: 2.5 } });
  });

  test('takes the reps from the routine, not from the log (the finish dialog decides them)', () => {
    const logged = { items: [{ exercise: 'press-banca', feel: 'desafiante', sets: [{ kg: 40, reps: 8 }, null, null] }] };
    expect(progressRoutine(routineA(), logged, exercises).items[0].sets).toEqual(routineA().items[0].sets);
  });

  test('takes the seconds of a timed exercise from the log', () => {
    const logged = { items: [{ exercise: 'plancha', feel: 'facil', sets: [{ seconds: 60 }] }] };
    expect(progressRoutine(routineB(), logged, exercises).items[2].sets).toEqual([{ seconds: 60 }]);
  });

  test('progresses only the cardio work sets', () => {
    const logged = {
      items: [{ exercise: 'intervalos', feel: 'facil', sets: [{ kmh: 12, min: 2 }, { kmh: 13, min: 2 }] }],
    };
    const cardio = progressRoutine(routineA(), logged, exercises).items[2].cardio;
    expect(cardio.sets).toEqual([{ kmh: 12.5, min: 2 }, { kmh: 13.5, min: 2 }]);
    expect(cardio.warmup).toEqual(routineA().items[2].cardio.warmup);
    expect(cardio.rest).toEqual(routineA().items[2].cardio.rest);
  });

  test('keeps exercises that the session did not log, and changes no input', () => {
    const routine = routineB();
    const logged = { items: [{ exercise: 'sentadilla', feel: 'demasiado', sets: routine.items[0].sets }] };
    const before = structuredClone({ routine, logged });
    const next = progressRoutine(routine, logged, exercises);
    expect(kgs(next.items[0].sets)).toEqual([60, 60, 55]);
    expect(next.items[0].reason).toEqual({ feel: 'demasiado', change: { set: 2, deltaKg: -5 } });
    expect(next.items.slice(1)).toEqual(routine.items.slice(1));
    expect({ routine, logged }).toEqual(before);
  });
});
