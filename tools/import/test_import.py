"""Tests of the sheet import. Made-up exercises and numbers only (AGENTS.md)."""
import datetime
import sqlite3
import unittest

import checks
import records
import registro
import sql

UPDATED_AT = "2026-12-12T00:00:00.000Z"
USER = "user-1"


def block(session, routine, date):
    return [session, None, None, routine, None, None, date, None, None]


def grid():
    """Two sessions of the sheet layout: a blank set cell, an empty weight, minutes and extra kg for a plank."""
    return [
        ["Sesiones totales:", 2] + [None] * 18,
        [None, None] + block(1, "Rutina A", datetime.datetime(2025, 12, 30)) + block(2, "Rutina B", datetime.date(2026, 1, 2)),
        ["Ejercicio", None] + ["Peso / Velocidad"] * 18,
        ["Press de banca", None, 40, 40, 37.5, None, 10, 10, 9, None, 3] + [None] * 9,
        ["Fondos", None, None, None, None, None, 12, 10, None, None, 2] + [None] * 9,
        ["Plancha (x)", None] + [None] * 9 + [5, None, None, None, 1.5, None, None, None, 1],
        ["Intervalos", None] + [None] * 9 + [12, 12, None, None, 2, 2, None, None, 2],
        ["Remo", None] + [None] * 18,
    ]


PLAN = {
    "exercises": [{"id": "press-banca", "name": "Press de banca", "kind": "kg", "step": 2.5, "means": "discos",
                   "muscles": {"p": ["pectorals"], "s": []}, "sheetNames": ["Press de banca"]}],
    "routines": [{"id": "rutina-a", "name": "Rutina A", "order": 1,
                  "items": [{"exercise": "press-banca", "sets": [{"kg": 40, "reps": 10}]}]}],
    "sheetKinds": {"Plancha (x)": "time", "Intervalos": "cardio"},
}


def built():
    sets = registro.parse_sets(grid())
    return sets, records.build(sets, PLAN, UPDATED_AT)


class ParseSheet(unittest.TestCase):
    def test_reads_each_logged_set_with_its_session(self):
        sets = registro.parse_sets(grid())
        self.assertEqual(registro.total_sessions(grid()), 2)
        self.assertEqual(len(sets), 8)
        self.assertEqual(sets[0], registro.SheetSet(1, "Rutina A", "2025-12-30", "Press de banca", 1, 40.0, 10.0))
        self.assertEqual([(s.weight, s.reps) for s in sets if s.exercise == "Fondos"], [(0.0, 12.0), (0.0, 10.0)])
        self.assertEqual({s.date for s in sets if s.session == 2}, {"2026-01-02"})

    def test_refuses_a_sheet_without_the_session_count(self):
        bad = grid()
        bad[0][0] = "Ejercicio"
        with self.assertRaises(ValueError):
            registro.total_sessions(bad)


class BuildRecords(unittest.TestCase):
    def test_sets_take_the_shape_of_their_kind(self):
        _, out = built()
        by_id = {s["id"]: s for s in out["sessions"]}
        first, second = by_id["h-1"], by_id["h-2"]
        self.assertEqual(first["routineName"], "Rutina A")
        self.assertIsNone(first["routineId"])
        self.assertEqual(first["items"][0]["sets"][2], {"kg": 37.5, "reps": 9})
        self.assertEqual(first["items"][1]["sets"], [{"kg": None, "reps": 12}, {"kg": None, "reps": 10}])
        self.assertEqual(second["items"][0]["sets"], [{"seconds": 90, "kg": 5.0}])
        self.assertEqual(second["items"][1]["sets"][0], {"part": "work", "kmh": 12.0, "min": 2.0})

    def test_body_weight_and_timed_sets_keep_their_extra_kg(self):
        with_extra = registro.SheetSet(1, "Rutina A", "2025-12-30", "Dominadas", 1, 10.0, 6.0)
        without = registro.SheetSet(1, "Rutina A", "2025-12-30", "Dominadas", 2, 0.0, 6.0)
        self.assertEqual(records.set_value("bw", with_extra), {"kg": 10.0, "reps": 6})
        self.assertEqual(records.set_value("bw", without), {"kg": None, "reps": 6})
        self.assertEqual(records.set_load("bw", records.set_value("bw", with_extra)), 60.0)
        self.assertEqual(records.set_value("time", without), {"seconds": 360, "kg": None})

    def test_a_sheet_name_out_of_the_plan_becomes_an_exercise(self):
        _, out = built()
        made = {ex["id"]: ex for ex in out["exercises"]}
        self.assertEqual(made["fondos"]["kind"], "bw")
        self.assertEqual(made["plancha-x"]["kind"], "time")
        self.assertEqual(made["intervalos"]["step"], 0.5)
        self.assertNotIn("remo", made)   # a row with nothing logged
        self.assertTrue(all(r["updatedAt"] == UPDATED_AT and r["deleted"] is False for t in out.values() for r in t))

    def test_one_sheet_name_in_two_exercises_stops_the_import(self):
        twice = {**PLAN, "exercises": PLAN["exercises"] + [{**PLAN["exercises"][0], "id": "otro"}]}
        with self.assertRaises(ValueError):
            records.build(registro.parse_sets(grid()), twice, UPDATED_AT)


class LoadAndCheck(unittest.TestCase):
    def test_the_database_holds_what_was_built_and_matches_the_sheet(self):
        sets, out = built()
        stored = checks.stored_records(sql.to_sql(out, USER), USER)
        for table in sql.TABLES:
            self.assertCountEqual(stored[table], out[table])
        self.assertEqual(checks.problems(2, sets, stored), [])

    def test_a_lost_set_or_session_is_reported(self):
        sets, out = built()
        out["sessions"][0]["items"][0]["sets"].pop()
        found = checks.problems(3, sets, checks.stored_records(sql.to_sql(out, USER), USER))
        self.assertEqual(len(found), 3)   # the session count, the 2025 sets and the 2025 weight x reps

    def test_a_second_run_changes_nothing_and_keeps_newer_edits(self):
        _, out = built()
        db = sqlite3.connect(":memory:")
        for migration in sorted(checks.MIGRATIONS.glob("*.sql")):
            db.executescript(migration.read_text(encoding="utf-8"))
        db.executescript(sql.to_sql(out, USER))
        db.execute("UPDATE sessions SET updated_at = '2027-01-01T00:00:00.000Z', data = '{}' WHERE id = 'h-1'")
        before = db.execute("SELECT id, rev, data FROM sessions ORDER BY id").fetchall()
        db.executescript(sql.to_sql(out, USER))
        self.assertEqual(db.execute("SELECT id, rev, data FROM sessions ORDER BY id").fetchall(), before)
        self.assertEqual(db.execute("SELECT rev FROM user_revs").fetchone(), (2,))

    def test_refuses_a_user_id_that_could_break_the_sql(self):
        with self.assertRaises(ValueError):
            sql.to_sql({t: [] for t in sql.TABLES}, "x'); DROP TABLE sessions; --")


if __name__ == "__main__":
    unittest.main()
