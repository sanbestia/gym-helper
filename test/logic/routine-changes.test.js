import { describe, expect, test } from 'vitest';
import { applyChanges, shapeChanges } from '../../public/js/shared/routine-changes.js';
import { routineA, routineB } from './sample-plan.js';

// A session of Rutina A: remo removed, sentadilla added first, one press set more,
// cardio with cool-down on, warm-up off and three work sets.
function changedSession() {
  const items = structuredClone(routineA().items).filter((it) => it.exercise !== 'remo-mancuernas');
  items[0].sets.push({ kg: 37.5, reps: 10 });
  const cardio = items[1].cardio;
  cardio.warmup.on = false;
  cardio.cooldown.on = true;
  cardio.sets.push({ kmh: 12.5, min: 2 });
  return [{ exercise: 'sentadilla', sets: [{ kg: 60, reps: 8 }] }, ...items];
}

describe('shapeChanges', () => {
  test('is empty when the session has the shape of the routine', () => {
    const items = structuredClone(routineA().items);
    items[0].sets[0].kg = 45; // a number, not shape
    expect(shapeChanges(routineA(), items)).toEqual([]);
  });

  test('lists every shape difference', () => {
    const summary = shapeChanges(routineA(), changedSession()).map(({ type, exercise, from, to, on, position }) =>
      ({ type, exercise, ...(from !== undefined && { from, to }), ...(on !== undefined && { on }), ...(position !== undefined && { position }) }));
    expect(summary).toEqual([
      { type: 'add', exercise: 'sentadilla', position: 0 },
      { type: 'remove', exercise: 'remo-mancuernas' },
      { type: 'sets', exercise: 'press-banca', from: 3, to: 4 },
      { type: 'warmup', exercise: 'intervalos', on: false },
      { type: 'cooldown', exercise: 'intervalos', on: true },
      { type: 'cardioSets', exercise: 'intervalos', from: 2, to: 3 },
    ]);
  });
});

describe('reps changes', () => {
  // Rutina A with set 3 of the press at 8 reps and one more set, the new one at 6 reps.
  function moreAndFewerReps() {
    const items = structuredClone(routineA().items);
    items[0].sets[2].reps = 8;
    items[0].sets.push({ kg: 37.5, reps: 6 });
    return items;
  }

  test('lists the reps of the sets that the routine and the session both have', () => {
    const changes = shapeChanges(routineA(), moreAndFewerReps());
    expect(changes.map((c) => c.type)).toEqual(['sets', 'reps']);
    expect(changes[1]).toEqual({ type: 'reps', exercise: 'press-banca', from: [10, 10, 10], to: [10, 10, 8] });
  });

  test('never lists a timed exercise or the weights', () => {
    const items = structuredClone(routineB().items);
    items[2].sets[0].seconds = 60;
    items[0].sets[0].kg = 65;
    expect(shapeChanges(routineB(), items)).toEqual([]);
  });

  test('a new set count alone keeps the reps of the routine sets; the reps change sets them', () => {
    const [sets, reps] = shapeChanges(routineA(), moreAndFewerReps());
    expect(applyChanges(routineA(), [sets]).items[0].sets.map((s) => s.reps)).toEqual([10, 10, 10, 6]);
    expect(applyChanges(routineA(), [sets, reps]).items[0].sets.map((s) => s.reps)).toEqual([10, 10, 8, 6]);
    expect(applyChanges(routineA(), [reps]).items[0].sets.map((s) => s.reps)).toEqual([10, 10, 8]);
  });
});

describe('applyChanges', () => {
  test('with every change, the routine has the shape of the session', () => {
    const session = changedSession();
    const updated = applyChanges(routineA(), shapeChanges(routineA(), session));
    expect(updated.items.map((it) => it.exercise)).toEqual(session.map((it) => it.exercise));
    expect(shapeChanges(updated, session)).toEqual([]);
  });

  test('applies only the chosen changes and changes no input', () => {
    const routine = routineA();
    const before = structuredClone(routine);
    const chosen = shapeChanges(routine, changedSession()).filter((c) => c.type === 'remove' || c.type === 'cooldown');
    const updated = applyChanges(routine, chosen);
    expect(updated.items.map((it) => it.exercise)).toEqual(['press-banca', 'intervalos']);
    expect(updated.items[1].cardio.cooldown.on).toBe(true);
    expect(updated.items[1].cardio.warmup.on).toBe(true);
    expect(updated.items[0].sets).toHaveLength(3);
    expect(routine).toEqual(before);
  });
});
