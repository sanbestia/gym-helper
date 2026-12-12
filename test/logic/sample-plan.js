// A made-up plan for the logic tests. It is not the owner's plan (that one is private).

export const exercises = {
  'press-banca': { id: 'press-banca', kind: 'kg', step: 2.5, muscles: { p: ['pectorals'], s: ['anterior_delts', 'triceps'] } },
  'remo-mancuernas': { id: 'remo-mancuernas', kind: 'kg', step: 2, muscles: { p: ['lats'], s: ['biceps', 'posterior_delts'] } },
  'sentadilla': { id: 'sentadilla', kind: 'kg', step: 5, muscles: { p: ['quadriceps', 'gluteus_maximus'], s: ['erector_spinae'] } },
  'dominadas': { id: 'dominadas', kind: 'bw', step: 1, muscles: { p: ['lats'], s: ['biceps'] } },
  'plancha': { id: 'plancha', kind: 'time', step: 5, muscles: { p: ['abs'], s: [] } },
  'intervalos': { id: 'intervalos', kind: 'cardio', step: 0.5, muscles: { p: ['quadriceps'], s: ['calves'] } },
};

const kgSets = (...pairs) => pairs.map(([kg, reps]) => ({ kg, reps }));

export const cardioItem = () => ({
  exercise: 'intervalos',
  cardio: {
    warmup: { on: true, kmh: 8, min: 5 },
    sets: [{ kmh: 12, min: 2 }, { kmh: 12.5, min: 2 }],
    rest: { kmh: 5, min: 2 },
    cooldown: { on: false, kmh: 7, min: 3 },
  },
});

export const routineA = () => ({
  id: 'rutina-a', name: 'Rutina A', order: 2, updatedAt: '2026-11-02T10:00:00.000Z', deleted: false,
  items: [
    { exercise: 'press-banca', sets: kgSets([40, 10], [40, 10], [37.5, 10]) },
    { exercise: 'remo-mancuernas', sets: kgSets([24, 12], [24, 12]) },
    cardioItem(),
  ],
});

export const routineB = () => ({
  id: 'rutina-b', name: 'Rutina B', order: 1, updatedAt: '2026-11-02T10:00:00.000Z', deleted: false,
  items: [
    { exercise: 'sentadilla', sets: kgSets([60, 8], [60, 8], [60, 8]) },
    { exercise: 'dominadas', sets: [{ kg: null, reps: 6 }, { kg: null, reps: 6 }] },
    { exercise: 'plancha', sets: [{ seconds: 45 }] },
  ],
});

export const routineC = () => ({
  id: 'rutina-c', name: 'Rutina C', order: 3, updatedAt: '2026-11-02T10:00:00.000Z', deleted: false,
  items: [{ exercise: 'press-banca', sets: kgSets([40, 10]) }],
});

export const session = (routineId, date, updatedAt = `${date}T20:15:00.000-03:00`, extra = {}) => ({
  id: `s-${routineId}-${date}`, routineId, date, updatedAt, deleted: false, items: [], ...extra,
});
