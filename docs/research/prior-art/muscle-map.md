# Prior art: muscle map (body diagram)

Need: front and back body, tap a muscle (not hover), color each muscle by a value (sets this week, or "worked by this day"), light on a low-end phone, no framework.

## Option 0: the user's own page ★★★ (already ours)
The owner's muscle map page (a private copy is in `private/`, not in git): 4 SVGs, 64 paths, and muscle data already mapped to the owner's exercises. Problems: hover-only events, Tailwind CDN runtime, Google Fonts. Reuse the SVG paths and the mapping; replace the events with tap/click + keyboard; compile CSS. No license question (it is the user's file).

## Libraries found (all checked 2026-12-11)
| Repo | Stars | License | Framework | Notes |
|---|---|---|---|---|
| vulovix/body-muscles ★★★ | 42 | Apache-2.0 | none (TS, UMD/ESM) | 70+ muscles, front/back, intensity 0-10 color scale, zero deps, ~29 KB minified (README). Created 2026-04. |
| lilbuda/muscle-graph ★★★ | 2 | MIT | none (ESM/UMD) | 32 muscle ids, mouse + **touch + keyboard**, male/female front/back; art adapted from react-muscle-highlighter. Created 2026-09. |
| PerspicaciousGuy/Open-Muscle-Map ★★ | 3 | MIT | plain SVG + JSON, controllers | 112 panels per map, 32 muscles, left/right, heatmap `setColors({lateral_deltoid: 0.8})`, keyboard (Enter/Space). |
| HichamELBSI/react-native-body-highlighter ★★ | 311 | MIT | React Native | The most used one (since 2019). Paths data reusable; the component itself needs React Native. |
| giavinh79/react-body-highlighter ★ | 57 | MIT | React | Web version of the above idea. |
| soroojshehryar/react-muscle-highlighter ★ | 50 | MIT | React | Source of muscle-graph's art. |
| melihcolpan/MuscleMap ★ | 314 | MIT | SwiftUI | iOS only. |
| openGym `frontend/src/lib/muscles.js` ★★ | (app) | AGPL-3.0 | React | Volume / recovery / untrained modes: good UX model; AGPL code. |
| hamzaamry/hevier ★★ | 8 | AGPL-3.0 | Android | Weekly sets per muscle in zones (below maintenance → growth): good UX model. |

## Verdict
Keep the user's own SVG (extra points asked by the user, and it is already mapped to their muscles). If its art or muscle split is too coarse, `body-muscles` (Apache-2.0, zero deps) or `muscle-graph` (MIT, touch + keyboard) are drop-in vanilla options.
