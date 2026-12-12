import { describe, expect, test } from 'vitest';
import { applyChanges, shapeChanges } from '../../public/js/shared/routine-changes.js';
import { routineA } from './sample-plan.js';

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
