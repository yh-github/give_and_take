# Under the Sea Overhaul — Giant Octopus, Hull Breach & Granular Air Design

**Branch:** `feat/underwater-kraken-wreck`  
**Status:** Design & Implementation Specification (Phase 1 Prototype)

---

## 1. Goals & Core Identity

**Problem with the previous design:**  
Previously, **Under the Sea** (`src/levels/underwater/`) had two structural weaknesses:
1. On Easy difficulty, a player could dive down, grab the Crown from `sunken_vault`, or get stuck unable to win without having visited the Sea Witch (`sea_witch`).
2. Once transformed into a Merman, air management, heavy-bag weight, and the Dolphin shuttle vanished completely — turning Act 2 into a zero-pressure fetch quest similar to River Crossing, capped off by an awkward "bring a relic back to turn Human again" finale.

**Design Goal:**  
Give **Under the Sea** an unmistakable mechanical and narrative identity across the entire run — **zero hard walls or artificial "Mermen Only!" locks**, where **granular oxygen + item weight** form a natural physical soft-blocker, **surfacing vs. deep-diving** keeps both Human and Merman forms relevant, and clearing the **Giant Octopus (`giant_octopus`)** blocking the **exterior Shipwreck hull breach** transitions seamlessly into **Ship Wreck** (`src/levels/shipwreck/`), where the player already starts as a Merman.

---

## 2. Unified Sea Air & Weight Mechanics (`underwater` & `shipwreck`)

Fundamental sea physics are shared across all `hasAir` levels (`underwater` and `shipwreck`) rather than splitting core rules per level.

### 2.1 Air Tank & Weight Formula
- **`MAX_AIR = 20`** (`src/constants.ts`) for all `hasAir` sea levels.
- **Granular Human Air Cost (`getDivingAirCost` in `src/logic/underwater.ts`):**
  - While **Merman (`isTransformed === true`)**: `airCost = 0` (infinite underwater breathing).
  - While **Human (`isTransformed === false`)**:
    $$\text{airCost} = 1 + \text{inventory.length}$$
    *(Total item count in inventory — including stacked duplicates like `3× 🎵` or `3× 🐟`, not unique slot count.)*
  - Examples:
    - `0` items → `1` air/move (nimble exploration & recon)
    - `3` items → `4` air/move (noticeably heavier)
    - `5` items → `6` air/move (requires Dolphin or careful staging)
    - `8` items → `9` air/move (cannot reach the trench on lung air)
- **Heavy Swim Slowdown (`isHeavyDivingLoad` / `UNDERWATER_HEAVY_ITEM_THRESHOLD = 4`):**
  - When `hasAir && !isTransformed && inventory.length >= 4`, movement duration scales by `UNDERWATER_FULL_BAG_SPEED_MULTIPLIER` (`2.1×`) and the hero displays the heavy backpack indicator (`🎒`).
- **Scaled Air Refill Cadence (`AIR_REFILL_INTERVAL_MS`):**
  - Total drowning recovery duration stays ~`3.0` seconds regardless of `MAX_AIR`: `Math.round(3000 / maxAir)` = `150` ms per tick at `20` air.

### 2.2 Non-Emoji `AirIndicator` Gauge (`src/components/AirIndicator.tsx`)
Replace the emoji bubble grid (`🫧`) with a crisp, readable oxygen gauge:
- Horizontal pill container with an animated cyan/sky oxygen fill bar (`width: ${(air / maxAir) * 100}%`), pulsing amber/rose warning state at low air (`<= 25%` or `< currentAirCost`), numeric `air/maxAir` readout (`20/20`), and a live `🎒 -N` cost pill whenever `airCost > 1`.
- Preserves `data-testid="air-indicator"`, `data-testid="air-count-badge"`, `data-testid="heavy-air-badge"`, and click-to-ascend (`onSwimToSurface`) behavior.

### 2.3 Ship Wreck Balance Verification Under `MAX_AIR = 20`
In **Ship Wreck**, the Hero starts as a Merman (`startsTransformed: true`), trades 2–3 seabed treasures at the Sea Witch to become Human, and swims up through flooded corridors into the dry bow Air Pocket (`y <= 33`) carrying `1` key (Easy/Normal) or `2` keys (Hard/Expert):
- `1` key (`airCost = 2`) across `4–6` flooded moves = `8–12 / 20` air (comfortable).
- `2` keys (`airCost = 3`) across `5–6` flooded moves = `15–18 / 20` air (meaningful pressure without unfairness; carrying extra unspent junk pushes cost to `4–5`/move and threatens drowning inside the hull!).

---

## 3. Transformation & Surfacing Rule (Option B — Soft Blocker)

