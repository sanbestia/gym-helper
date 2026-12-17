// The progression rule (docs/design/data.md, "Progression rule").
// The feel answer, not the logged reps, decides the next targets.

export const CARDIO_STEP_KMH = 0.5;
const direction = { facil: 1, desafiante: 0, demasiado: -1 };
const round2 = (x) => Math.round(x * 100) / 100;

// Next targets of one exercise from the sets done and the answer.
// Returns { sets, change }: change is { set, deltaKg } for weights, { deltaKmh } for cardio, or null.
export function nextTargets(exercise, sets, feel) {
  const dir = direction[feel] ?? 0;
  if (exercise.kind === 'cardio') return nextCardio(sets, dir);
  if (exercise.kind !== 'kg' || dir === 0) return { sets, change: null };
  const kgs = sets.map((s) => s.kg);
  const set = setToChange(kgs, dir);
  const kg = Math.max(0, round2(kgs[set] + dir * exercise.step));
  return {
    sets: sets.map((s, i) => (i === set ? { ...s, kg } : s)),
    change: { set, deltaKg: round2(kg - kgs[set]) },
  };
}

// Up: the first set lighter than the set before it; if all are equal, the first set.
// Down, the exact reverse: the last set heavier than the set after it; if all are equal, the last set.
export function setToChange(kgs, dir) {
  if (dir > 0) {
    const i = kgs.findIndex((kg, j) => j > 0 && kg < kgs[j - 1]);
    return i === -1 ? 0 : i;
  }
  for (let j = kgs.length - 2; j >= 0; j--) if (kgs[j] > kgs[j + 1]) return j;
  return kgs.length - 1;
}

function nextCardio(sets, dir) {
  if (dir === 0) return { sets, change: null };
  const deltaKmh = dir * CARDIO_STEP_KMH;
  return { sets: sets.map((s) => ({ ...s, kmh: Math.max(0, round2(s.kmh + deltaKmh)) })), change: { deltaKmh } };
}

// The routine with the next targets for each exercise that the session logged.
// `logged.items[].sets` holds each set in its place, null for a set not done (progressionInput in
// session.js; cardio: the work sets only). The base is the routine's targets, with the logged
// numbers in their places, so a long-press change counts and a skipped set keeps its target.
// Reps are the exception: they come from the routine, because the finish dialog asks the owner
// about them (routine-changes.js), and the routine has the chosen ones already.
// Each progressed item keeps `reason: { feel, change }`, so the screen can say why the target moved.
export function progressRoutine(routine, logged, exercisesById) {
  const byExercise = new Map(logged.items.map((it) => [it.exercise, it]));
  const items = routine.items.map((item) => {
    const done = byExercise.get(item.exercise);
    const exercise = exercisesById[item.exercise];
    if (!done || !exercise) return item;
    return item.cardio ? progressCardioItem(item, done, exercise) : progressSetsItem(item, done, exercise);
  });
  return { ...routine, items };
}

function progressSetsItem(item, done, exercise) {
  const base = item.sets.map((target, i) => withTargetReps(done.sets[i], target) ?? target);
  const { sets, change } = nextTargets(exercise, base, done.feel);
  return { ...item, sets, reason: { feel: done.feel ?? null, change } };
}

const withTargetReps = (logged, target) => (logged && 'reps' in target ? { ...logged, reps: target.reps } : logged);

// Only the work sets progress; warm-up, cool-down and rest stay.
function progressCardioItem(item, done, exercise) {
  const base = item.cardio.sets.map((target, i) => done.sets[i] ?? target);
  const { sets, change } = nextTargets(exercise, base, done.feel);
  return { ...item, cardio: { ...item.cardio, sets }, reason: { feel: done.feel ?? null, change } };
}
