# Sources: UI patterns for the routine editor, progress charts, cardio and muscle volume

Saved as found (2026-12-11). Verdict ★ to ★★★.

## Update the routine after a workout
- https://strongsplit.userjot.com/updates/p/211 (and /203, /215): Strongsplit release notes. ★★ After a workout the app offers to update the routine: only the sets, sets and exercises, or a custom choice of changes. A user asked for a toast when changes are detected. A bug note: set changes to existing exercises were not carried. Confirms the pattern and its traps.
- https://feedback.bevel.health/feature-requests/p/update-strength-template-based-on-previous-weights-reps : Bevel feature request "Update template with today's best sets?". ★ Shows that users ask for it; not shipped there.

## Routine editor
- https://help.hevyapp.com/hc/en-us/articles/38387296276375-Update-Routine-vs-Keep-Original-Routine : Hevy help. ★★★ If during a workout started from a routine you reorder exercises, or add or remove exercises or sets, at the end you choose "Update Routine" or "Keep Original Routine". Weights are not part of that choice. A user complaint (Strongsplit board) says there is no sign afterwards that a routine was updated.
- https://help.hevyapp.com/hc/en-us/sections/33074440208151-Routines-Workouts-Exercises : Hevy help. ★★ Reorder: exercise menu > drag and drop, also during a live workout. Add: "+ Add Exercise" at the bottom > search bar and filters, custom exercises in the same list. Custom exercise: create from the exercise library.
- https://www.jefit.com/blog/how-to-reorder-exercises-android-and-ios : Jefit. ★ Reorder by drag in edit mode.

## Reorder lists (accessibility)
- https://primer.style/accessibility/patterns/drag-and-drop : GitHub Primer. ★★★ Keyboard: grab, Arrow Up/Down moves one step, Enter/Space places, Escape cancels. Always offer a non-drag way.
- https://github.blog/2023-06-28-exploring-the-challenges-in-creating-an-accessible-sortable-list-drag-and-drop/ : GitHub blog. ★★★ Why drag alone fails; announce each move.
- https://www.smashingmagazine.com/2018/01/dragon-drop-accessible-list-reordering/ : ★★ Live region announces each move.
- https://dev.to/therizwansaleem/building-an-accessible-reorderable-list-in-frontend-apps-3co1 : ★ Move up / Move down buttons as the baseline, disabled at the list ends; drag as an extra.
- https://developer.chrome.com/docs/modern-web-guidance/guides/ui-behaviors/drag-and-drop : Chrome guidance. ★★ Grab-move-drop mode; arrows do nothing until grabbed.

## Progress charts
- https://help.hevyapp.com/hc/en-us/articles/35382889578135 : Hevy exercise library. ★★★ One chart per exercise with a metric switch: Heaviest Weight, One Rep Max, Best Set Volume, Session Volume, Total Reps. Records listed below the chart. Cardio and duration exercises get their own metrics.
- https://fitbod.me/blog/estimated-strength : Fitbod. ★★ "Estimated strength" (e1RM) as the one number that compares sets with different reps.
- https://flowingdata.com/2024/03/06/line-chart-baselines : FlowingData. ★★★ Line charts encode by position and slope, so a non-zero baseline is fine; bars need zero.
- https://service-manual.ons.gov.uk/data-visualisation/guidance/axes-and-gridlines : ONS service manual. ★★★ If the axis does not start at zero, leave a gap below the first point and do not emphasize the baseline gridline. Indexed charts: emphasize the 100 line.
- https://data.europa.eu/apps/data-visualisation-guide/scales-in-line-charts : EU data viz guide. ★★ Zero by default; leave it when zero hides the change.
- https://www.tableau.com/blog/truncating-y-axis-threat-or-menace : Tableau research. ★★ A higher axis start makes changes look bigger: label the axis so the size is readable.

## Cardio intervals
- https://www8.garmin.com/manuals/webhelp/edge830/EN-US/GUID-026D9232-D9D6-4AF7-93B8-4E54572332C5.html : Garmin "Creating an Interval Workout". ★★★ Structure: optional Warm Up, Interval (duration/type), Rest (duration/type), Repeat count, optional Cool Down. The same shape the owner asked for.
- https://www8.garmin.com/manuals-apac/webhelp/fenix8series/EN-SG/GUID-F9FAB659-F4F4-47AF-AFB9-0FD8EC2B057B-9736.html : Garmin fenix 8. ★★ Warm-up and recovery steps count less in the execution score; cool-down does not count. Supports a quieter look for warm-up.

## Weekly sets per muscle
- https://pubmed.ncbi.nlm.nih.gov/27433992/ (Schoenfeld, Ogborn, Krieger 2017, J Sports Sci; PDF on ResearchGate). ★★★ 15 studies: graded dose-response; categories <5, 5-9, 10+ weekly sets per muscle; 10+ gave the most growth (trend).
- https://pubmed.ncbi.nlm.nih.gov/28755103/ (Ralston et al. 2017, Sports Med). ★★ Same graded relation for strength.
- https://pmc.ncbi.nlm.nih.gov/articles/PMC8884877 : 2022 review. ★★ 12-20 weekly sets per muscle as a common recommendation for trained men.
- In prior art: hevier (docs/research/prior-art/muscle-map.md) shows weekly sets per muscle in zones from "below maintenance" to "growth". ★★

## Touch drag
- https://developer.chrome.com/docs/modern-web-guidance/guides/ui-behaviors/drag-and-drop : Chrome. ★★★ Put `touch-action: none` and `user-select: none` only on a small drag handle, so the rest of the list still scrolls. Use Pointer Events with pointer capture. The handle needs an accessible name with the item and the action; screen-reader browse mode can take bare arrow keys, so give explicit move controls too (WCAG 2.5.7 Dragging Movements).
- https://dev.to/randomengy/from-scratch-drag-and-drop-pitfalls-with-scroll-anchoring-and-touch-gestures-3299 : ★★ Set `touch-action: none` on the list only during a drag, so the browser does not cancel the pointer for a scroll gesture.

## Cardio in strength apps
- https://www.hevyapp.com/features/exercise-performance/ : Hevy. ★ Cardio is logged per set as duration and distance; no speed and no intervals. Hevy suggests Strava for real cardio. So the strength apps do not have the structure the owner wants; Garmin's interval builder does.