1. **Initial Unlock:**  
   Deliver `3× 🎵 Mermaid Song` (`mermaid_voice`) to the Sea Witch (`sea_witch`, `y = 63`) to unlock Merman form (`hasUnlockedMerman = true`, `isTransformed = true`).
2. **Merman Benefits:**  
   - `0` air cost per move (infinite oxygen).
   - Zero weight slowdown (`1.0×` swim speed even with `8` items).
   - Master fishing bonuses (`MERMAN_DIRECT_GRAB_MULT = 1.7`, `MERMAN_SPOOK_MULT = 0.55`, `MERMAN_CATCH_RADIUS_MULT = 1.65`, `MERMAN_TIMING_TOLERANCE_MULT = 1.5`).
3. **Surfacing Breaks the Spell (`SURFACING_REVERTS_MERMAN = true`):**  
   - Reaching the sunlit surface air zone (`handleBoatTrade`, `handleCampClick`, `handleSwimToSurface` completion, or `handleCellClick` landing at `isAtAirRefillZone` with `y <= 20`) reverts `Merman → Human` (`isTransformed = false`), refills air to `20/20`, and triggers a subtle transformation sparkle cue.
   - Kept behind a single toggleable constant `SURFACING_REVERTS_MERMAN = true` in `src/constants.ts` for fast A/B playtesting.
4. **Free Re-Transformation at the Sea Witch:**  
   - Once `hasUnlockedMerman` is `true`, clicking the Sea Witch (`y = 63`) while Human re-transforms back into a Merman **for free** (plays cast animation, zero items consumed).
5. **Surface Boats Stay Tradable:**  
   - Boats remain tradable normally (under `SURFACING_REVERTS_MERMAN = true`, swimming up to a boat naturally reverts you to Human on arrival; if `SURFACING_REVERTS_MERMAN` is toggled `false`, Mermen can still trade with boats).
6. **Removed Old Return Trip:**  
   - Remove `returnRequires` and the old "Sunken Crown + return to human + return to boat" flow in `underwater`.

---

## 4. Drowning & Anti-Exploit Item Recovery

- **Under the Sea (`underwater`, open ocean):**  
  - Dropped fish swim away (`discardedFishCount`).
  - Dropped non-fish items float all the way back to the surface Raft (`campPos`, `y = 14`, scattered slightly horizontally around `x = 34..66`, `y = 14..18`) instead of hovering at `y = 22..68`.
  - **Why:** Prevents players from intentionally drowning multiple times to stash an 8-item load at `y = 68` and bypass Merman transformation, while also making recovery cleaner and less tedious than hunting scattered items in mid-water.
- **Ship Wreck (`shipwreck`, enclosed hull):**  
  - Items dropped inside the hull stay trapped floating in the flooded corridor rooms (`yBounds = { min: 36, max: 92 }`), physically blocked by the hull ceiling, while drowning outside the hull triggers the existing Lost-at-Sea restart.

---

## 5. Exact Air-Math Analysis (`screens = 3.5`, `viewportSpanY = 28.57%`)

A vertical viewport span on `underwater` is `100 / 3.5 ≈ 28.57%` (`±14.28%` from centered player position, clamped at map top/bottom).

| Route & Load | Air Cost / Move | Moves Needed | Total Air Spent (out of `20`) | Outcome |
|---|---:|---:|---:|---|
| Surface (`y = 14`) → Seabed (`y = 95`) empty-handed (`0` items) | `1` | `5–6` | `5–6 / 20` | Safe recon & return (`10–12 / 20`) |
| Surface (`y = 14`) → Sea Witch (`y = 63`) with `3× 🎵` (`3` items) | `4` | `4` (swim) / `2` (Dolphin `y=22→58` + `1` swim) | `16 / 20` (swim) / `9 / 20` (Dolphin) | Comfortably reachable |
| Surface (`y = 14`) → Sea Witch (`y = 63`) carrying `5` surface items (`3× Fish + 2× Trinkets`) | `6` | `4` (swim) = `24` / `2` (Dolphin) = `13` | `24 > 20` (drowns on foot) / `13 / 20` (Dolphin) | **Rewards Dolphin shortcut** — OR bring `2` trinkets (`3`/move = `12/20`), transform, then catch fish as Merman! |
| Surface (`y = 14`) → Giant Octopus (`y = 94`) carrying all `8` items | `9` | `6` (swim) / `4` (Dolphin + `3` deep moves) | `54 > 20` (swim) / `37 > 20` (Dolphin) | **Mathematically impossible as Human** — organic soft-blocker, zero artificial locks |

---

## 6. The Giant Octopus & Shipwreck Hull Breach Climax (Phase 1 Prototype)

