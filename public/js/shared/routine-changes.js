// The shape differences between a finished session and its routine, offered in the
// "update the routine?" dialog (docs/design/data.md, "A session is a copy of its routine").
// Numbers (kg, reps, km/h, minutes) are not shape: the progression rule handles them.

const clone = (x) => structuredClone(x);

// Each change: { type, exercise, ... } with type add, remove, sets, warmup, cooldown or cardioSets.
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
  if (!routineItem.cardio) {
    const from = routineItem.sets.length, to = sessionItem.sets.length;
    return from === to ? [] : [{ type: 'sets', exercise, from, to, sets: clone(sessionItem.sets) }];
  }
  const a = routineItem.cardio, b = sessionItem.cardio, changes = [];
  for (const part of ['warmup', 'cooldown']) {
    if (a[part].on !== b[part].on) changes.push({ type: part, exercise, on: b[part].on, value: clone(b[part]) });
  }
  if (a.sets.length !== b.sets.length) {
    changes.push({ type: 'cardioSets', exercise, from: a.sets.length, to: b.sets.length, sets: clone(b.sets) });
  }
  return changes;
}

// The routine with the chosen changes, in the order shapeChanges lists them.
// Adds come before removes, so each add lands at its position in the session.
export function applyChanges(routine, changes) {
  const items = clone(routine.items);
  const find = (exercise) => items.find((it) => it.exercise === exercise);
  for (const c of changes) {
    if (c.type === 'add') items.splice(Math.min(c.position, items.length), 0, clone(c.item));
    else if (c.type === 'remove') items.splice(items.indexOf(find(c.exercise)), 1);
    else if (c.type === 'sets') find(c.exercise).sets = clone(c.sets);
    else if (c.type === 'cardioSets') find(c.exercise).cardio.sets = clone(c.sets);
    else find(c.exercise).cardio[c.type] = clone(c.value);
  }
  return { ...routine, items };
}
