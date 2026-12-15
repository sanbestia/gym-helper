import { describe, expect, test } from 'vitest';
import { progressRoutine } from '../../public/js/shared/progression.js';
import { applyChanges, shapeChanges } from '../../public/js/shared/routine-changes.js';
import { allSetsDone, changeSetCount, defaultItem, earlyFinishGroups, isFinished, lastTimeOf, progress, progressionInput, routineShape, sessionDone, sessionProgress, sessionRecord, startDraft, draftForToday, unfinishedDay } from '../../public/js/session.js';
import { exercises, routineA, session } from './sample-plan.js';

const names = { 'press-banca': 'Press de banca', 'remo-mancuernas': 'Remo con mancuernas', intervalos: 'Intervalos' };
const record = (draft) => sessionRecord(draft, { id: 's1', date: '2026-12-12', routineName: 'Rutina A', nameOf: (id) => names[id] });

describe('the draft of a session', () => {
  test('starts as a copy of the routine with nothing done', () => {
    const draft = startDraft(routineA());
    expect(draft.items.map(progress)).toEqual([{ done: 0, total: 3 }, { done: 0, total: 2 }, { done: 0, total: 3 }]);
    expect(shapeChanges(routineA(), routineShape(draft))).toEqual([]);
  });

  test('its progress counts every set of the session, the cardio parts too', () => {
    const draft = startDraft(routineA());
    expect(sessionProgress(draft)).toEqual({ done: 0, total: 8 });
    draft.items[0].done = [true, false, true];
    draft.items[2].done = { w: true };
    expect(sessionProgress(draft)).toEqual({ done: 3, total: 8 });
  });

  test('keeps only the sets done, and only the exercises with a set done', () => {
    const draft = startDraft(routineA());
    draft.items[0].done = [true, false, true];
    draft.items[0].sets[2].kg = 35;
    draft.items[0].feel = 'desafiante';
    draft.items[2].done = { w: true, s1: true };
    expect(record(draft)).toEqual({
      id: 's1', deleted: false, routineId: 'rutina-a', routineName: 'Rutina A', date: '2026-12-12',
      items: [
        { exercise: 'press-banca', name: 'Press de banca', feel: 'desafiante', sets: [{ kg: 40, reps: 10 }, { kg: 35, reps: 10 }] },
        { exercise: 'intervalos', name: 'Intervalos', feel: null, sets: [{ part: 'warmup', kmh: 8, min: 5 }, { part: 'work', kmh: 12.5, min: 2 }] },
      ],
    });
  });

  test('a skipped set keeps its own target in the progression; the sets after it stay in their places', () => {
    const draft = startDraft(routineA());
    draft.items[0].done = [true, false, true];
    draft.items[0].feel = 'facil';
    draft.items[2].done = { s1: true };
    draft.items[2].feel = 'facil';
    const next = progressRoutine(routineA(), progressionInput(draft), exercises);
    expect(next.items[0].sets.map((s) => s.kg)).toEqual([40, 40, 40]);
    expect(next.items[1]).toEqual(routineA().items[1]);
    expect(next.items[2].cardio.sets).toEqual([{ kmh: 12.5, min: 2 }, { kmh: 13, min: 2 }]);
  });

  test('one set more or less changes the shape, never below one set', () => {
    const draft = startDraft(routineA());
    changeSetCount(draft.items[0], 1);
    changeSetCount(draft.items[1], -1);
    changeSetCount(draft.items[1], -1);
    changeSetCount(draft.items[2], 1);
    expect(draft.items[0].sets).toHaveLength(4);
    expect(draft.items[0].done).toEqual([false, false, false, false]);
    expect(draft.items[1].sets).toHaveLength(1);
    const types = shapeChanges(routineA(), routineShape(draft)).map((c) => `${c.type}:${c.exercise}`);
    expect(types).toEqual(['sets:press-banca', 'sets:remo-mancuernas', 'cardioSets:intervalos']);
    expect(shapeChanges(applyChanges(routineA(), shapeChanges(routineA(), routineShape(draft))), routineShape(draft))).toEqual([]);
  });

  test('starts again on a routine change or a new day until a mark; an edited session keeps its numbers and moves to the new day', () => {
    const routine = routineA();
    const changed = { ...routine, updatedAt: '2026-11-20T10:00:00.000Z' };
    const draft = startDraft(routine, '2026-12-14');
    expect(draftForToday(draft, routine, '2026-12-14')).toBe(draft);
    expect(draftForToday(draft, changed, '2026-12-14')).toEqual(startDraft(changed, '2026-12-14'));
    expect(draftForToday(draft, routine, '2026-12-15')).toEqual(startDraft(routine, '2026-12-15'));

    draft.items[0].sets[0].kg = 42.5;
    draft.edited = true;
    expect(draftForToday(draft, changed, '2026-12-14')).toBe(draft);
    expect(draftForToday(draft, routine, '2026-12-15')).toEqual({ ...draft, day: '2026-12-15' });

    draft.items[0].done[1] = true;
    expect(draftForToday(draft, changed, '2026-12-15')).toBe(draft);
  });

  test('an exercise is finished when every set is done and it has an answer', () => {
    const item = startDraft(routineA()).items[1];
    item.done = [true, true];
    expect(isFinished(item)).toBe(false);
    item.feel = 'facil';
    expect(isFinished(item)).toBe(true);
  });

  test('the session is done when every set is marked, also with no answers', () => {
    const draft = startDraft(routineA());
    draft.items[0].done = [true, true, true];
    draft.items[1].done = [true, true];
    expect(allSetsDone(draft.items[0])).toBe(true);
    expect(sessionDone(draft)).toBe(false);
    draft.items[2].done = { w: true, s0: true, s1: true };
    expect(sessionDone(draft)).toBe(true);
    expect(sessionDone({ items: [] })).toBe(false);
  });

  test('an early finish lists the exercises as done, in progress and not started', () => {
    const draft = startDraft(routineA());
    draft.items[1].done = [true, true];
    draft.items[2].done = { w: true };
    const groups = earlyFinishGroups(draft);
    const ids = (items) => items.map((it) => it.exercise);
    expect({ done: ids(groups.done), inProgress: ids(groups.inProgress), notStarted: ids(groups.notStarted) })
      .toEqual({ done: ['remo-mancuernas'], inProgress: ['intervalos'], notStarted: ['press-banca'] });
  });
});

