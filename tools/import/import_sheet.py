"""Write import.local.sql: the owner's sheet and plan, for one user (docs/design/import.md).

Usage: python3 -I import_sheet.py <workbook.xlsx> <plan.local.json> <Access user id> <updatedAt> [output]

`updatedAt` is the time stamp of every record (for example 2026-12-12T00:00:00.000Z). Use the
same value when you run it again: then the second load changes nothing.
The file is written only when every check passes. It holds personal data: git ignores it.
"""
import datetime
import json
import pathlib
import sys

# Run with -I, Python does not look in this folder for modules; the data folder must not count.
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))

import checks  # noqa: E402
import records  # noqa: E402
import registro  # noqa: E402
import sql  # noqa: E402


def main(argv):
    if len(argv) not in (5, 6):
        sys.exit(__doc__)
    workbook, plan_path, user_id, updated_at = argv[1:5]
    output = pathlib.Path(argv[5] if len(argv) == 6 else "import.local.sql")
    if ".local." not in output.name:
        sys.exit("The output name must contain .local. so that git ignores it.")
    datetime.datetime.fromisoformat(updated_at.replace("Z", "+00:00"))   # stops on a bad time stamp

    grid = registro.read_workbook(workbook)
    sets = registro.parse_sets(grid)
    plan = json.loads(pathlib.Path(plan_path).read_text(encoding="utf-8"))
    built = records.build(sets, plan, updated_at)
    text = sql.to_sql(built, user_id)
    stored = checks.stored_records(text, user_id)

    session_count = registro.total_sessions(grid)
    print(checks.report(session_count, sets, stored))
    new = [ex["name"] for ex in built["exercises"] if not ex["muscles"]["p"]]
    if new:
        print(f"Exercises with no main muscle ({len(new)}): " + ", ".join(sorted(new)))
    found = checks.problems(session_count, sets, stored)
    if found:
        sys.exit("Not written. The import does not match the sheet:\n- " + "\n- ".join(found))
    output.write_text(text, encoding="utf-8")
    print(f"Written: {output} ({len(text) // 1024} KB). Load it with: npx wrangler d1 execute gym-helper --remote --file {output}")


if __name__ == "__main__":
    main(sys.argv)
