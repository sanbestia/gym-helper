# UI patterns: routine editor, progress charts, cardio, muscle volume

Research for mockup round 3 (2026-12-11). Sources with verdicts: `sources.md`.

## Decisions taken from the research

1. **Update the routine after a session (Hevy pattern).** A session starts as a copy of its routine. Changes in Nueva sesión change only the copy. At "Terminar sesión", if the structure changed (sets added or removed, exercise added or removed, cardio structure changed), a dialog lists each change with a checkbox and offers "Actualizar rutina" or "Dejar la rutina como está". Number changes (kg, reps, speed, time) are not in the list: the survey handles progression. After an update, a toast says "Rutina actualizada" (fixes the complaint that users cannot tell).
2. **Routine editor (Hevy pattern).** "Agregar ejercicio" at the bottom opens a search over the catalog; if nothing matches, "Crear ejercicio" with the typed name. Exercises move by a drag handle.
3. **Reorder.** Drag only on a small handle (`touch-action: none` only there, so the page still scrolls), with Pointer Events. Keyboard: the handle is a button; Arrow Up/Down move the item one place, and a live region says the new place (Primer, Chrome, GitHub). This is the non-drag path that WCAG 2.5.7 needs.
4. **Progress chart (Hevy, Fitbod, ONS, FlowingData).** One exercise per chart, with a metric switch: for strength, "Peso máximo" (heaviest set, kg) and "Volumen" (sum of kg × reps); for cardio, "Velocidad máxima" (km/h) and "Minutos"; for body weight, "Repeticiones". The y axis does not start at zero (a line encodes by position), but it has labelled gridlines with units and a gap below the lowest point. A summary line above the chart gives the start, the end and the change in the period, so the size of a change is read as a number, not guessed from the slope.
5. **Comparing exercises.** The list shows, for every exercise, the change in the same selected period ("+7,5 kg"), so exercises are compared by numbers, not by charts with different scales.
6. **Breaks.** Two points more than 21 days apart are joined by a dashed line, labelled under the chart. The log analysis showed that long breaks reset the loads, so the chart must show them.
7. **Cardio as sets (Garmin interval builder).** A cardio exercise has an optional warm-up, one or more work sets (each with its own speed and time), a rest between sets (speed and time, only when there are 2 or more work sets) and an optional cool-down. The warm-up and cool-down look quieter (Garmin also counts them less).
8. **Muscle volume flags (Schoenfeld 2017 categories, hevier zones).** Sets per muscle in one full rotation of all routines: 0 = "Sin trabajo", fewer than 6 = "Poco" (owner's choice; editable in Ajustes). Main muscle = 1 set, secondary = 0.5.