describe('last time and new exercises', () => {
  const history = [
    session('rutina-a', '2026-12-01', undefined, { items: [{ exercise: 'press-banca', sets: [{ kg: 40, reps: 10 }] }] }),
    session('rutina-c', '2026-12-08', undefined, { items: [{ exercise: 'press-banca', sets: [{ kg: 42.5, reps: 8 }] }] }),
    session('rutina-c', '2026-12-10', undefined, { deleted: true, items: [{ exercise: 'press-banca', sets: [{ kg: 99, reps: 1 }] }] }),
  ];

  test('last time is the newest session with the exercise, from any routine, not deleted', () => {
    expect(lastTimeOf('press-banca', history).session.date).toBe('2026-12-08');
    expect(lastTimeOf('sentadilla', history)).toBeNull();
  });

  test('a new exercise starts from its last sets, or from a plain trial target', () => {
    expect(defaultItem(exercises['press-banca'], history)).toEqual({ exercise: 'press-banca', sets: [{ kg: 42.5, reps: 8 }] });
    expect(defaultItem(exercises.dominadas, history)).toMatchObject({ trial: true, sets: [{ kg: null, reps: 10 }, { kg: null, reps: 10 }, { kg: null, reps: 10 }] });
    expect(defaultItem(exercises.intervalos, []).cardio.sets).toEqual([{ kmh: 8, min: 10 }]);
  });
});

test('a session left open on an earlier day keeps its start day, and only a marked one waits for the user', () => {
  const draft = startDraft(routineA(), '2026-12-13');
  expect(draft.day).toBe('2026-12-13');
  expect(unfinishedDay(draft, '2026-12-14')).toBeNull();
  draft.items[0].done[0] = true;
  expect(unfinishedDay(draft, '2026-12-13')).toBeNull();
  expect(unfinishedDay(draft, '2026-12-14')).toBe('2026-12-13');
  // A draft from before the start day was stored has no day, and never waits.
  delete draft.day;
  expect(unfinishedDay(draft, '2026-12-14')).toBeNull();
});