- **Entity & Placement:**
  - Replace `sunken_vault` with **`giant_octopus`** (`🐙`, `isGoal: true`, `id: 'giant_octopus'`, `name: 'Giant Octopus'`) positioned at the seabed (`x: 50, y: 94, zone: 3`).
  - Remove the smaller regular `octopus` NPC from `src/levels/underwater/data.ts` and `generator.ts` so there is only one Octopus in `Under the Sea`. (Replace the spare Zone 3 creature slot with `clam` / `crab` or `seahorse` if needed; currently `clam` + `crab` cover all non-goal deep slots cleanly.)
- **Exterior Shipwreck Visual (`src/levels/underwater/components.tsx` & `src/levels/sea_shared/components.tsx`):**
  - Extract/share the wrecked galleon exterior timber palette, tilted hull lines, snapped mast/tattered sail accents, and jagged hull breach silhouette from `ShipwreckBackground` (`src/levels/shipwreck/components.tsx`) into a shared exterior hull breach prop rendered at the bottom of `UnderwaterBackground` (or behind `giant_octopus`).
  - Exterior only — **no interior rooms** are visible in `Under the Sea`.
- **Gameplay & Win Flow (Phase 1):**
  - `giant_octopus` always requires **8 total items across 4 unique item slots** (`reqType: 'AND'`), delivered all at once using standard select-items-and-click trading.
  - Delivering all 8 items clears `giant_octopus` (slides aside from the hull breach) and triggers immediate victory — representing swimming into the newly uncovered breach as a Merman and seamlessly setting up **Ship Wreck**.
- **Phase 2 (Deferred Visual Upgrade after Playtest):**  
  - If the 8-item loop plays well, upgrade the giant `🐙` emoji into custom SVG art with 8 animated tentacles emerging from the breach.

---

## 7. Difficulty Scaling & Generator Guarantees

### 7.1 8-Item Kraken Offering Scaling (Always `8` Items Across `4` Slots)

| Difficulty (`targetSteps`, `numDiggers`) | Act 1 Mermaids (`→ 3× 🎵`) | Giant Octopus 8-Item Offering (`4` slots = `8` items) | Deep Chain & Clams |
|---|---|---|---|
| **Easy (`4`, `0` clams)** | `3×` T1/T2 trinkets (1 each) | `3× 🐟 Fish` + `2× T1 Boat Trinket` + `2× Seabed Pickup` + `1× 1-step Relic` | `1` simple seabed trade, `0` memory clams |
| **Normal (`6`, `1` clam)** | T1, T2, T3 trinkets | `3× 🐠 Goldfish` + `2× T2 Boat Trinket` + `2× Seabed Pickup` + `1× 2-step Forged Relic` | `2`-step seabed trade chain (`pickup → mid → relic`), `1` memory clam |
| **Hard (`7`, `2` clams)** | T1, T2, `T3 + T1` trinkets | `3× 🐡 Lanternfish` + `2× T3 Boat Trinket` + `2× 1-step Relic A` + `1× 2-step Forged Relic B` | Murky Lanternfish hunting, T3 boats, `2` memory clams, `2` parallel seabed branches |
| **Expert (`8`, `3` clams)** | T1, T2, `T3 + T1` + no grab reticle | `2× 🐡 Lanternfish` + `2× T3 Boat Trinket` + `2× Forged Relic A` + `2× Forged Relic B` | `3` memory clams, no fish grab-ring hints, `2` full `2`-step seabed chains (`rewardCount: 2`) |

### 7.2 Supply & Anti-Softlock Guarantees
1. **No catalyst collision:**  
   - Whenever the Kraken asks for `2×` of a seabed pickup (`sea_kelp`, `starfish`, or `doubloon`), the generator either spawns **3+ pickups** of that type or assigns a *different* pickup type to the seabed trader chain so spending `1` on a Clam/Crab can never leave the player short for the Kraken.
   - Multi-unit forged relics (`2× Relic A` / `2× Relic B`) are granted atomically via `rewardCount: 2` on the final trader in that chain (using existing `rewardCount` support in `rules.ts` and `GameInstance.tsx`).
2. **Continuous boat supply for `2×` trinkets:**  
   - In `GameInstance.tsx` boat spawning (`useEffect` at ~line 915), keep spawning boats offering any item in `puzzle.boatOfferedItems` as long as `inventoryCount(item) < requiredCount(item)` (comparing against total required counts across all undefeated entities, not just `!inventory.includes(item)`).

---

## 8. Solver & Air-Verification Architecture

### 8.1 `solvePuzzle` Updates (`src/logic/solver.ts`)
- **Multi-count Fish & Boat Trades:**  
  - Precompute `requiredCounts: Record<string, number>` across all `requires` of all entities.
  - Allow repeatable fish catches (`fish`, `gold_fish`, `blowfish`) up to `requiredCounts[fishId]` (if `allRequiredItems.has(fishId)` and `countInInv < requiredCounts[fishId]`, respecting `MAX_UNIQUE_ITEMS`).
  - Allow repeatable boat trades up to `requiredCounts[bItem]` (replacing single-use `roaming_boat_${bItem}` gate with count-aware demand).
