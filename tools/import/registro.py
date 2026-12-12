"""Read the "Registro" sheet of the owner's workbook (docs/design/import.md).

Layout: A1 "Sesiones totales:" with the count in B1. Row 2 has one block of 9 columns per
session from column C: the session number at +0, the routine at +3, the date at +6. Row 3 has
headers. From row 4, column A names the exercise, and each block holds 4 weight (or km/h)
cells, 4 reps (or minutes) cells and the number of sets.
"""
import datetime
from dataclasses import dataclass

FIRST_BLOCK_COLUMN = 3   # column C, counted from 1
BLOCK_WIDTH = 9
FIRST_EXERCISE_ROW = 4
SETS_PER_BLOCK = 4


@dataclass(frozen=True)
class SheetSet:
    session: int
    routine: str
    date: str          # YYYY-MM-DD
    exercise: str      # the name in column A, as written
    number: int        # 1 to 4
    weight: float      # kg, or km/h for cardio; 0 when the cell is empty
    reps: float        # reps, or minutes for cardio and timed exercises


def read_workbook(path):
    """The cell values of "Registro" as a list of rows (row 1 first). Opens the file read-only."""
    import openpyxl   # only the command needs it; the tests use plain lists
    workbook = openpyxl.load_workbook(path, read_only=True, data_only=True)
    try:
        return [list(row) for row in workbook["Registro"].iter_rows(values_only=True)]
    finally:
        workbook.close()


def total_sessions(grid):
    """The number in the "Sesiones totales" cell."""
    label, value = grid[0][0], grid[0][1]
    if not (isinstance(label, str) and label.strip().startswith("Sesiones totales")):
        raise ValueError(f'A1 must be "Sesiones totales:", found {label!r}')
    return int(value)


def parse_sets(grid):
    """Every logged set, session by session, in sheet order."""
    header = grid[1]
    sets = []
    for start in range(FIRST_BLOCK_COLUMN - 1, len(header), BLOCK_WIDTH):
        if header[start] is None:
            continue
        session, routine, date = int(header[start]), str(header[start + 3]).strip(), _day(header[start + 6])
        for row in grid[FIRST_EXERCISE_ROW - 1:]:
            if not row or row[0] is None:
                continue
            sets.extend(_sets_of(row, start, session, routine, date))
    return sets


def _sets_of(row, start, session, routine, date):
    cell = lambda k: row[start + k] if start + k < len(row) else None
    for k in range(SETS_PER_BLOCK):
        weight, reps = cell(k), cell(SETS_PER_BLOCK + k)
        if weight is None and reps is None:
            continue
        yield SheetSet(session, routine, date, str(row[0]), k + 1, float(weight or 0), float(reps or 0))


def _day(value):
    if isinstance(value, datetime.datetime):
        return value.date().isoformat()
    if isinstance(value, datetime.date):
        return value.isoformat()
    return datetime.date.fromisoformat(str(value).strip()[:10]).isoformat()
