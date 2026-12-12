// The made-up plan of the logic tests, with the names that the screens show.
import { exercises, routineA, routineB, session } from '../logic/sample-plan.js';

const names = {
  'press-banca': 'Press de banca', 'remo-mancuernas': 'Remo con mancuernas', sentadilla: 'Sentadilla',
  dominadas: 'Dominadas', plancha: 'Plancha', intervalos: 'Intervalos',
};
const stamp = { updatedAt: '2026-11-02T10:00:00.000Z', deleted: false };

export const plan = {
  exercises: Object.values(exercises).map((ex) => ({ ...ex, ...stamp, name: names[ex.id], means: ex.id === 'press-banca' ? 'discos' : undefined })),
  routines: [routineA(), routineB()],
  // Rutina B was the last session, so Rutina A is next.
  sessions: [
    session('rutina-a', '2026-12-08', undefined, { routineName: 'Rutina A', items: [{ exercise: 'press-banca', name: 'Press de banca', feel: 'desafiante', sets: [{ kg: 40, reps: 10 }, { kg: 40, reps: 9 }] }] }),
    session('rutina-b', '2026-12-10', undefined, { routineName: 'Rutina B', items: [{ exercise: 'sentadilla', name: 'Sentadilla', feel: 'facil', sets: [{ kg: 60, reps: 8 }] }] }),
  ],
};
