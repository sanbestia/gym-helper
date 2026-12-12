"""The checks of docs/design/import.md, run on what the SQL really stores.

The SQL runs on an empty SQLite database built from migrations/, the records are read back
from it, and their totals are compared with the sheet: the number of sessions with the
"Sesiones totales" cell, and per year the number of sets and the sum of weight x reps.
"""
import collections
import json
import pathlib
import sqlite3

from records import set_load

MIGRATIONS = pathlib.Path(__file__).resolve().parents[2] / "migrations"
LOAD_TOLERANCE = 1e-6


def stored_records(sql, user_id):
    """Run the migrations and the SQL in memory, and read back the user's records."""
    db = sqlite3.connect(":memory:")
    try:
        for migration in sorted(MIGRATIONS.glob("*.sql")):
            db.executescript(migration.read_text(encoding="utf-8"))
        db.executescript(sql)
        read = lambda table: [json.loads(d) for (d,) in db.execute(f"SELECT data FROM {table} WHERE user_id = ?", (user_id,))]
        return {table: read(table) for table in ("exercises", "routines", "sessions")}
    finally:
        db.close()


def sheet_totals(sets):
    totals = collections.defaultdict(lambda: [0, 0.0])
    for s in sets:
        year = totals[s.date[:4]]
        year[0] += 1
        year[1] += s.weight * s.reps
    return dict(totals)


def stored_totals(records):
    kinds = {ex["id"]: ex["kind"] for ex in records["exercises"]}
    totals = collections.defaultdict(lambda: [0, 0.0])
    for session in records["sessions"]:
        year = totals[session["date"][:4]]
        for item in session["items"]:
            for value in item["sets"]:
                year[0] += 1
                year[1] += set_load(kinds[item["exercise"]], value)
    return dict(totals)


def problems(sheet_session_count, sets, records):
    """A list of the differences in words; empty when the import is complete."""
    found = []
    if len(records["sessions"]) != sheet_session_count:
        found.append(f'sessions: the sheet says {sheet_session_count}, the import has {len(records["sessions"])}')
    want, got = sheet_totals(sets), stored_totals(records)
    for year in sorted(set(want) | set(got)):
        (want_sets, want_load), (got_sets, got_load) = want.get(year, [0, 0.0]), got.get(year, [0, 0.0])
        if want_sets != got_sets:
            found.append(f"{year}: the sheet has {want_sets} sets, the import has {got_sets}")
        if abs(want_load - got_load) > LOAD_TOLERANCE * max(1.0, want_load):
            found.append(f"{year}: weight x reps is {want_load:.1f} in the sheet and {got_load:.1f} in the import")
    return found


def report(sheet_session_count, sets, records):
    lines = [f"Sessions: sheet {sheet_session_count}, import {len(records['sessions'])}"]
    got = stored_totals(records)
    for year, (count, load) in sorted(sheet_totals(sets).items()):
        lines.append(f"{year}: sets {count} / {got.get(year, [0])[0]}, weight x reps {load:.1f} / {got.get(year, [0, 0.0])[1]:.1f}")
    return "\n".join(lines)
