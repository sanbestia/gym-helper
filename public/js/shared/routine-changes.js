// The differences between a finished session and its routine that the owner decides, offered in the
// "update the routine?" dialog (docs/design/data.md, "A session is a copy of its routine").
// Reps are listed too, because the owner decides them (2026-12-17). The other numbers (kg,
// seconds, km/h, minutes) are not listed: the progression rule handles them.

const clone = (x) => structuredClone(x);

// Each change: { type, exercise, ... } with type add, remove, sets, reps, warmup, cooldown or cardioSets.
// Session items have the same shape as routine items: { exercise, sets } or { exercise, cardio }.
export function shapeChanges(routine, sessionItems) {
  const inRoutine = new Map(routine.items.map((it) => [it.exercise, it]));
  const inSession = new Map(sessionItems.map((it) => [it.exercise, it]));
  const added = sessionItems
    .map((item, position) => ({ type: 'add', exercise: item.exercise, position, item: clone(item) }))
    .filter((c) => !inRoutine.has(c.exercise));
  const removed = routine.items
    .filter((it) => !inSession.has(it.exercise))
    .map((it) => ({ type: 'remove', exercise: it.exercise }));
  const changed = routine.items
    .filter((it) => inSession.has(it.exercise))
    .flatMap((it) => itemChanges(it, inSession.get(it.exercise)));
  return [...added, ...removed, ...changed];
}

function itemChanges(routineItem, sessionItem) {
  const exercise = routineItem.exercise;
  if (!routineItem.cardio) return [...setCountChange(routineItem, sessionItem), ...repsChange(routineItem, sessionItem)];
  const a = routineItem.cardio, b = sessionItem.cardio, changes = [];
  for (const part of ['warmup', 'cooldown']) {
    if (a[part].on !== b[part].on) changes.push({ type: part, exercise, on: b[part].on, value: clone(b[part]) });
  }
  if (a.sets.length !== b.sets.length) {
    changes.push({ type: 'cardioSets', exercise, from: a.sets.length, to: b.sets.length, sets: clone(b.sets) });
  }
  return changes;
}

function setCountChange(routineItem, sessionItem) {
  const from = routineItem.sets.length, to = sessionItem.sets.length;
  return from === to ? [] : [{ type: 'sets', exercise: routineItem.exercise, from, to, sets: clone(sessionItem.sets) }];
}

// The reps of the sets that the routine and the session both have. Sets with no reps (a timed
// exercise) are never listed.
function repsChange(routineItem, sessionItem) {
  const count = Math.min(routineItem.sets.length, sessionItem.sets.length);
  const repsOf = (sets) => sets.slice(0, count).map((s) => s.reps);
  const from = repsOf(routineItem.sets), to = repsOf(sessionItem.sets);
  if (from.some((reps) => typeof reps !== 'number') || from.every((reps, i) => reps === to[i])) return [];
  return [{ type: 'reps', exercise: routineItem.exercise, from, to }];
}

// The routine with the chosen changes, in the order shapeChanges lists them.
// Adds come before removes, so each add lands at its position in the session. A set count change
// keeps the routine's own sets and takes only the new ones from the session, so the reps of the
// other sets change only with their own reps change.
export function applyChanges(routine, changes) {
  const items = clone(routine.items);
  const find = (exercise) => items.find((it) => it.exercise === exercise);
  for (const c of changes) {
    if (c.type === 'add') items.splice(Math.min(c.position, items.length), 0, clone(c.item));
    else if (c.type === 'remove') items.splice(items.indexOf(find(c.exercise)), 1);
    else if (c.type === 'sets') find(c.exercise).sets = resized(find(c.exercise).sets, c.sets);
    else if (c.type === 'reps') c.to.forEach((reps, i) => { find(c.exercise).sets[i].reps = reps; });
    else if (c.type === 'cardioSets') find(c.exercise).cardio.sets = clone(c.sets);
    else find(c.exercise).cardio[c.type] = clone(c.value);
  }
  return { ...routine, items };
}

const resized = (routineSets, sessionSets) => sessionSets.map((s, i) => clone(routineSets[i] ?? s));
