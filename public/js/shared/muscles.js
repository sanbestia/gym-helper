// The muscles that the app counts, in body order (top to bottom). Exercises name them by id
// in `muscles.p` (main) and `muscles.s` (secondary); see docs/design/data.md.
export const MUSCLES = [
  ['pectorals', 'Pectorales'],
  ['anterior_delts', 'Deltoides anterior'],
  ['lateral_delts', 'Deltoides lateral'],
  ['posterior_delts', 'Deltoides posterior'],
  ['upper_traps', 'Trapecio superior'],
  ['mid_lower_traps', 'Trapecio medio e inferior, romboides'],
  ['lats', 'Dorsal ancho'],
  ['teres_rotator', 'Redondo mayor e infraespinoso'],
  ['biceps', 'Bíceps'],
  ['triceps', 'Tríceps'],
  ['forearm_flexors', 'Flexores del antebrazo'],
  ['forearm_extensors', 'Extensores del antebrazo'],
  ['abs', 'Recto abdominal'],
  ['obliques', 'Oblicuos'],
  ['erector_spinae', 'Erectores espinales'],
  ['hip_flexors', 'Flexores de cadera'],
  ['gluteus_maximus', 'Glúteo mayor'],
  ['gluteus_medius', 'Glúteo medio y abductores'],
  ['adductors', 'Aductores'],
  ['quadriceps', 'Cuádriceps'],
  ['hamstrings', 'Isquiotibiales'],
  ['calves', 'Gemelos, sóleo y tibial'],
].map(([id, name]) => ({ id, name }));

export const MAIN_WEIGHT = 1;
export const SECONDARY_WEIGHT = 0.5;

// Sets per muscle (docs/design/screens.md, Músculos): a set counts 1 for each main muscle and
// 0.5 for each secondary one. Cardio does not count.
// `entries` is a list of { exercise, sets, where }: `sets` is a number, `where` says where it comes from.
// Returns { sets: { muscleId: n }, users: { muscleId: [{ exercise, role, sets, where }] } }.
export function setsPerMuscle(entries, exercisesById) {
  const sets = {}, users = {};
  for (const { exercise: id, sets: n, where } of entries) {
    const exercise = exercisesById[id];
    if (!exercise || exercise.kind === 'cardio') continue;
    for (const [list, weight, role] of [[exercise.muscles.p, MAIN_WEIGHT, 'principal'], [exercise.muscles.s, SECONDARY_WEIGHT, 'secundario']]) {
      for (const muscle of list) {
        sets[muscle] = (sets[muscle] ?? 0) + weight * n;
        (users[muscle] ??= []).push({ exercise: id, role, sets: n, where });
      }
    }
  }
  return { sets, users };
}

// One entry per exercise of each routine: one full rotation.
export const rotationEntries = (routines) => routines.flatMap((r) =>
  r.items.filter((it) => !it.cardio).map((it) => ({ exercise: it.exercise, sets: it.sets.length, where: r.name })));

// One entry per exercise of each session on or after `fromDay` ('YYYY-MM-DD'), work sets only.
export const sessionEntries = (sessions, fromDay) => sessions
  .filter((s) => !s.deleted && s.date >= fromDay)
  .flatMap((s) => s.items.map((it) => ({
    exercise: it.exercise, sets: it.sets.filter((set) => !set.part || set.part === 'work').length, where: s.date,
  })));
