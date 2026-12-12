// The rotation: which routine comes next (docs/design/data.md, "Rotation").

const live = (records) => records.filter((r) => !r.deleted);
const byOrder = (a, b) => a.order - b.order;

// The routine after the routine of the newest session, in `order`; after the last, the first.
// Sessions whose routine no longer exists do not count. With no such session, the first routine.
export function nextRoutineId(routines, sessions) {
  const ordered = live(routines).sort(byOrder);
  if (!ordered.length) return null;
  const last = newestSessionOf(ordered, live(sessions));
  if (!last) return ordered[0].id;
  const i = ordered.findIndex((r) => r.id === last.routineId);
  return ordered[(i + 1) % ordered.length].id;
}

function newestSessionOf(routines, sessions) {
  const ids = new Set(routines.map((r) => r.id));
  return sessions
    .filter((s) => ids.has(s.routineId))
    .reduce((newest, s) => (!newest || isNewer(s, newest) ? s : newest), null);
}

// By date; on the same date, the one saved last.
const isNewer = (a, b) => a.date > b.date || (a.date === b.date && Date.parse(a.updatedAt) > Date.parse(b.updatedAt));