- **Transformation & Surfacing Model:**  
  - Track `unlockedMerman: boolean` alongside `transformed: boolean` in solver state.
  - When `SURFACING_REVERTS_MERMAN` is active: boat trades & fish catches that require surfacing? *(Note: fish are caught underwater, boats are at the surface — so a boat trade sets `transformed = false` in solver simulation; revisiting `sea_witch` when `unlockedMerman === true` sets `transformed = true` at 0 item cost.)*
- **Victory Condition (`underwater`):**  
  - Win when `curr.def.includes('giant_octopus')` AND `curr.transformed === true` (if transformed is active on delivery, which air math enforces).

### 8.2 `verifyUnderwaterAirSolvability` Updates (`src/logic/underwater.ts`)
- Update to model `1 + itemCount` air cost across `MAX_AIR = 20`:
  1. **All Zone 1 & Zone 2 entities** remain reachable & round-trip safe at `0–3` items (`<= 4` air/move).
  2. **Act 1 transformation (`3× 🎵`)** is reachable at `4` air/move within `20` air.
  3. **Human 8-item bypass check:** verify that reaching `giant_octopus` (`y = 94`) from surface (`y = 14`) carrying `8` items (`9` air/move) exceeds `MAX_AIR` even with the Dolphin elevator (`> 20`), proving the soft-blocker holds mathematically.

---

## 9. Implementation Roadmap, File Map & Save Migration

### 9.1 File Map
- `src/constants.ts`: `MAX_AIR = 20`, `UNDERWATER_HEAVY_ITEM_THRESHOLD = 4`, `SURFACING_REVERTS_MERMAN = true`, scaled `AIR_REFILL_INTERVAL_MS` / helper.
- `src/types/save.ts` & `src/types/game.ts`: add optional `hasUnlockedMerman?: boolean` to save/history/solver state; keep `SavePayload` compatibility.
- `src/logic/saveState.ts`: bump `SAVE_STATE_VERSION` from `1` to `2` so legacy `underwater` saves (`sunken_vault` / `crown` / `10` air) cleanly reset with a version notice.
- `src/logic/underwater.ts`: item-count `getDivingAirCost`, `isHeavyDivingLoad` (`>= 4` items), `getOutOfAirDropBounds` / surface-float drop positioning for `underwater`, `verifyUnderwaterAirSolvability` update.
- `src/logic/rules.ts`: support free Merman toggle on `sea_witch` when `hasUnlockedMerman` is true; remove old `returnRequires` / `hasDeepTreasure` transform-back lock for `underwater`.
- `src/logic/solver.ts`: multi-count fish + boat trades, `hasUnlockedMerman` + surfacing revert, `giant_octopus` victory check.
- `src/components/AirIndicator.tsx`: non-emoji animated oxygen bar + `air/maxAir` + `🎒 -N` cost badge.
- `src/levels/sea_shared/components.tsx`: shared exterior shipwreck hull-breach SVG helper.
- `src/levels/underwater/data.ts`, `components.tsx`, `generator.ts`: `giant_octopus` entity & exterior hull breach background, remove small `octopus` & `sunken_vault` & `crown` references, implement difficulty-scaled 8-item generator.
- `src/components/GameEntity.tsx`: render `giant_octopus` over the hull breach cleanly (with clear 4-slot requirement tooltip).
- `src/components/GameInstance.tsx`: `hasUnlockedMerman` state + undo/save wiring, surfacing-reverts-Merman hook, boat spawn count-awareness, `giant_octopus` victory trigger, demo playback support.
- `src/strings.ts`: update entity/item strings (`giant_octopus`: `'Giant Octopus'` / `'תמנון ענק'`) and remove stale crown/vault hints if unused.
- `tests/`: rewrite `underwater_mechanics.test.jsx`, `underwater_ui.test.jsx`, `shipwreck.test.jsx`, `rules_and_rng.test.js`, `solver_regression.test.js`, `save_and_autosave.test.jsx`, and `tests.test.js` assertions affected by `MAX_AIR = 20`, item-count air cost, `AirIndicator` non-emoji UI, and `giant_octopus`.

### 9.2 Verification Plan
1. `npm run typecheck` — zero TypeScript errors.
2. `npm test` — fast unit suite passes in `< 9s`.
3. `npx vitest run tests/underwater_ui.test.jsx tests/shipwreck.test.jsx tests/save_and_autosave.test.jsx` — all aquatic UI & save tests pass.
4. `npm run build` — production Vite + PWA bundle succeeds.
