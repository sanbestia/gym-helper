# Design direction: gym helper

Owner's brief (2026-12-11): "made for the gym floor". Large numbers and large tap areas, a dark background, and one strong accent color for the current set. The phone is a mid-range Android, so the app must stay light.

Design Read: a personal workout log for one person, used between sets on a mid-range Android phone, in a dark, plain, gym-floor language. Dial: ENERGY 2 / RHYTHM 1 / MOTION 1.

- ENERGY 2: the numbers are big and confident, but nothing competes with the current set.
- RHYTHM 1: every screen uses the same row structure on purpose, so the user always knows where to look.
- MOTION 1: press and focus states only. No animations: they cost battery and add nothing between sets. Three exceptions with a job:
  - While a plate is held, a 4 px bar fills its bottom edge in 0.7 seconds, so the user sees how long to hold. It runs only during a hold, and under reduced motion the bar shows full at once.
  - After the app updates itself, a notice slides in from the left edge above the tab bar, stays about 3 seconds and slides back out (owner's choice, 2026-12-18): it tells the user that the screen reloaded and why. A dark box with a `--line` outline and two lines of text, no accent color. Under reduced motion it appears and goes without the slide.
  - The two moments of completion, asked for by the owner (2026-12-14) as a reward: an exercise with its last set done (a green ring grows out of the block and fades, the check pops; its bar segment flashes white, grows tall for a moment, and 8 small green and white dots fly out of it and fade) and a session with its last set done (the check of the green block pops in and the tick draws itself). Each plays once, under 1 second, on the draw after the mark; under reduced motion none plays.

## Palette (2 core colors + 1 accent)

| Token | Value | Use | Reason |
|---|---|---|---|
| `--bg` | `#121212` | page | Dark, chosen by the owner; less glare in a gym and less battery on OLED screens |
| `--surface` | `#1E1E1E` | rows, cards, inputs | One step above the page, so groups read without borders or shadows |
| `--text` | `#F2F2F2` | numbers and labels | Highest contrast for the main numbers |
| `--muted` | `#A8A8A8` | notes, "última vez", units | Secondary text; contrast is checked, not guessed |
| `--line` | `#7A7A7A` | outlines of inputs and plates | 3.88:1 on `--surface`, above the 3:1 minimum for control edges |
| `--accent` | `#F5C518` | **the current set only**, and the primary button | The yellow of a 15 kg bumper plate: a gym color, readable on dark, and it marks "do this now" |
| `--on-accent` | `#121212` | text on the accent | Dark text on yellow |
| `--ok` | `#7FD18B` with a check mark | a finished set, the outline of an exercise with all its sets done, the fill of the session progress bar, and the done session block | Never color alone: the check mark or the count carries the meaning. Done is green: the owner rejected yellow for "in progress" (2026-12-14) |
| `--track` | `#474747` | the empty part of a progress bar segment | The green fill stands out on it (5.04:1). It is only 1.79:1 on `--surface`, so it carries no meaning alone: the count above the bar and the fill do |
| `--danger` | `#FF8A80` with text | sync errors, delete | Never color alone: an error always has words |

Only one theme: dark, by the owner's choice.

The keyboard focus ring is also the accent yellow (3 px). It is the one exception to "accent = current set": focus must be easy to see, and it only shows with a keyboard on the PC.

Charts and the muscle map use only grays and white, never the accent, so the yellow keeps one meaning.

## Type

System font stack (`Roboto` on Android). Reason: no download, and its tabular numerals keep the weights aligned in columns. All numbers use `font-variant-numeric: tabular-nums`.

- Current weight and reps: 32 px, weight 700.
- Other set numbers: 22 px.
- Labels and notes: 15 px. Nothing under 13 px.

## Identity motif: plates

Each set is shown as a "plate": a rounded rectangle that holds the weight and the reps (`40 × 10`). The row of plates of an exercise reads like loading a bar from left to right. The current plate is the only yellow thing on the screen. A done plate has a check mark. A plate is also the button that marks the set as done.

An exercise done on each side shows it twice: a small tag next to its name, outlined in `--line` with `--muted` text so it stays quieter than the plates, and a 13 px line under the numbers of each plate. The plate is where the eye is during a set, so the line goes there.

## Shapes and space

- Radius: 12 px for plates and buttons, 16 px for exercise blocks. Inputs use 8 px. No pill shapes.
- No shadows and no glow (the glow filters in the old map page are not kept).
- Tap targets are at least 48 px high, with 8 px gaps.
- The bottom tab bar is 64 px high, with the safe-area inset for Android gesture navigation. The page reserves this space, so the last row is never hidden.
