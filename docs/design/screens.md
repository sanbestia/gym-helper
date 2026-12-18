# Screens

Visual rules: `/DESIGN.md`. Mockup: `docs/design/mockup/index.html`.

## Frame
- **Top bar** (56 px): the screen title on the left. On the right: the sync status in a few words ("Sincronizado 19:42", "3 cambios sin subir", "Sin conexión") and the gear button for **Ajustes**.
- **Bottom tab bar** (64 px + safe area): **Nueva sesión · Registro · Evolución · Rutinas · Volumen**. Each tab has an icon and a label. The current tab has a bar above its icon and bold text, so it is not shown by color alone.

## Nueva sesión
Job: do today's workout and log each set with as few taps as possible.
- **Header block:** the routine name in large type ("Rutina A"), "Siguiente en la rotación · 1 de 5", and when this routine was done last. **Cambiar rutina** opens the list of routines (a confirmation first if sets are already marked).
- **Progress bar:** a block at the bottom, after the list and before **Terminar sesión**: "9 de 24 series" in large type, "2 de 5 ejercicios", and a 14 px bar with one segment for each exercise. All segments have the same width, whatever the number of sets; each fills green as its sets are marked (cardio parts count as sets). By default it sticks above the tab bar, so it stays in view while the page scrolls; on a short screen (450 px or less, a phone held sideways) it stays at the end of the list. Green, not yellow: the accent marks only the current set. When every set is done, the block turns green, with a check and "Sesión completa · 24 series · 5 ejercicios". Ajustes can put it under the header, where it scrolls away with the page, or hide it.
- **Done outlines:** an exercise block with all its sets done gets a green outline. A block that is not done has no outline.
- **Two short animations** (the only ones besides the plate hold, see `DESIGN.md`): when an exercise gets its last set, a green ring grows out of its block and fades, its check pops, and its bar segment flashes white, grows tall for a moment and sends 8 small dots flying out. When the session gets its last set, the check of the green block pops in and its tick draws itself. Each plays once, and not at all under reduced motion.
- **One exercise open at a time.** Closed exercises show one line: name, target ("3 series · 40 kg × 10") and progress ("2/3 hechas"). Tap a closed exercise to open it.
- **Open exercise:**
  - what the weight means, and the reason for the target ("Sube la serie 1 (+2,5 kg): la última vez fue fácil");
  - one **plate** per set with the target; below, last time's numbers;
  - an exercise done **on each side** has a small outlined tag next to its name and a line under the numbers of each plate. One tap marks the set after both sides;
  - **tap a plate** = done, tap again = not done (any set, any order). The first set that is not done is yellow;
  - **hold a plate 0.7 seconds** = the edit dialog (kg and reps, or km/h and minutes, or a time in a minutes box and a seconds box). Saving changes only the numbers: marking the set done stays its own tap (owner, 2026-12-14). Edited numbers stay when the app closes, when the routine changes in Rutinas or on another device, and on a new day: an edited session with no marked set moves to the new day (owner, 2026-12-14). A bar fills the plate during the hold; moving the finger cancels. On the PC: right click, the context-menu key or Shift+F10;
  - **Series de hoy − N +**: one set more or less, for this session only;
  - **¿Cómo estuvo este ejercicio?** Fácil / Desafiante / Demasiado, then "La próxima vez: …";
  - **Quitar de esta sesión**, with **Deshacer** in the message;
  - when all sets are done and the survey has an answer, the next exercise opens.
