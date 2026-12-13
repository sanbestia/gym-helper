# Import from the xlsx (one time)

Source: the owner's routine sheet (xlsx), sheet "Registro". The file is treated as untrusted input: it stays in its own folder, and Python runs with `-I`. The xlsx itself is not changed.

## Steps
1. The user logs in to the deployed app once, then opens `/api/me` in the same browser: the answer shows the user id (`userId`).
2. `tools/import/` (Python, on the PC) reads "Registro": one block of 9 columns per session from column C (row 2: session number at +0, routine at +3, date at +6; row 3: headers; from row 4: one exercise per row with 4 weight columns, 4 reps columns and the number of sets).
3. It writes `import.local.sql` for that user id. Git ignores the file, because it holds personal data. The file has:
   - every session, in the format of `data.md`;
   - the owner's routines;
   - one exercise for each exercise in the plan or in the history, with its muscles and its `step` (the smallest weight change in its history; 2.5 kg if none).
4. **Checks before the data is used.** The tool runs the SQL on an empty SQLite database made from `migrations/`, reads the records back, and compares them with the sheet. It writes the file only when all of these match:
   - The number of sessions is the same as the cell "Sesiones totales" of the sheet.
   - The number of sets and the sum of weight × reps per year are the same in the sheet and in the file. A weight that the app's kind cannot hold shows here as a difference. A body-weight or timed set keeps the sheet's weight as its extra kg (`docs/design/data.md`).
5. The user approves, then `wrangler d1 execute --remote --file import.local.sql` loads it into D1. The next sync brings it to each device.

## Run it
```
uv venv .venv && VIRTUAL_ENV=.venv uv pip install -r tools/import/requirements.txt
.venv/bin/python -I tools/import/import_sheet.py <workbook.xlsx> <plan.local.json> <Access user id> 2026-12-12T00:00:00.000Z
```
- The plan file is the owner's catalog and routines in the app's format; its fields are in `tools/import/records.py`. A sheet name that no exercise of the plan lists becomes a new exercise with no muscles; the tool lists them.
- Every record gets the given `updatedAt`, and the SQL upserts like a push (`src/store.js`): the newer `updatedAt` wins. Run it again with the same time stamp and nothing changes; an edit made in the app after the import stays.
- Sessions get the ids `h-<session number>` and `routineId: null`.

A private builder (not in git) already does steps 2 and 3 for the mockup. The import tool reuses its parser; the exercise map stays private.

## Exercise names
The history uses the exercise names of the sheet. Exercises that the plan renamed keep a link from the old name to the new one (`sheetNames`), so Evolución shows one line per exercise across the change. The map for the owner to check is private (`exercise-map.local.md`).
