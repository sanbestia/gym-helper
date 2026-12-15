// Today's session while it is in progress (the "draft"), and the records it becomes.
// No screen code here, so the rules can be tested on their own.

// Cardio parts in order: warm-up (if on), work sets, cool-down (if on). Keys: w, s0..sN, c.
export function cardioParts(cardio) {
  const parts = [];
  if (cardio.warmup.on) parts.push({ key: 'w', part: 'warmup', value: cardio.warmup });
  cardio.sets.forEach((value, i) => parts.push({ key: `s${i}`, part: 'work', value }));
  if (cardio.cooldown.on) parts.push({ key: 'c', part: 'cooldown', value: cardio.cooldown });
  return parts;
}

// A session starts as a copy of its routine (docs/design/data.md), on the day `day`.
// `routineUpdatedAt` tells if the routine changed since (see renderNueva). The session keeps
// its start day, also when it ends after midnight.
export function startDraft(routine, day) {
  return { routineId: routine.id, routineUpdatedAt: routine.updatedAt, day, open: 0, items: routine.items.map(draftItem) };
}

export function draftItem(routineItem) {
  const item = structuredClone(routineItem);
  delete item.reason;
  return item.cardio ? { ...item, feel: null, done: {} } : { ...item, feel: null, done: item.sets.map(() => false) };
}

export function progress(item) {
  if (item.cardio) {
    const parts = cardioParts(item.cardio);
    return { done: parts.filter((p) => item.done[p.key]).length, total: parts.length };
  }
  return { done: item.done.filter(Boolean).length, total: item.sets.length };
}

// Sets marked done in the whole session, out of all its sets (cardio parts count as sets).
export function sessionProgress(draft) {
  return draft.items.map(progress).reduce((sum, p) => ({ done: sum.done + p.done, total: sum.total + p.total }), { done: 0, total: 0 });
}

export const allSetsDone = (item) => { const p = progress(item); return p.done === p.total; };
export const isFinished = (item) => allSetsDone(item) && item.feel != null;
export const sessionDone = (draft) => { const p = sessionProgress(draft); return p.total > 0 && p.done === p.total; };

// The exercises of a session that ends before all its sets are done, as the finish dialog lists
// them. Done and in progress ones go to the log with their marked sets; not started ones do not.
export function earlyFinishGroups(draft) {
  const groups = { done: [], inProgress: [], notStarted: [] };
  for (const item of draft.items) {
    const { done } = progress(item);
    const group = allSetsDone(item) ? 'done' : done > 0 ? 'inProgress' : 'notStarted';
    groups[group].push(item);
  }
  return groups;
}
export const anyMarked = (draft) => draft.items.some((it) => progress(it).done > 0 || it.feel);

// The session to show today. Until a set is marked, it follows its routine and the day: an edit
// in Rutinas, new targets from another device, or a new day start it again. Once the user changed
// its numbers (`edited`), it keeps them, and a new day only moves it to today. A session with marks
// stays as it is: one from an earlier day gets the unfinished note.
export function draftForToday(draft, routine, today) {
  if (anyMarked(draft)) return draft;
  if (draft.edited) return draft.day === today ? draft : { ...draft, day: today };
  const current = draft.day === today && routine.updatedAt === draft.routineUpdatedAt;
  return current ? draft : startDraft(routine, today);
}

// The start day of a session with marks that was left open on an earlier day, else null.
export const unfinishedDay = (draft, today) => (draft?.day && draft.day < today && anyMarked(draft) ? draft.day : null);

// One set more (a copy of the last) or one less, for this session only. Never fewer than 1.
export function changeSetCount(item, delta) {
  const sets = item.cardio ? item.cardio.sets : item.sets;
  if (delta > 0) {
    sets.push({ ...sets[sets.length - 1] });
    if (!item.cardio) item.done.push(false);
  } else if (sets.length > 1) {
    sets.pop();
    if (item.cardio) delete item.done[`s${sets.length}`];
    else item.done.pop();
  }
}

// The draft items in routine shape (for the "update the routine?" changes).
export const routineShape = (draft) =>
  draft.items.map(({ feel, done, ...item }) => item);

// The session record (docs/design/data.md, "Session"): only the sets done, and only the
// exercises with a set done. Names are snapshots of today.
export function sessionRecord(draft, { id, date, routineName, nameOf }) {
  const items = draft.items
    .map((item) => ({ exercise: item.exercise, name: nameOf(item.exercise), feel: item.feel, sets: doneSets(item) }))
    .filter((item) => item.sets.length);
  return { id, deleted: false, routineId: draft.routineId, routineName, date, items };
}

// What the progression needs from a session: each exercise with a set done, its answer, and its
// sets in their places, null for a set not done (cardio: the work sets only). With the places,
// a skipped set keeps its own target and the sets after it do not move up.
export function progressionInput(draft) {
  const items = draft.items
    .filter((item) => progress(item).done > 0)
    .map((item) => ({ exercise: item.exercise, feel: item.feel, sets: setsInPlace(item) }));
  return { items };
}

function setsInPlace(item) {
  if (!item.cardio) return item.sets.map((s, i) => (item.done[i] ? { ...s } : null));
  return item.cardio.sets.map((s, i) => (item.done[`s${i}`] ? { kmh: s.kmh, min: s.min } : null));
}

function doneSets(item) {
  if (!item.cardio) return item.sets.filter((_, i) => item.done[i]).map((s) => ({ ...s }));
  return cardioParts(item.cardio)
    .filter((p) => item.done[p.key])
    .map((p) => ({ part: p.part, kmh: p.value.kmh, min: p.value.min }));
}

// The newest session that has this exercise, and its item.
export function lastTimeOf(exerciseId, sessions) {
  let best = null;
  for (const s of sessions) {
    if (s.deleted) continue;
    const item = s.items.find((it) => it.exercise === exerciseId);
    if (item && (!best || s.date > best.session.date)) best = { session: s, item };
  }
  return best;
}

// A first target for an exercise added today: its last logged sets, or a plain start.
export function defaultItem(exercise, sessions) {
  const last = lastTimeOf(exercise.id, sessions);
  if (exercise.kind === 'cardio') {
    const work = last?.item.sets.filter((s) => s.part === 'work').map(({ kmh, min }) => ({ kmh, min }));
    return {
      exercise: exercise.id,
      cardio: {
        warmup: { on: false, kmh: 6, min: 5 }, sets: work?.length ? work : [{ kmh: 8, min: 10 }],
        rest: { kmh: 5, min: 2 }, cooldown: { on: false, kmh: 6, min: 5 },
      },
    };
  }
  if (last) return { exercise: exercise.id, sets: last.item.sets.map((s) => ({ ...s })) };
  const first = { kg: { kg: 0, reps: 10 }, bw: { kg: null, reps: 10 }, time: { seconds: 30 } }[exercise.kind];
  return { exercise: exercise.id, trial: true, sets: [first, first, first].map((s) => ({ ...s })) };
}