- **Cardio** is an exercise like the others. Its plates: warm-up (dashed, gray, label "Calentar"), the work sets, cool-down ("Enfriar"). Under them, one line "Descanso entre series: 1,5 min a 5 km/h" (only with 2 or more work sets; tap to change it), and two checkboxes: Calentamiento, Enfriamiento.
- **Agregar ejercicio a esta sesión**: the exercise search (see Rutinas).
- **Terminar sesión**: saves the session with the day it started, also when it ends after midnight. A dialog always asks first (owner's decision, 2026-12-17). With every set done, it is "¿Terminar la sesión?", with the exercises under Hechos, and **Terminar** goes on. With sets left, it is "¿Terminar la sesión antes?", and lists the exercises in three groups: Hechos (✓ 3/3), En curso (1/3 hechas) and "Sin empezar: no se guardan" (3 series). Done and in progress exercises go to the log with the sets marked. **Terminar igual** goes on. In both, **Seguir entrenando** closes it. If the session is different from its routine, the update dialog opens next (`data.md`, A session is a copy of its routine). Then the message "Sesión guardada" or "Sesión guardada y rutina Rutina A actualizada".
- **A session left open on an earlier day** (with marks): a note at the top, "Tenés una sesión sin terminar del lun 14 dic.", with **Guardarla con esa fecha** (the Terminar sesión flow, with no early finish question: the user already chose to save it) and **Descartarla** (with **Deshacer** in the message). A session with no marks just starts again on the new day.
- States: loading → "Cargando tu rutina…"; a device that never pulled → "Bajando tus datos…", or, when that download fails, the reason and **Probar de nuevo** (**Volver a entrar** when the login expired); no routines after a pull → a message and a link to Rutinas.

## Registro
Job: see and fix past sessions, like the "Registro" sheet.
- Sessions by date, newest first, grouped by month, 40 at a time ("Ver 40 sesiones más"). Each row: the routine name **as it was that day**, "8 ejercicios · 24 series", the cardio names only if cardio was done, and the date.
- Tap a session → only the exercises done, each with its sets and "Cómo estuvo". Tap a set to correct it. **Borrar sesión** asks for confirmation.
- States: empty, loading, and a file that could not be read with **Reintentar**.

## Evolución
Job: see how each exercise changed, and compare exercises.
- **List:** a search field; filter chips **En rutinas / Todos / one chip per routine**; the period **3 meses / 1 año / Todo**. Two groups: **En tus rutinas** and **Fuera de las rutinas** (exercises of the history that no routine has now). Each exercise shows once, with the names of all routines that have it. Each row: last date, the last value with its unit, and the change in the chosen period ("▲ +10 kg en 3 meses"). The same period for all rows, so the rows compare.
- **Detail:** the routines that have it and its name in the sheet; a switch for the measure (Peso máximo / Volumen; for cardio Velocidad máxima / Minutos de trabajo; for body weight Repeticiones en total / Mejor serie); the period; a summary line "Al inicio: 50 kg (17 dic 2025) · Ahora: 42,5 kg (8 dic 2026) · ▼ −7,5 kg (−15 %)".
- **Chart:** title with the measure and unit; y axis with 4 to 6 labelled gridlines with the unit, not from zero, with space under the lowest point; x axis by months (or years for Todo); the time scale is real, so gaps show. A line over more than 3 weeks without the exercise is dashed, with a one-line legend. Tap the chart → the nearest session shows under it. Below: every session of the period with its sets.
- States: no sessions in the period → "Elegí un período más largo"; no history at all → empty message.

## Rutinas
Job: change the plan. This is the editing tab.
- A switch at the top: **Rutinas** (the list below) / **Ejercicios** (every exercise, with the search of the picker and **Crear**; a tap opens the exercise sheet, which here also has **Editar ejercicio**). The search stays while the tab is open.
- **List:** the routines in rotation order, with a drag handle (⋮⋮) at the left of each; the next one is marked "Siguiente". **Nueva rutina** adds one and opens it with the name selected.
- **Editor** (tap a routine): the name field (a rename does not change past sessions); each exercise with a drag handle, **Editar ejercicio**, **Quitar** (with Deshacer), the target plates (tap one to change it), **Series − N +**. Cardio: its plates, the rest line, and the two checkboxes. **Agregar ejercicio**; **Borrar rutina** (with confirmation: "Las sesiones pasadas conservan su nombre y sus series").
- **Drag** (owner's decision, 2026-12-11): only the handle starts a drag, so a finger can still scroll the list.
  - On press, every row collapses to its name in 0.2 s. The page scrolls so the held row stays under the finger.
  - Moves count only after 0.3 s, so nothing moves by mistake while the layout changes. A release before 0.3 s changes nothing.
  - Then the held row (lifted, with a white outline) glides to the finger in 0.1 s (if the finger moved during the 0.3 s) and follows it exactly. The rows it passes slide to open its new place. Near the top or bottom edge, the page scrolls, but only while the list goes on past that edge.
  - On drop, the rows expand again in 0.2 s, and the moved row stays where it was dropped.
  - With the keyboard: focus the handle and press Arrow Up or Down; a screen reader hears "Rutina A: posición 3 de 5".
- **Agregar ejercicio** dialog: a search field over the catalog, in two groups (En tus rutinas / Otros ejercicios), and **Crear «…»**. The create and **Editar ejercicio** form: name; kind (chosen only when the exercise is created, then shown as plain text); how the weight is logged; the step, whose label and unit follow the kind (kg, km/h, reps or seconds); the **each side** checkbox, with one line that says the reps or seconds are for one side (not for cardio); and the main and secondary muscles as checkboxes. For a built-in exercise the form shows its name, kind and muscles as text, under a line that says they are fixed, and has only the weight note, the step and the side checkbox.
- Changes apply from the next session. Past sessions do not change.

## Exercise sheet
One dialog, the same from every screen. A tap on an exercise name opens it: in the routine editor, in a Registro session and in the **Lo trabajan** list of Volumen (a name with a dotted underline). In Nueva sesión a tap on the name opens or closes the exercise, so the open exercise has a **Cómo se hace** button.
- The name, the kind, a small body map (main muscles light, secondary grey, with a legend in words), and the main and secondary muscles as text.
- **Cómo se hace:** numbered steps for a built-in exercise, in the app's language (`public/js/how-to/<lang>.js`, loaded the first time a sheet opens). An exercise that the user made has no steps, and the sheet says so.
- No weights and no targets.

## Volumen (route `#musculos`)
Job: see which muscles the training works, and which ones it misses.
- Three views:
  - **Todas las rutinas** (first): the sets of each muscle in one full rotation (every routine once). A summary box: "1 músculo sin trabajo · 5 músculos con poco (menos de 6 series)", with the names. The list goes from fewest to most sets; each low muscle has a text badge "! Sin trabajo" (0 sets) or "! Poco" (below the limit), not only a color. The limit is in Ajustes (default 6, from Schoenfeld 2017).
  - **Por rutina:** choose a routine; primary muscles in full color, secondary lighter, with a legend in words.
  - **Últimos 7 días:** the real sets of the last 7 days.
- Counting: primary = 1 set, secondary = 0.5. Cardio does not count.
- **Tap a muscle** (on the map or the list) → its name, its sets, and **Lo trabajan** as a list: one line per exercise, "exercise · principal/secundario · routine, N series".

## Ajustes (gear button)
- Sync status: last sync, changes waiting, or the last error in words. **Sincronizar ahora**. When the login expired: "Tu sesión venció" and **Volver a entrar**.
- **Cuenta:** "Entraste como <email>" and **Cerrar sesión**, which deletes the data on this device first (it stays on the server). There is no token and no device setup: Cloudflare Access handles the login (see `sync.md`).
- **Avisos en Volumen:** the "Poco" limit (sets per rotation).
- **Idioma:** English (default) / Español (Argentina). Each name is in its own language. The choice syncs to the other devices.
- **Barra de progreso:** Fija abajo: siempre visible (default) / Solo al principio de la sesión / No mostrar.
- **Exportar JSON** (exercises, routines and sessions, as one file).

## Language

The app comes in two languages, chosen in Ajustes: English (US), the default, and Spanish (Argentina). The screen names in this file are the Spanish ones. The texts of both are in `public/js/lang/`; the user's own names (routines, exercises) are not translated.

- **Spanish:** Rioplatense with vos (Tocá, Elegí, Pegá), as in the owner's own map page. Use "celular" and "computadora". "PC" means peso corporal, as in the sheet. Decimal comma.
- **English:** US spelling, plain words ("Log", "Progress"). "BW" means body weight. Decimal point.
- Both: muscle and exercise names use sentence case. Series are named by number ("serie 1", "set 1"), never with ordinal marks ("1.ª").
