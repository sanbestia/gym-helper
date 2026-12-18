# Data

All data lives in **Cloudflare D1**, behind one Cloudflare Worker (see `sync.md`). Each device keeps a full copy in IndexedDB. The code repo holds no personal data: the plan, the weights and the history are only in D1 and on the devices.

## Tables in D1

```
exercises (user_id, id, updated_at, deleted, rev, data)   the catalog
routines  (user_id, id, updated_at, deleted, rev, data)   the routines and their order
sessions  (user_id, id, updated_at, deleted, rev, data)   the logged sessions
settings  (user_id, id, updated_at, deleted, rev, data)   Ajustes values, for example the "Poco" limit
drafts    (user_id, id, updated_at, deleted, rev, data)   the session in progress (2026-12-17)
server_meta (key, value)                                  the database's epoch, not user data
```

- The primary key of each table is `(user_id, id)`. Each table has an index on `(user_id, rev)` for the pull.
- `user_id` is the Access user id (`sub`). It is in every table from the first day, so more users need no data change.
- `rev` is a number per user that the server raises on each write. The pull asks for the rows above the device's last `rev`.
- `server_meta` holds one row, `epoch`: a random value made when the table is created, and made again by each restore. A device that sees a new epoch sends all of its records again (`sync.md`, "A restored server").
- `data` is the record below as JSON text. The app reads and writes whole records, so the columns stay few.
- The tables change only through numbered migrations in `migrations/`. Each migration must work with the code that is live before it, because CI applies it before the new code goes live.

## Records

Every record has `id`, `updatedAt` (ISO time) and `deleted` (true or false).

