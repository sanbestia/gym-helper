"""Turn the sheet sets and the private plan file into the app records of docs/design/data.md.

The plan file (JSON, private, never in git) holds the owner's catalog and routines in the
app's format, without `updatedAt` and `deleted`:
  {"exercises": [{"id", "name", "kind", "step", "means", "muscles", "sheetNames"}...],
   "routines": [{"id", "name", "order", "items": [...]}...],
   "sheetKinds": {"<sheet name>": "cardio" | "time"}}          (optional)
A sheet name that no exercise lists in `sheetNames` becomes a new exercise: `sheetKinds` gives
its kind, else "bw" when every weight is 0, else "kg".
"""
import collections
import re
import unicodedata

KINDS = {"kg", "bw", "time", "cardio"}
DEFAULT_STEP = {"kg": 2.5, "bw": 0, "time": 0, "cardio": 0.5}
MIN_STEP_KG = 0.5            # smaller gaps in the history are typing slips, not a step
SECONDS_PER_MINUTE = 60      # the sheet logs timed exercises in minutes


def slug(text):
    """The app's id from a name ("Press de banca" -> "press-de-banca")."""
    plain = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "-", plain).strip("-") or "ejercicio"


def build(sets, plan, updated_at):
    """{"exercises", "routines", "sessions"}, every record stamped with `updated_at`."""
    exercises = {ex["id"]: dict(ex) for ex in plan["exercises"]}
    for ex in exercises.values():
        if ex["kind"] not in KINDS:
            raise ValueError(f'exercise {ex["id"]}: unknown kind {ex["kind"]!r}')
    by_sheet = _sheet_index(exercises)
    for name in _sheet_names(sets):
        if name not in by_sheet:
            ex = _new_exercise(name, [s for s in sets if s.exercise == name], plan.get("sheetKinds", {}), exercises)
            exercises[ex["id"]] = ex
            by_sheet[name] = ex["id"]
    stamp = {"updatedAt": updated_at, "deleted": False}
    return {
        "exercises": [{**ex, **stamp} for ex in exercises.values()],
        "routines": [{**r, **stamp} for r in plan["routines"]],
        "sessions": [{**s, **stamp} for s in _sessions(sets, by_sheet, exercises)],
    }


def _sheet_index(exercises):
    index = {}
    for ex in exercises.values():
        for name in ex.get("sheetNames", []):
            if name in index:
                raise ValueError(f"sheet name {name!r} is in two exercises: {index[name]} and {ex['id']}")
            index[name] = ex["id"]
    return index


def _sheet_names(sets):
    return list(dict.fromkeys(s.exercise for s in sets))


def _new_exercise(name, sets, sheet_kinds, taken):
    kind = sheet_kinds.get(name) or ("bw" if all(s.weight == 0 for s in sets) else "kg")
    ex_id, n = slug(name), 2
    while ex_id in taken:
        ex_id, n = f"{slug(name)}-{n}", n + 1
    step = _smallest_step(sets) if kind == "kg" else DEFAULT_STEP[kind]
    means = "peso corporal" if kind in ("bw", "time") else ""
    return {"id": ex_id, "name": name.strip(), "kind": kind, "step": step, "means": means,
            "muscles": {"p": [], "s": []}, "sheetNames": [name]}


def _smallest_step(sets):
    weights = sorted({s.weight for s in sets if s.weight > 0})
    gaps = [round(b - a, 2) for a, b in zip(weights, weights[1:]) if b - a >= MIN_STEP_KG]
    return min(gaps) if gaps else DEFAULT_STEP["kg"]


def _sessions(sets, by_sheet, exercises):
    grouped = collections.OrderedDict()
    for s in sets:
        session = grouped.setdefault(s.session, {"date": s.date, "routine": s.routine, "items": collections.OrderedDict()})
        session["items"].setdefault(s.exercise, []).append(s)
    for number, session in grouped.items():
        items = []
        for name, logged in session["items"].items():
            ex_id = by_sheet[name]
            kind = exercises[ex_id]["kind"]
            items.append({"exercise": ex_id, "name": name.strip(), "feel": None, "sets": [set_value(kind, s) for s in logged]})
        yield {"id": f"h-{number}", "routineId": None, "routineName": session["routine"], "date": session["date"], "items": items}


def set_value(kind, s):
    """One logged set in the app's shape for its kind."""
    if kind == "cardio":
        return {"part": "work", "kmh": s.weight, "min": s.reps}
    if kind == "time":
        return {"seconds": round(s.reps * SECONDS_PER_MINUTE), "kg": extra_kg(s.weight)}
    reps = int(s.reps) if s.reps == int(s.reps) else s.reps
    return {"kg": extra_kg(s.weight) if kind == "bw" else s.weight, "reps": reps}


def extra_kg(weight):
    """The extra weight of a body-weight or timed set: none (null) when the sheet has 0."""
    return weight if weight > 0 else None


def set_load(kind, value):
    """weight x reps of one app set, in the sheet's units (the check compares it with the sheet)."""
    if kind == "cardio":
        return value["kmh"] * value["min"]
    if kind == "time":
        return (value["kg"] or 0) * value["seconds"] / SECONDS_PER_MINUTE
    return (value["kg"] or 0) * value["reps"]
