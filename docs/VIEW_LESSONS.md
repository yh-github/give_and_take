# View Lessons: Smooth on a Phone, and Taps That Always Work

What playtests taught us that a test cannot fully hold. Read it before adding a full-map effect, an idle animation, a
new trade or anything that blocks taps. Where a test does guard a rule, it is named.

## 1. Drawing

A map is about 1080 × 1760 CSS pixels in Ship Wreck, and a phone draws each of those as 3 × 3 real ones. Anything that
makes the browser redraw a layer that size lags on a phone long before it lags on a computer.

### Rules

- **No map-sized SVG `<mask>`, blur or CSS `filter` that changes during play.** One moving light redraws all of it. Draw
  it on a small canvas stretched over the map (`cave_shared/CaveDarkness.tsx`, at most 250,000 pixels). The stretching
  also softens it for free. If a canvas does not fit, move a box with a plain `transform` (`HeroHaloLayer` in
  `ninja_garden/LightingLayers.tsx`).
- **Paint what stands still once, and reuse it.** `paintStill` in `CaveDarkness` keeps the hull, the daylight and the
  explored ground on their own canvas. Per frame there is one copy of it plus the moving lights.
- **Draw nothing while nothing moves.** `flickerIntensity: 0` in Ship Wreck is deliberate: any flicker redraws the
  darkness about 15 times a second forever. A lanternfish is not a flame. Caves do flicker, on purpose.
- **Soft things need fewer frames.** The wreck's light follows the hero on every other frame (`HULL_GLIDE_PAUSE_MS`).
  At every frame, its script cost was almost three times that of the old overlay.
- **No canvas `filter`:** it is missing on iOS. `CaveDarkness` lays four shifted copies over each other instead.
- **Idle animations move plain boxes with `transform` or `opacity`,** never children of an SVG, and never under an
  element with a CSS `filter`. Tests: `underwater_perf`, `shipwreck_perf`, `cave_perf` (`.full.test.jsx`).

### The Ship Wreck darkness (December 2026)

- **Seen:** in a playtest on a phone, the hero could hardly be moved and items hardly chosen.
- **Not the cause:** a memory leak, or the levels played before it. Over 12 level changes the page's elements and
  listeners stayed level, and Ship Wreck ran as fast after four other levels as when opened first.
- **Cause:** `CaveVisibility`, a map-sized SVG mask with blur filters and up to 56 explored patches, redrawn whenever a
  light moved. It got slower as more of the ship was explored, so a fresh game looked fine.
- **Fix:** both Ship Wrecks use the caves' `CaveDarkness`, with an optional ship outline (`DarkHull`). `CaveVisibility`
  is deleted. Do not bring it back; older plans still mention it.
- **Result** (phone-sized Chrome with a graphics chip, same saved game and route, busy computer): graphics work while
  moving fell from about 215 to 40–80 ms per second, the worst stutter from 217 to 33–100 ms. Not yet measured on a phone.
- **Tests:** `cave_darkness_ui.full.test.jsx` (hull, stern light, explored ground, rest) and
  `shipwreck_v2_ui.full.test.jsx` (the overlay is a canvas and the SVG mask is gone).

Still there, and the first places to look if it lags again: Ship Wreck's other map-sized layers, and the SVG masks of
Ninja Garden (`LightingLayers.tsx`).

### How to measure

- Use a production build, a phone-sized window at 3× pixels and a slowed-down processor (4×).
- Use a **mid-game save**: carried lanternfish and many explored patches. A new game hides the problem.
- Give both versions the **same save and the same route**. A new puzzle takes the hero elsewhere, and the numbers mean
  nothing.
- Look at **graphics and drawing time, not only frames per second**. A computer reaches 60 with either version.
- Without a graphics chip (`--disable-gpu`) the browser does canvas work on the processor and makes a canvas look
  worse than it is. Measure with the chip too.
- Alternate old, new, old, new, and check the computer's load first.
- Compare screenshots of both versions: a speed fix must not change the look.

## 2. Taps

"I tap and nothing happens" has two kinds of causes, and the second is easy to miss:

1. **A lock that stays on** (`isAnimatingLoot`, `alertEntityId`, `outOfAirModal`, …). Do every check that can `return`
   **before** turning a lock on, and make sure each path turns it off. `handleBoatTrade` had a `return` in between.
2. **A tap the engine refuses without a sign.** `handleInteract` shows nothing for refusals it holds to be unreachable
   from the UI, such as `not_in_inventory`. If one becomes reachable, the game looks dead although no lock is on.

### The boat and the selected fish (December 2026)

- **Seen:** Under the Sea stopped showing what creatures want until the game was restarted. The dolphin and the speech
  bubbles were suspected and were fine.
- **Cause:** a boat took the fish that was selected in the backpack, but the fish stayed selected. Every later tap
  offered an item nobody had, and it could not be unselected because it was no longer shown.
- **Fix:** the boat trade clears the selection. For every level, `GameInstance` counts an item as selected only while it
  is in the backpack.
- **Rule:** what the View remembers *about* game state (a selected item, an open bubble) must be checked against the
  engine state when it is used. Something else may have changed that state meanwhile.
- **Test:** `boat_trade_selection.full.test.jsx`.

How it was found, after reading the code had not helped: a throwaway test played seeded random games on `GameInstance`
(taps on creatures, boats, items and undo, with random pauses) and checked every few steps that a creature still reacts.
On a freeze it printed the locks and the selection. Worth repeating for the next "it just stopped" report. Such a test
clicks elements directly, so it cannot notice one element covering another; that needs real touches in a browser.

## 3. Reloads

- `overscroll-behavior: none` in `index.css` stops a downward swipe from refreshing the installed app.
- A new version is installed when the level is left (`holdAppUpdateReload`), never in the middle of one. The caches wait
  too, since the running level still loads pictures from them.
- **Any new code that reloads the page goes through `triggerAppUpdateReload()`,** not `location.reload()`.
- Test: `app_reload.test.js`.

## 4. A test that sometimes times out

"clears autosave and starts new game when user declines resume prompt" (`save_and_autosave.full.test.jsx`) starts a
randomly generated game. On a busy computer it took 4 to 14 seconds against a limit of 10, before and after the changes
above. If only this test fails, run it alone before looking for a bug. The cure is a frozen or seeded puzzle.