### Session
```json
{"id":"s-8f3k2a","updatedAt":"2026-12-11T19:42:10Z","deleted":false,
 "routineId":"rutina-a","routineName":"Rutina A","date":"2026-12-11",
 "items":[
   {"exercise":"press-banca","name":"Press de banca","feel":"facil",
    "sets":[{"kg":40,"reps":10},{"kg":40,"reps":10},{"kg":40,"reps":10},{"kg":40,"reps":8}]},
   {"exercise":"intervalos","name":"Intervalos","feel":"desafiante",
    "sets":[{"part":"warmup","kmh":8,"min":5},{"part":"work","kmh":12,"min":2},{"part":"work","kmh":12,"min":2}]}
 ]}
```
- `routineName` and each item's `name` are **snapshots**: the names on the day of the session. A later rename or delete of the routine or the exercise does not change them (owner's decision, 2026-12-11). One exception: the screens show a built-in exercise with its catalog name, which follows the language (owner's decision, 2026-12-15). `routineId` can point to a deleted routine, or be `null` for the sessions imported from the sheet.
- `items` holds only the exercises that the user did. An exercise with no set done is not saved. Cardio is an item like the others, so a session without cardio has no cardio.
- A set is in `sets` only if the user marked it done. Its numbers are the target, or the numbers the user entered with a long press. A cardio set has `part`: `warmup`, `work` or `cooldown`. The rest between sets is not logged.
- **Edit** a past session: save the full session again with the same `id` and a newer `updatedAt`.
- **Delete**: save it with `"deleted": true`. The app hides it, and sync tells the other devices.
- `feel`: `facil`, `desafiante`, `demasiado`, or `null` when the user did not answer. It drives the progression.

### Exercises and routines
```json
{"exercises":[
   {"id":"press-banca","name":"Press de banca","kind":"kg","step":2.5,
    "means":"discos","muscles":{"p":["pectorals"],"s":["anterior_delts","triceps"]},
    "sheetNames":["Press banca"],"updatedAt":"...","deleted":false}],
 "routines":[
   {"id":"rutina-a","name":"Rutina A","order":1,
    "items":[
      {"exercise":"press-banca","sets":[{"kg":40,"reps":10},{"kg":40,"reps":10},{"kg":40,"reps":10}]},
      {"exercise":"intervalos","note":"","cardio":{
         "warmup":{"on":true,"kmh":8,"min":5},
         "sets":[{"kmh":12,"min":2},{"kmh":12,"min":2}],
         "rest":{"kmh":5,"min":2},
         "cooldown":{"on":true,"kmh":8,"min":3}}}],
    "updatedAt":"...","deleted":false}]}
```
- **Exercise catalog.** One list of exercises. A routine item points to a catalog id, so one exercise can be in several routines and its history stays in one place. The list has two parts:
  - **Built-in exercises** (`public/js/catalog.js`), the same for every user: id, kind, main and secondary muscles, and a default step and weight note. Their names are in the language tables (`ex.<id>`), so they follow the language. The name, the kind and the muscles are fixed. The user changes only `step`, `means` and `perSide`, which depend on the gym and on how the user does the exercise; that edit saves a record with the built-in's id. A built-in needs no record until then. A stored record of a built-in keeps only `step`, `means`, `perSide`, `sheetNames` and `deleted` in use; its older `name` and `muscles` stay only as a name to search by.
  - **The user's own exercises**, made with **Crear ejercicio** or by the sheet import when no built-in fits. All their fields can change, except the kind. A new one gets an id that starts with `u-`, so it never meets the id of a built-in, also of one that a later version adds.
  - Some built-in ids are older than the catalog: they are the ids of the sheet import, kept so that past sessions and routines still point to them. A new built-in must not take the id of an exercise that a user made.
- `kind`: `kg` (weight × reps), `bw` (body weight × reps), `time` (seconds), `cardio` (km/h and minutes). The kind does not change after the first session, because the logged sets depend on it.
- A `bw` set is `{"kg": null, "reps": 8}` and a `time` set is `{"seconds": 45, "kg": null}`. `kg` is the optional extra weight (a vest, a disc on the back): `null` means none, and the edit dialog saves 0 as `null`. The screens show it as "PC + 5 × 8" and "45 s + 5 kg".
- A `time` set keeps its whole time in seconds. The screens show it as minutes and seconds (`0:45`, `3:00`), and the edit dialog has a box for each, because a phone's number pad has no colon.
- `sheetNames`: the names of this exercise in the sheet, so its old sessions count as its history. The import map for the owner to check is private (`exercise-map.local.md`).
- `means` is shown as a small note next to the weight. The stored values are `total de ambas mancuernas`, `pila / 2 (polea móvil)`, `discos`, `máquina`, `peso corporal`; the screens show each one with its own text in the current language ("las dos mancuernas sumadas", "both dumbbells added").
- `step` is the smallest change for that exercise (kg, or km/h for cardio). The import sets it from the history.
- `perSide`: `true` when each set is done on both sides, one after the other, and its reps or seconds are for one side. A missing value is `false` for the user's own exercises, and the catalog default for a built-in (on for the one-sided ones: one-arm row, one-arm cable triceps extension, one-arm farmer's walk, Bulgarian split squat, lunge, side plank, side plank hip dip, oblique crunch, Pallof press, trunk rotation). A set on each side counts as one set, in Volumen too. Cardio ignores it.
- **Sets.** An item has any number of sets (1 or more), each with its own target. The user changes the number in Rutinas, or for one session in Nueva sesión.
- **Cardio** has optional warm-up and cool-down (each with speed and time), 1 or more work sets (each with speed and time), and a rest between work sets (speed and time) that the app shows only when there are 2 or more work sets. Warm-up and cool-down look quieter than the work sets.

### Settings
One record for each group of Ajustes values, synced like the other records:
```
{"id":"muscles","updatedAt":"…","deleted":false,"lowSets":6}
{"id":"progress-bar","updatedAt":"…","deleted":false,"mode":"fixed"}
{"id":"language","updatedAt":"…","deleted":false,"lang":"es-AR"}
```
`mode` is `fixed` (the bar sticks under the top bar), `top` (it scrolls away with the page) or `off`. `lang` is `en` or `es-AR`. A missing record means the default: 6, `fixed` and `en`.

