// The owner's coverage rule (docs/design/index.md): every muscle is in at least 1 focused
// exercise (main muscle) or in at least 3 related exercises (main or secondary), counted over
// the unique non-cardio exercises of the rotation.

export const FOCUSED_NEEDED = 1;
export const RELATED_NEEDED = 3;

// { muscleId: { focused, related } } for the muscles that the rotation works.
export function muscleCoverage(routines, exercisesById) {
  const counts = {};
  const bump = (muscle, key) => {
    counts[muscle] ??= { focused: 0, related: 0 };
    counts[muscle][key] += 1;
  };
  for (const exercise of rotationExercises(routines, exercisesById)) {
    for (const m of exercise.muscles.p) { bump(m, 'focused'); bump(m, 'related'); }
    for (const m of exercise.muscles.s) bump(m, 'related');
  }
  return counts;
}

function rotationExercises(routines, exercisesById) {
  const ids = new Set(routines.filter((r) => !r.deleted).flatMap((r) => r.items.map((it) => it.exercise)));
  return [...ids].map((id) => exercisesById[id]).filter((ex) => ex && ex.kind !== 'cardio');
}

// The muscles of `muscleIds` that fail the rule, with their counts, in the order given.
export function coverageFailures(coverage, muscleIds) {
  return muscleIds
    .map((muscle) => ({ muscle, ...(coverage[muscle] ?? { focused: 0, related: 0 }) }))
    .filter((c) => c.focused < FOCUSED_NEEDED && c.related < RELATED_NEEDED);
}