### Draft
The session in progress, one record with the id `current`, so that every device of the user shows the same one (owner's decision, 2026-12-17). It holds the routine it started from, its day, the open exercise, and each item with its sets, the marks (`done`) and the survey answer (`feel`):
```
{"id":"current","updatedAt":"…","deleted":false,"routineId":"rutina-a","routineUpdatedAt":"…","day":"2026-12-17","open":0,
 "items":[{"exercise":"press-banca","sets":[{"kg":40,"reps":10}],"done":[true],"feel":null}]}
```
- A change that the user makes (a mark, a number, a set more, an answer, the open exercise) syncs like any record.
- A change that the app makes by itself (a new session for a new day, a copy that follows its routine) stays on the device with the time of the stored copy, or 1970-01-01 when there is none. Any synced copy is newer, so it wins. With the time of the change, a device that opens with an old copy would start a new session before its first pull, and that empty session would replace the marks that another device sent.
- Finishing saves the next session in the record, as a change of the user, so the session ends on the other devices too.
- Before 2026-12-17 the draft was in `meta`, on the device only. The store upgrade (version 2) moves it to the table as a local record: it syncs at the next tap.

`exercises.means` stores the Spanish text of the list in `format.js` (`MEANS`), as the sheet import writes it; the screens show it in the current language.

## Rotation ("Nueva sesión")
- The next routine is the routine after the routine of the newest session (by date), in `order`. After the last routine, it starts again. The user changes the order in Rutinas by dragging.
- The user can choose another routine on the Nueva sesión tab (for example after a break).

## A session is a copy of its routine
- Nueva sesión starts from a copy of the routine, and stores the day it started (`day` in the draft, see Draft). The saved session gets that day as its `date`. Until the first set is marked (or a survey answered), the copy follows the routine and the day: when the routine changes (an edit in Rutinas, or new targets from another device) or the day changes, the copy starts again. One exception: once a number was changed with a long press (`edited` in the draft), the copy keeps those numbers: a routine change leaves it as it is, and a new day only moves its `day` to today. Changes in the session (one set more or less, an exercise added or removed, warm-up on or off, a number changed with a long press) change only that session.
- **At the end of the session**, if the session is different from the routine, a dialog lists each difference with a checkbox: an exercise added, an exercise removed, a different number of sets, different reps (owner's decision, 2026-12-17), warm-up or cool-down on or off, a different number of cardio sets. **Actualizar rutina** saves the checked changes in the routine; **Dejar la rutina como está** saves none.
  - The reps change of an exercise compares the sets that the routine and the session both have, for example "Press de banca: reps from 10, 10, 10 to 10, 10, 8". Unchecked, the routine keeps its reps, also for the sets that were done with other reps. A new set takes its reps from the session with the set count change.
  - The other numbers (kg, the seconds of a timed exercise, km/h, minutes) are not in the list: the progression rule handles them, from the logged numbers (pattern from Hevy, see `docs/research/ui-patterns/`). The owner chose this for seconds, km/h and minutes too (2026-12-17).
- Then the progression rule sets the next targets of each exercise that is still in the routine.

## Progression rule (owner's decision, 2026-12-11)
The user answers one short survey below each exercise: **Fácil**, **Desafiante** or **Demasiado**. The answer, not the logged reps, decides the next targets. Take the last logged session of the exercise (from any routine that has it, because one exercise can be in several routines):
- **Fácil** → one set goes up one `stepKg`: the first set that is lighter than the set before it; if all sets have the same weight, set 1.
- **Desafiante** → keep all weights.
- **Demasiado** → one set goes down one `stepKg`, the exact reverse of a step up: the last set that is heavier than the set after it; if all sets have the same weight, the last set.
- **No answer** → keep all weights.
- **Body-weight and timed exercises** → the answer is saved, but the target does not change.

Example, up: 50/50/50 → 52.5/50/50 → 52.5/52.5/50 → 52.5/52.5/52.5. Down from 52.5/52.5/50 → 52.5/50/50.

Cardio uses the same three answers on every work set: Fácil → +0.5 km/h, Desafiante → same speed, Demasiado → −0.5 km/h. Warm-up, cool-down and rest do not change.

The weights come from the sets done in that session, so a weight the user changed with a long press counts. Each set keeps its place: a set not done keeps its own target, and the sets after it do not move up. Next to the target, the app shows the reason in a few words ("Sube la serie 1 (+2,5 kg): la última vez fue fácil"). The routine item keeps it as `reason: {feel, change}`, written when the session ends. A change of the targets by hand in Rutinas removes it, because it no longer explains the targets. After an answer, the open exercise shows the result at once ("La próxima vez: serie 1 a 47,5 kg").
