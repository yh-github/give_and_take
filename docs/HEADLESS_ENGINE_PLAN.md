# Headless Game Engine Plan

> **Purpose**: Move the game's rules out of React into a deterministic, serializable, headless engine
> (Model) that the UI (View) only renders and animates. One rule implementation then serves the game,
> the solver, the generators, the Level Checker and the tests.
>
> **Status**: Phase 0 (safety net), Phase 1 (engine core, generic trades routed through `step`), Phase 2
> (camp chest, undo and save/load on `GameState`), Phase 3 (caves: `cave_shared` module, reachability and
> visibility selectors), Phase 4 (sea levels: `sea_shared` module, air in the engine — Expert surfacing
> decision Option 2 accepted), Phase 5 (Ninja Garden module + time-based `tick`, Sweet Alien Planet mini-game
> engines), Phase 6 (engine-backed solver, `legalActions`, `replaySolution` certification), Phase 7 (Thin View:
> `GameInstance.tsx` 7,236 → **933 lines**, **0** `level.id` branches outside `src/levels/`) and Phase 8 (test
> tiering: `npm test` is Node-only) done. The last rules left in React (fish, the strongroom chest, the solution demo)
> moved on 2026-12-22, except the **Waterfall Rapids mini-game**, which waits for the `waterfall_cove` rewrite. The rules
> that keep it this way are in `AGENTS.md`, "Architecture", with a test for each.
> The Level Checker is live, with its ratchet, difficulty metrics and sea ladder (§5.2, §5.5). The **Work queue** in §7
> is done too. What is left is listed there under "Left over".
> See the **Progress log** at the end for the latest state.

**To start a session:** `Read docs/HEADLESS_ENGINE_PLAN.md and do the next phase.`

---

## 0. How to work on this plan (read first, every session)

### 0.1 Session protocol
1. **Read this whole document**, then the **Progress log** (end of file) to see where the last session stopped.
2. **Pick the work**: the first phase in §3 with unchecked boxes, unless the log says a phase is in progress.
   Phases run in order; never start a phase before the previous one meets its exit criteria.
   All phases in §3 are done: take the next item of the work queue in §7.
3. **Check the setup** against §0.3. If this session's model or effort is below the recommendation for the
   phase, tell the user in one line before starting, and continue only if they confirm.
4. **State a short plan** for this session (which boxes, which files), then do it.
5. **One phase per session.** If a phase is too large, finish a coherent, green slice (for example one action
   type or one level module), and record exactly where you stopped in the Progress log.
6. **Before finishing**: tick the boxes you completed, add a Progress log entry, run the checks in §0.2,
   then commit and push (per `AGENTS.md`).

### 0.2 Working rules
- **Phase 0 comes first and is never skipped.** Its scenario and replay tests are the proof that later phases
  did not change behaviour.
- **Behaviour-preserving refactor.** The game must play exactly as before. No gameplay, balance or difficulty
  changes, and generated puzzles stay byte-identical for the same seed and settings, unless the user asked for
  the change. If you find a bug, record it in the Progress log (or fix it in its own commit with a test, if small
  and clear-cut).
- **Exit criteria are the definition of done**, not "it seems to work". Measure them (for example the
  `level.id ===` count) and write the numbers into the Progress log.
- **Every session ends green**: `npm test` (under 20 s), `npm run test:full`, `npm run typecheck`, and
  `npm run level-check` if generators, the solver or `src/logic/` changed (compare against the previous report:
  regenerations, rejections and violations must not increase).
- **New engine code is pure**: no React, DOM, timers, `Date.now()` or `Math.random()` in `src/engine/`;
  randomness comes from the RNG in `GameState`.
- **Stop and ask the user** when a step needs a product decision (gameplay, difficulty, art, UX) or when the
  plan turns out to be wrong. Propose the change to this document; don't silently deviate from it.
- **Keep this document true.** If the design in §2 changes during implementation, update §2 in the same commit
  and note it in the log.

### 0.3 Recommended model and effort per phase
| Work | Model / effort |
|---|---|
| Phase 0: scenario tests, replay harness | Opus, medium |
| Phases 1–2: engine core, trades, camp chest, undo, save | Opus, **high** |
| Phase 3: caves | Opus, high |
| Phases 4–5: sea levels, Ninja Garden, time-based `tick` | Opus, **high** |
| Phase 6: solver rebuilt on the engine | Opus, **xhigh** (max only if stuck on performance) |
| Phases 7–8: thin View, test tiering | Sonnet, medium |
| Level Checker v1 (§5.5) | Sonnet or Opus, medium |
| Sea difficulty ladder (§6.3), after the user decides | Opus, high |

Haiku is fine only for small mechanical follow-ups (renames, moving tests between tiers).

---

## 1. Where we are (measured 2026-12-21)

### 1.1 Already headless
- **Pure logic modules** in `src/logic/`: `rules.ts` (trade evaluation, inventory capacity, zone unlocks,
  entity sanitizing), `solver.ts`, `generator.ts`, `pathfinding.ts`, `navigation.ts`, `visibility.ts`,
  `geometry.ts`, `campChest.ts`, `underwater.ts`, `saveState.ts`, `rng.ts`, `antiSilliness.ts`.
- **Logic-only level registry**: every level has `definition.ts` (no React) vs `index.ts` (attaches
  components); `src/levels/logicRegistry.ts` exposes the logic side (see `TEST_ARCHITECTURE_PLAN.md`, Phase 2).
- **Deterministic generation**: seeded `createRNG`; generators are pure; frozen puzzle fixtures exist.
- **Serializable save format**: `SavePayload` (`src/types/save.ts`) already captures the game state.

### 1.2 Not headless: the game is played inside `GameInstance.tsx`
| Metric | Value |
|---|---|
| `src/components/GameInstance.tsx` | **7,236 lines** |
| `useState` / `useRef` / `useEffect` | 109 / 52 / 24 |
| `level.id === '…'` branches | **120** (plus 78 `level.mechanics` checks) |
| `handleInteract` (main click handler) | ~980 lines, ~170 state-setter calls, 27 `level.id` branches |
| Action handlers | 41 `handle*` functions (`handleInteract`, `handleBoatTrade`, `handleCatchSchoolFish`, `handleFlushKelp`, `handleLightBrazier`, `handleCatchGardenNinja`, `handleRotatePortalSection`, `goToCamp`, `handleUndo`, …) |

The 109 `useState` values mix three kinds of state:

| Kind | Examples | Target home |
|---|---|---|
| **Game state (Model)** | `puzzle`, `inventory`, `unlockedZones`, `defeated`, `pathHistory`, `historyStack`, `air`, `campItems`, `isTransformed`, `hasUnlockedMerman`, `buriedEntities`, `litBraziers`, `ninjaFoundIds`, `ninjaPortalPlaced`, `ninjaPortalOrientations`, `ninjaAdaptationMoves`, `isVictorious`, `roamingBoats`, `schoolsOfFish`, `dolphinState` | Engine `GameState` |
| **Presentation state (View)** | `flyingItem`, `massFlyingTreasures`, `heroBubbleBursts`, `waterSplashes`, `breakingRockIds`, `crackingRockIds`, `openingCrateIds`, `cinematicZoom`, `transformCinematic`, `zoomState`, `clickIndicator`, `isChestShaking` | React, driven by engine events |
| **UI/session state** | `isMenuOpen`, `menuView`, `selectedItemTypes`, `selectedEntityId`, `debugMode`, `lightingSettings`, `ninjaEyeStyle` | React |

Rules are interleaved with animation: a trade validates, awaits a walk, mutates ten setters, schedules
timeouts, and checks `level.id` throughout. "What happens if I give the crab a pearl?" cannot be asked
without mounting React.

### 1.3 The rules exist twice, and they have drifted
The solver re-implements the rules to search puzzles; the UI implements them again to play them.

| Concept | Mentions in `solver.ts` | Mentions in `GameInstance.tsx` |
|---|---|---|
| Air | **0** | 236 |
| Dolphin shuttle | **0** | 84 |
| Camp chest | **0** | 47 |
| Fish / fishing | 30 | 240 |
| Transformation | 115 | 144 |
| Rock segments | 60 | 152 |

The generator certifies a puzzle with the solver's rules; the player plays the component's rules. On
the sea levels nothing currently proves an air-limited player can win the certified puzzle.

---

## 2. Target architecture

```
┌────────────────────────────────────────────────────────────────────┐
│ Shell (React): menus, settings, campaign map, persistence UI       │
├────────────────────────────────────────────────────────────────────┤
│ View (React): renders GameState, plays EngineEvents as animations, │
│ turns pointer input into Actions. Owns only presentation state.    │
├────────────────────────────────────────────────────────────────────┤
│ Engine (pure TS, no React/DOM/timers)                              │
│   GameState · Action · step() · tick() · legalActions() · events   │
│   Core rules + Level rule modules (plugins)                        │
├────────────────────────────────────────────────────────────────────┤
│ Generation: generators (constructive) · solver (search over step())│
│ Tooling: Level Checker · replay validator · fuzzers                │
├────────────────────────────────────────────────────────────────────┤
│ Content: level definitions, map nodes, items, presets              │
└────────────────────────────────────────────────────────────────────┘
```

### 2.1 Engine API (`src/engine/`)
```ts
interface GameState {            // JSON-serializable, structurally shared, no functions
  levelId: string; seed: string; settings: LevelSettings;
  puzzle: PuzzleData;            // immutable after generation
  hero: { pos: Point2D; zone: number; form: 'human' | 'merman' | ... };
  inventory: string[]; campItems: CampItemState[];
  defeated: string[]; unlockedZones: number[];
  levelState: Record<string, unknown>;   // per-level module state (air, boats, portal, ninjas…)
  rng: RngState;                 // engine-owned randomness is part of state → deterministic replays
  clockMs: number;               // simulated time for time-based mechanics
  status: 'playing' | 'won' | 'lost';
}

type Action =
  | { type: 'interact'; entityId: string; offer?: string[]; segment?: number }
  | { type: 'moveTo'; x: number; y: number }
  | { type: 'goToCamp'; openChest?: boolean }
  | { type: 'chestStore' | 'chestTake'; itemId: string; all?: boolean }
  | { type: 'dropItem'; itemId: string }
  | LevelAction;                 // contributed by level modules (catchFish, boatTrade, lightBrazier, …)

interface StepResult {
  state: GameState;
  events: EngineEvent[];         // what happened, in order, for the View to animate
  rejected?: { reason: RejectReason; entityId?: string };  // e.g. 'inventory_full', 'zone_locked'
}

step(state, action): StepResult;            // pure, deterministic
tick(state, dtMs): StepResult;              // time-based mechanics (air, orbits, boats, ninja glints)
legalActions(state): Action[];              // for solver, fuzzers, hint system, AI demo
```
**As built in Phase 1** (`src/engine/types.ts` is the reference):
- `hero` is `{ x, y, zone, form }`; `GameState` also has `uidCounter` (engine-minted ids) and `outcome`
  (which ending, e.g. Waterfall Rapids `'sea'`/`'cave'`).
- `interact` also takes `inspectInPlace?` (the View's "look without walking" decision: already selected, lit by
  a wild light) and `entityPos?` (where a moving entity is now, e.g. the dolphin). Both become engine
  selectors once movement/time are in the engine (Phase 3–5).
- `StepResult` also has `undoable: boolean`, so the undo stack and the scenarios agree on what an undo step is
  (a refused trade still walks the hero, but is not undoable).
- `step(state, action, level?)` takes the `LevelDefinition` (looked up by `levelId` when omitted).
- `legalActions` is implemented in Phase 6 (`src/engine/legalActions.ts` wrapping `src/engine/kernel.ts`).
- **Undo** = a stack of previous `GameState`s (structural sharing keeps it cheap). Replaces `historyStack`.
- **Save/Load** = serialize `GameState` (+ version/migration). `SavePayload` becomes a thin wrapper.
- **Replays** = `seed + settings + Action[]`, enough to reproduce any bug report exactly.

**As built in Phase 2:**
- Core actions `goToCamp{openChest?, offer?}` (walk back; stash the offered item in the chest, or leave it next to
  the camp, placed by the state's RNG, when the level has no chest), `chestStore` / `chestTake{itemId, all?}`
  (only at camp), `pickUpItem{uid}` (walk to an item lying in the world and take it) and `dropItem{itemId}` (a
  level rule, `LevelRules.dropItemAt`; Under the Sea only). Refusals: `inventory_full`, `not_at_camp`,
  `chest_disabled`, `chest_empty`, `not_in_inventory`. Level actions added: `collectRapidsItems` (Waterfall),
  `outOfAirDrop` / `boatTrade` (sea), `catchNinja` / `placePortalStone` / `removePortalStone` /
  `rotatePortalStone` (Ninja Garden; the Moon Gate sockets live in `levelState.portalPlaced/portalOrientations`).
- `interact` also takes `arrivalPos?`: where the View's walk actually ends. Loot that does not fit is placed
  around it (`src/logic/floorDrops.ts`, cave corridor clamping via `LevelRules.floorDropCorridor`).
- Every item the engine creates gets a uid `engine_N` from `uidCounter` (no `Date.now()`/`Math.random()`;
  `storeItemInCampChest` takes a uid source).
- `src/engine/undo.ts`: `UndoEntry<Extra> { state, extra }` + `pushUndo` / `popUndo`. `extra` is the View's own
  snapshot (path, air, exploration, ninja hiding spots…) until later phases move those into `GameState`.
- `src/engine/save.ts`: `serializeGameState` / `restoreGameState` (no puzzle in the saved part; `uidCounter` is
  bumped past any `engine_N` already in the world). **Save format v3**: `SavePayload.game` (the engine state) and
  `SavePayload.history` (`{ game, view }` per undo step, last 30) replace the flat `inventory`, `campItems`,
  `defeated`, `unlockedZones` and `historyStack`. `migrateSavePayload` (`src/logic/saveState.ts`) turns v1/v2
  files into v3 on load (old uids are kept as they are); Under the Sea still accepts v2+.
- **View bridge** (`useGameEngine`, §2.2): the engine state is the source of truth for the backpack, camp chest
  and world items, defeated set, zones and the undo stack. `GameInstance` has no setters for them.

**As built in Phase 3:**
- `src/engine/selectors.ts`: pure reachability and visibility queries the View asks instead of computing them:
  `selectLightPolygon`, `selectVisibleEntityIds` / `selectVisibleBrazierIds` / `selectVisibleWorldItemIds`,
  `selectCaveLightSources` (camp fire + lit braziers), `selectLitBraziers`, `isPointRevealed` (lit / explored under
  the darkness mode), `findCaveBreach` (peek into / squeeze past a partly broken rock), `selectOccluderType`,
  `navigationWorldHeight`, `settingsTorchRadius`, `caveConfigOf`. They take a `SceneState`
  (`Pick<GameState, 'levelId' | 'puzzle'>`) plus what the View still animates (`from` = the hero's on-screen position
  mid-walk, the frame's obstacle segments, `yScale`). The View still renders light and shadow and keeps its explored
  polygons (fog of war) and the path finder (`navigateTo`) until movement moves in.
- Level action `lightBrazier{brazierId, arrivalPos?}` (caves); `levelState.litBraziers` is synced from the View
  (the same `litBraziers` state also holds the Ninja Garden's braziers until Phase 5).
- `LevelDefinition.generatePuzzleAsync` (attached by `deep_cave/index.ts`: the Web Worker) replaces the View's
  `deep_cave` generation branch; `mechanics.bottomOverscrollPct` (Underground: 18) is View layout data.

**As built in Phase 4:**
- `levelState` on the sea levels holds `air`, `outOfAir` (the pending drowning modal: `{items, dropPos, lostAtSea}`),
  `strongroomClicks`, `dolphin` and `boats` (§2.3). `createGameState(..., { levelState: { air } })` and saves carry air.
- Sea actions: `moveTo{x, y}` (a swim on the map; a merman cannot enter an air pocket), `swimToSurface` (the air
  button: to the camp, or a wreck's air pocket for a human), `catchFish{fishType, x?, y?}`, `boatTrade{boatId?}`
  (with an id it is checked against the boats on the clock), `confirmOutOfAir{keep}` / `outOfAirDrop`,
  `openStrongroom` (Ship Wreck v2's chest: walk to the guardian while it is unsatisfied, else three clicks win).
- Refusals: `out_of_air_pending` (anything but the modal, undo included), `not_enough_air` (a human reaching the Giant
  Octopus on the last breath; the swim is still paid), `no_out_of_air`, `requires_human`.
- Losing everything at sea (drowning outside a wreck's hull) answers `confirmOutOfAir` with `LevelEvent lostAtSea`
  and a fresh game state (not undoable; the View also clears its undo stack).

**As built in Phase 5:**
- Ninja Garden `levelState` holds `hidingSlots`, `litBraziers`, `adaptationMoves`, `hideUntil`, `critters`, `sweep`,
  `gong`, `lightning`, `passiveAdaptNextMs`, `critterNextHopMs`, and `scatterNonce` (plus `ninjaFoundIds`,
  `portalPlaced`, `portalOrientations` from Phase 2).
- Ninja Garden actions: `attemptCatchNinja{entityId}` (full light/sweep/peek/adaptation/proximity check),
  `moveTo{x, y}` (wall/pond rejection + dark-step clamping + critter hop every 3rd walk), `toggleBrazier{brazierId,
  arrivalPos?}` (light-flee flush), `ringGong{arrivalPos?}` (scatter + kawarimi decoy logs), `triggerSweep`,
  `clickCritter{critterId, arrivalPos?}`. Existing `catchNinja` and Moon Gate socket actions remain unchanged.
- Refusals added: `on_cooldown`, `impassable`.
- `LevelRules.garden: NinjaGardenConfig` and `LevelRules.defaultLitBraziers` replace `GameInstance`'s
  `ninja_garden` branches (`resolveSettings`/`normalizeSettings` handle presets too).
- Pure selector `selectNinjaGlints(state)` computes peek phase, specular reflection tint, eye glint strength and
  catchability for every unfound ninja at `state.clockMs`.
- Sweet Alien Planet mini-games have standalone pure, deterministic, serializable engines:
  `src/levels/sweet_alien_planet/bucketShuffleEngine.ts` (`createBucketShuffleState`, `stepBucketShuffle`,
  `tickBucketShuffle`, `nextBucketShuffleDelayMs`) and `src/levels/sweet_alien_planet/iceCreamEngine.ts`
  (`createIceCreamGameState`, `stepIceCreamGame`, `selectSelectedCustomer`, `selectConeEvaluation`,
  `canServeSelectedCustomer`). Both UI components are thin Views over them.

**As built in Phase 6:**
- Cycle-free `src/engine/kernel.ts` (`createGameStateWithLevel`, `stepWithLevel`, `legalActionsWithLevel`) holds the
  core engine logic with no `logicRegistry.ts` import so `src/logic/solver.ts` and `src/engine/replay.ts` avoid
  circular imports. `state.ts`, `step.ts`, and `legalActions.ts` are thin public wrappers that look up
  `getLevelDefinition(state.levelId)` by default.
- Shared `src/engine/replay.ts` (`solutionToActions`, `replaySolution(level, puzzle, { allowSurfacing? })`) powers
  `generateLevelPuzzle`'s `certifyPuzzle` check (`allowSurfacing: true`) as well as
  `tests/scenarios/{solutionReplay,airReplay}.ts`.
- `StepOptions` and `LegalActionsOptions` support geometry-free `abstract: true`, `maxUnique`, pre-indexed
  `entityById`, and cached `rules` so solver search runs strictly through `legalActions` + `step` with zero
  duplicated game rules. `copyState(state, true)` keeps `campItems`/`rng` by reference in abstract mode (still
  cloning `hero` because sea rules update `state.hero.form`).
- `resolveLevelRules(level)` in `src/levels/rulesRegistry.ts` supports both registered levels and mechanics-only
  synthetic test stubs.

### 2.2 Events, not setters
The engine returns facts; the View decides how they look:

`HeroMoved{path, durationHint}` · `ItemsConsumed{entityId, items}` · `ItemsGranted{entityId, item, count}` ·
`EntityDefeated{entityId}` · `ZoneUnlocked{zone}` · `RockSegmentBroken{entityId, index}` ·
`AirChanged{from, to}` · `HeroTransformed{form}` · `TradeRejected{reason}` · `Victory` · `Defeat{reason}` · level-specific events.

As built in Phase 1: `HeroMoved{to, entityId}` (a target, not a path, until movement moves in), `EntityInspected`,
`EntityRevisited`, `ContainerOpened`, `ItemsDropped` (no room → on the floor), `EntityDefeated{token, final}` (one
per phase/segment token), `TreasureHoardCollected`, `Victory{entityId?, outcome?}`, and `LevelEvent{name}` for
module-specific facts (`dolphinRide`, `deepTreasureFound`, `portalInspected`). Refusals are `rejected`, not an event.
`findEngineEvent`/`hasEngineEvent` (`src/engine/events.ts`) are the View's selectors over a step's events.

An `EventPlayer` in the View maps events to existing animations (`flyingItem`, `breakingRockIds`, cinematics…).
Input is locked while events play, which replaces today's guards (`isAnimatingLoot`, `isDemonstrating`,
`isCutsceneActive`… in the first line of `handleInteract`).

As built in Phase 4: `AirChanged{from, to, reason: 'cost' | 'refill'}`, and level events `outOfAir{lostAtSea}`,
`lostAtSea`, `dolphinArrived`, `boatSpawned`.

As built in Phase 5: Ninja Garden level events `ninjaSpooked{spotId, reason}`, `darkStepClamped`,
`brazierToggled{lit}`, `ninjasFledLight{fledIds, vanishGhosts}`, `gongRung{vanishGhosts, decoyLogs}`, `gongReady`,
`sweepStarted`, `sweepEnded`, `sweepReady`, `critterHopped{startled}`, `adaptationChanged{from, to}`,
`lightningStarted{totalDurationMs}`, `lightningEnded`.

As built in Phase 2: new events `ItemsReleased{item, count, items}` (backpack → chest/world), `ItemsCollected{item,
count, uids}` (chest/world → backpack), `DefeatsRevoked{entityId, tokens}` (a Moon Gate stone taken out), and
`ItemsDropped` now carries the created `items`. `applyEngineEvent(state, event)` folds one item/progress event onto
a state; `changesItemsOrProgress(event)` says which events it covers. `useGameEngine` keeps two states:
- the **engine state** (latest committed; rules, saves and undo use it), and
- the **shown state** (what is rendered). `commit(result, action, player, { undo?, view? })` pushes the undo entry
  (when `undoable`, or as told) and sets the engine state; the player calls `present(filter)` at the moment an
  animation shows a fact (the reward lands when the flying item arrives), which folds those events onto the shown
  state. Once every such event is shown, the shown state is the engine state again; without a player (or with
  no such events) it is at once. Unchanged arrays keep their identity, so View memos/effects do not re-run.
- `sync` copies the fields the View still owns (hero position from `pathHistory`, form, sea and Ninja Garden
  flags, Moon Gate sockets) into the engine state before every step; `checkpoint(view)` pushes an undo entry for
  an action the View settles later (it was clicked now, the engine step is dispatched on arrival with
  `{ undo: false }`); `replace(state)` exists only for the scripted solution demo (until Phase 6).

### 2.3 Movement and time
- **Movement** stays geometric but pure: the engine validates reachability with `pathfinding.ts` and
  moves the hero instantly in state; `HeroMoved` carries the path for the View to animate.
  Movement costs (air, weight slowdown) are charged by rules, not by animation timers.
- **Time** (air depletion, circling mermaids, roaming boats, ninja glints, dolphin) moves to `tick()`
  with simulated time. The View calls `tick` from `requestAnimationFrame`; tests and the solver call it
  directly. Rules that depend on "where is the boat now" become deterministic functions of `clockMs`.

**As built in Phase 4:** air is charged per action, not per millisecond (the game never drained air over time):
`sea_shared/air.ts` `chargeAir` (cost `1 + max(0, items - 3)`, free for a merman, refilled at the surface/air pocket
or a vent; the hull's drowning target) is the one rule, used by the engine's `afterAction`. Time lives in
`sea_shared/time.ts`: the dolphin (`levelState.dolphin`, a dive/rise on `clockMs` with
`dolphinEase`/`dolphinDepthAt`; arrival moves the rider, surfacing refills) and the roaming boats
(`levelState.boats`: schedule, offers from `pickBoatOffer` with the state RNG, `boatXAt(boat, ageMs)`), advanced by
`tick`. The View's own dolphin and boat timers were removed in work queue 7 (below).

**As built in Phase 5:** Ninja Garden's simulated clock (`ninja_garden/time.ts` `ninjaTick`) advances sweep
expiry/cooldown, gong ripple/cooldown, passive dark adaptation (6.5 s), autonomous critter hops (7.6 s),
multi-stroke storm lightning (deterministic via `GameState.rng`, with photostress knocking dark adaptation down
by 1), and `hideUntil` pruning. `fleeNinjasFromLight` and `scatterHiddenNinjas` accept an explicit `nowMs`
so the engine never calls `Date.now()`. The View's own garden timers were removed in work queue 7 (below).

**As built in work queue 7 (one clock):**
- `src/components/game/useGameClock.ts` is the only game timer in the View. It passes real time to `useGameEngine().tick`
  every 50 ms (40 ms while the dolphin moves, 16 ms during a lightning flash). It uses an interval, not
  `requestAnimationFrame`. A tick that changes nothing that can be shown does not re-render: rules keep the identity of the
  `levelState` entries they do not change, and the bridge compares by identity. It stops while a sea solution is shown.
- The View reads boats, the dolphin, lanterns, critters, hiding spots, eyes, gong, sweep and lightning from the shown state.
  `syncViewOwnedFields` still copies in the hero's place and form, story flags and Moon Gate sockets. In the garden it also
  sets `heroWalking` (eyes do not adapt during a walk) and holds the critters while a ninja makes an offer.
- Air is the engine's. The View keeps only the *gauge*, which follows (`settleAir`) when the swim ends.
- A step prepared at the click is decided again on arrival if the clock moved meanwhile, from where the hero set out
  (`PrepareOptions.from`). `patchLevelState` sets module state for cutscenes and the solution demo.
- New `LevelRules` hooks: `resumeSaved` (a reopened save gets a new clock, boats, critters and storm; what the player earned
  stays) and `resumeUndone` (an undo takes back the step, not the time).
- New actions: `sendDolphinUp` (sea); `arrive{x, y, zone?, rustle?}` and `settleCatchAttempt{entityId, adaptationMoves,
  hideMs}` (garden: the walk was routed, and the catch decided, at the tap).
- The save format is unchanged. The flat fields (`air`, `litBraziers`, `dolphinState`, …) are still written, and older saves
  are read from them.
- **Still timed by the View:** the drowning float, walks, cutscenes, and the animations of steps already decided.

**As built after the queue (no rules in React):** replaces `syncViewOwnedFields`, `patchLevelState` and `replace` above.
- **Nothing is copied into the engine any more.** Before each step and tick the bridge asks the View what it `observe`s and
  applies the answer as ordinary actions: `heroAt{x, y, zone}` (core: where the walk has got to; free, never refused, not
  undoable) and `heroPace{walking, offerPending}` (garden). Story flags, found ninjas, Moon Gate sockets and the hero's form
  are only read from the state. The sprite's form still follows the engine's during the witch's cutscene.
- **Fish** are `levelState.fish` (`sea_shared/fish.ts`) with a random stream of their own: schools, the trench's lanternfish,
  kelp beds and their cooldown. `chaseFish{fishId, ring?}` at the tap decides whether the fish is within reach or startled;
  `catchFish{fishId, x, y, reeledIn?}` on arrival decides the catch (`got_away`). `moveTo` startles fish at the landing
  spot. `flushKelp{habitatId}`. `catchFish{fishType}` stays as the solver's whole fishing trip. Events: `fishSpooked`,
  `kelpFlushed`.
- **Strongroom:** the chest counts its clicks in `openStrongroom`; `strongroomChestClicked` tells the View to shake it.
- **Show Solution** plays `planWalkthrough(level, puzzle)` (`src/engine/walkthrough.ts`): the certified solution as player
  actions, with surfacing and chest trips, tried out on the live engine. The demo hook only animates it.
- **Recorder:** `components/engineRecorder.ts` logs what the View does to the engine, for the parity test (§4).
- **Left in the View, as input or drawing:** path finding, which garden spots can be clicked, how far a step into the dark
  goes, sand mounds shown as buried, and the Waterfall Rapids (the exception).

### 2.4 Level rule modules (replace `level.id ===` branches)
```ts
interface LevelRules {
  initLevelState(puzzle, settings): LevelState;
  actions?: Record<LevelAction['type'], ActionHandler>;  // catchFish, boatTrade, flushKelp, rotatePortal…
  canInteract?(state, entity): RejectReason | null;      // e.g. requiresHuman, air pocket, ninja hidden
  onInteract?(state, entity, ctx): StepResult | null;    // override/extend core trade
  onMove?(state, from, to): StepResult;                   // air cost, weight, zone entry
  tick?(state, dtMs): StepResult;
  isWon?(state): boolean;
  solverAbstraction?: SolverHints;                        // macro-actions, state canonicalization
}
```
**As built in Phase 1:** modules live in `src/levels/<id>/rules.ts` and are registered in
`src/levels/rulesRegistry.ts` (`getLevelRules(id)`; a level without a module gets the core rules). The hooks are
finer-grained than the sketch above, matching the core trade's stages: `initLevelState`, `actions`,
`ignoresZones`, `canInteract`, `approachPoint`, `allowsFreeInspect`, `tradeState` (inputs to
`evaluateEntityTrade`), `onInteract` (full override), `beforeTrade`, `onTradeAccepted`, `keepsEntityAfterTrade`,
`isVictory(state, entity, defaultWin)`, `victoryOutcome`, `afterTrade`, `tick`. Modules import only
`src/engine/results.ts` (helpers: `copyState`, `rejectWith`, `declareVictory`, …), `types.ts` and `src/logic`,
never `state.ts`/`step.ts`, so there is no import cycle. `onMove` and `solverAbstraction` come with Phases 4–6.

**As built in Phase 3:** `src/levels/cave_shared/rules.ts` `createCaveRules({ id, cave, ...hooks })`, composed by
`underground/rules.ts` and `deep_cave/rules.ts`. New hooks (all cave-only today): `isBreakableRock` (loot that does
not fit drops on the floor), `occluderType`, `collectsTreasureHoard`, `inspectsAcrossBarrier` (peeking: a
`zone_locked` refusal that carries `EntityInspected{walked: false}`), `approachPoint(state, entity, segment)` (the
hero walks to the rock segment being hit), `cave: CaveConfig` (`walls`, `campFireRadius`, `minWorldHeight`,
`torchRadiusFromSettings`), and settings/persistence hooks `resolveSettings`, `normalizeSettings`,
`regeneratesFromSeed` (compact autosaves), `nextLevelStart`. The core no longer checks `mechanics.hasPickaxe` /
`isCaveType` for rocks, hoards or goal wins. Crates (searchable containers) stay core rules, shared with sea mounds.

**As built in Phase 4:** `src/levels/sea_shared/rules.ts` `createSeaRules(id)` serves `underwater`, `shipwreck` and
`shipwreck_v2`. New generic hooks in `step()`: `beforeAction(state, action)` (a refusal before any action: the
drowning modal blocks everything) and `afterAction(before, action, result)` (post-processing any action's result:
air). `LevelRules.sea: SeaConfig` (`sea_shared/config.ts`) names the features the View asks about instead of level
ids: `hasSurface`, `hull` (air pocket test, return/bounce positions, splash range), `hasBoats`, `hasDolphin`,
`canDropItems`, `witchTurnsInto`, `fishSchools: 'reef' | 'trench'`, `goalWitchCameo`, `strongroom{guardianId}`, and
`view: SeaViewConfig` (torch radius, fog of war, fixed and wild lights, step-walk pace, hull click limits, the legs
cutscene stage, crown burst, air-pocket banner text, lanternfish needed).

Shared mechanics are modules too, composed per level (`sea_shared` → air + transformation + boats;
`cave_shared` → rocks, segments, pickaxes, braziers). Each `level.id` branch in `GameInstance` is moved
into the module that owns it; the count of `level.id ===` outside `src/levels/*/rules.ts` is the
migration progress metric.

**As built in work queue 8:** no file outside `src/levels/` compares a level id any more. What used to branch now asks:
- **Settings:** `getLevelSettingsSpec(levelId)` (`src/levels/settingsRegistry.ts`; the shape is in `settingsSpec.ts`, each
  level's values in its `settings.ts`). It holds defaults, presets, clamping, the editor's controls and the menu's
  summary, and serves `levelSettings.ts`, `campaign.ts`, `DifficultyControls.tsx` and `GameMenu.tsx`.
- **Rules:** new `LevelRules` fields `minSaveVersion`, `generatorVersion` (saves) and `expandSolutionStep` (replay);
  `SeaViewConfig.isAlwaysVisible`; `CaveConfig.torchRadiusFixedBySettings`; and `tradeState` returns
  `witchGrantsMerman` instead of a level id.
- **Definition:** `mechanics.campChest` (each level's chest) and `mechanics.isTutorial`.

`tests/level_id_ratchet.test.js` also refuses any file outside `src/levels/` that merely names a level, except the few it
lists with a reason (the id types, the campaign map, the Level Checker's exemptions).

### 2.5 Solver on the engine
- The solver searches `legalActions` + `step` (geometry-free "abstract mode": movement as zone/reachability
  checks, no animation). Existing solver heuristics become **move ordering** and **state canonicalization**,
  not separate rules.
- Every solution the generator ships must **replay** in the full engine to `status: 'won'`, including air,
  so certification and gameplay can no longer drift.
- Performance guardrails: hashed canonical states, per-level macro-actions (e.g. "complete fishing trip"),
  and a budget per call. Underground's solver cost (0.4–1.4 s per 7-step puzzle today) is the benchmark.

**As built in Phase 6:**
- `src/logic/solver.ts` is rebuilt on `kernel.ts` (`legalActionsWithLevel` + `stepWithLevel` in abstract mode):
  search, state canonicalization, move ordering, and difficulty metrics only (zero `level.id` branches, zero
  imports of `evaluateEntityTrade`, `consumeRequiredItems`, `getNextPhaseDefeatToken`, `computeUnlockedZones`,
  `SURFACING_REVERTS_MERMAN`, or `UNDERWATER_FISH_ITEM_IDS`).
- Every non-empty generated solution is certified via `certifyPuzzle(level, puzzle)` → `replaySolution(level, puzzle,
  { allowSurfacing: true })` in `src/logic/generator.ts`.
- `waterfall_cove`'s true step count in `level-check` dropped from **3 → 2** across all presets because the engine's
  `cave_dwarf` `afterTrade` auto-defeats `hidden_cavern` (which the old duplicated solver missed).
- Performance: engine-backed solver runs ~1.7–2.1× baseline in `level-check` (55.2 s total), with zero regressions in
  regenerations, rejections, or invalid trades (`underground / expert` rejected improved 1 → 0). `generator_fuzz.full.test.js`
  passes comfortably solo (7.99 s for the 15-seed invariant check vs 15 s limit).

---

## 3. Migration plan

Each phase ships independently, keeps the game playable, and ends with green `npm test` and `npm run test:full`.

### Phase 0: Safety net
- [x] **Characterization scenarios**: a data format `{ fixture, settings, actions[], expect }` and a runner.
      Port the rule assertions of the current UI tests (camp chest, trades, zones, air, undo) into scenarios
      written against today's pure helpers, so they can later run against the engine unchanged.
      → `tests/scenarios/` (`types.ts` format + `ScenarioDriver` interface, `runner.ts`, `legacyDriver.ts`,
      `catalog/*.ts`), run by `tests/scenarios.test.js`. Actions use the §2.1 names (`interact`, `goToCamp`,
      `chestStore`, `chestTake`, `dropItem`, `undo`, plus level actions). **Phase 1:** add an engine driver
      (`init` → `GameState`, `step` → `step()`, `observe` → selectors) to `DRIVERS` in `tests/scenarios.test.js`.
- [x] **Solution replay harness**: replay each frozen fixture's `solution` through the scenario runner.
      → `tests/scenarios/solutionReplay.ts` + `tests/solution_replay.test.js` (win + full undo round-trip).
- [x] Freeze the current `level.id` branch count as a ratchet in a test (it can only go down).
      → `tests/level_id_ratchet.test.js` (per-file counts outside `src/levels/`; lower them as branches move).

### Phase 1: Engine core and generic trades
- [x] `src/engine/` with `GameState`, `Action`, `step`, `EngineEvent`, core rules built on `rules.ts`
      (`evaluateEntityTrade`, `canFitInInventory`, `computeUnlockedZones`).
      → `types.ts`, `state.ts` (`createGameState`), `step.ts` (`step`, `tick`), `interact.ts` (core trade),
      `results.ts`, `rng.ts`, `events.ts`; modules `home_village`, `waterfall_cove`, `sea_shared` (underwater,
      shipwreck, shipwreck_v2), `ninja_garden`. Engine scenario driver: `tests/scenarios/engineDriver.ts`.
- [x] `useGameEngine()` hook: holds `GameState`, dispatches actions, feeds events to an `EventPlayer`.
      → `src/components/useGameEngine.ts` (`prepare` / `commit(result, action, player)` / `dispatch`).
- [x] Route plain trades and gatekeepers in `handleInteract` through `step` (home_village, waterfall_cove first).
      → every level's entity click (and the river-fish catch) goes through the engine; see the Progress log.
- Exit: generic trade/gatekeeper logic no longer in `GameInstance`; scenarios pass on the engine.
  **Met** (what stays in the View until later phases is listed in the Progress log).

### Phase 2: Inventory, camp chest, undo, save
- [x] Camp chest store/take/drop, inventory-full rejection, `goToCamp` as engine actions.
      → `src/engine/camp.ts` (`goToCamp`, `chestStore`, `chestTake`, `pickUpItem`, `dropItem`) + level actions
      (rapids overflow, out-of-air drop, boat trade, ninja catch, Moon Gate sockets); see §2.1.
- [x] Undo as a `GameState` stack; save/load via `GameState` (with a migration from today's `SavePayload`).
      → `src/engine/undo.ts`, `src/engine/save.ts`, save format v3 + `migrateSavePayload`; `useGameEngine`
      owns the stack and the shown/engine states (§2.2).
- Exit: `historyStack`, `campItems`, `inventory`, `defeated`, `unlockedZones` setters gone from `GameInstance`.
  **Met** (0 occurrences of the five setters in `src/`).

### Phase 3: Caves (underground, deep_cave)
- [x] `cave_shared` rules module: rocks, rock segments, pickaxes, crates, braziers, chasms, peeking.
      → `src/levels/cave_shared/rules.ts` + `underground/rules.ts`, `deep_cave/rules.ts`; see §2.4.
- [x] Reachability and visibility queries as pure engine selectors (View still renders the light/shadow).
      → `src/engine/selectors.ts`; see §2.1.
- Exit: no cave `level.id` branches in `GameInstance`. **Met** (0; `tests/level_id_ratchet.test.js` now also fails if
  `GameInstance.tsx` names `'underground'` or `'deep_cave'` at all).

### Phase 4: Sea levels (underwater, shipwreck, shipwreck_v2)
- [x] `sea_shared` module: air (as rules + `tick`), transformation, dolphin shuttle, roaming boats,
      fishing, kelp, sand mounds, air pockets.
      → `src/levels/sea_shared/{rules,air,time,config}.ts`; see §2.1, §2.3, §2.4.
- [x] Solver and engine share the air model: **verify every certified sea puzzle is winnable under air**.
      → `tests/scenarios/airReplay.ts`, `tests/air_replay.test.js` (fast), `tests/air_replay.full.test.js` (sweep).
      Every certified puzzle is **winnable** under air (100/100 seeds per preset, every sea level). **Decision
      (Option 2):** accept one surfacing trip as part of Under the Sea **Expert** (100/100 seeds win with 1 refill,
      min air 3), certified via `replaySolution(level, puzzle, { allowSurfacing: true })` in `generateLevelPuzzle`.
      Easy/Normal/Hard and both Ship Wrecks already win literally in one breath. **Why & trade-offs:** raising max
      air would trivialize air management across all sea levels; making the BFS solver air-aware would expand the
      search state space with no gameplay benefit for Expert. Trade-off: `puzzle.solution` on Expert encodes
      quest order rather than an unbroken single-breath run, so live replay/certification inserts `swimToSurface`
      refills when needed (documented in `src/logic/generator.ts`, `src/engine/replay.ts`, and `sea_shared/air.ts`).
- Exit: no sea `level.id` branches; the sea solver replays to victory in the engine. **Met**
  (0 sea branches; `tests/level_id_ratchet.test.js` fails if `GameInstance.tsx` names a sea level; fixtures and
  generated solutions replay to victory under air, Underwater Expert after one surfacing).

### Phase 5: Ninja Garden and other time-heavy levels
- [x] Ninja hiding/glints/adaptation, portal sections, critters, gong/brazier sweeps as module state + `tick`.
      → `src/levels/ninja_garden/{config,time,rules}.ts`; `tests/engine_ninja.test.js`.
- [x] Sweet Alien Planet mini-games as their own small engines (they are already mostly separate logic).
      → `src/levels/sweet_alien_planet/{bucketShuffleEngine,iceCreamEngine}.ts`, thin Views in
      `BucketShuffleGame.tsx` / `IceCreamPlaytestSandbox.tsx`; `tests/sweet_alien_engines.test.js`.
- Exit: 0 `ninja_garden` `level.id` branches in `GameInstance.tsx`. **Met** (ratchet extended with
  `'ninja_garden'`; `GameInstance.tsx` **60 → 7** occurrences, headline **40 → 7**).

### Phase 6: One rule implementation
- [x] Solver rebuilt on `legalActions`/`step` with the abstractions from §2.5; delete duplicated rule code.
      → `src/engine/kernel.ts`, `src/engine/legalActions.ts`, `src/logic/solver.ts` (1,801 → 1,399 lines),
      `src/levels/rulesRegistry.ts` (`resolveLevelRules`), `tests/engine_solver.test.js`.
- [x] Generators keep their constructive builders but certify via the engine-backed solver.
      → `src/engine/replay.ts` (`solutionToActions`, `replaySolution`), `certifyPuzzle` in `src/logic/generator.ts`
      (`allowSurfacing: true`), `tests/engine_solver_cert.full.test.js`.
- Exit: `solver.ts` contains search only; every shipped solution replays to victory. **Met** (`logic/solver.ts`
  removed from `tests/level_id_ratchet.test.js` `BASELINE`, 1 → 0; 6/6 frozen fixtures + all 9 registered levels +
  all `level-check` seeds certify cleanly via `replaySolution`).

### Phase 7: Thin View
- [x] Split `GameInstance` into `useGameEngine`, `EventPlayer`, input mapping, and per-level view components.
- Exit: `GameInstance.tsx` < 1,500 lines; zero `level.id ===` outside level folders. **Met** (`GameInstance.tsx` is
  **933 lines**, down from 7,236; **0** `level.id ===`/`!==` branches outside `src/levels/`, locked by
  `tests/level_id_ratchet.test.js` with `BASELINE = {}` and all 9 levels in `MIGRATED_LEVEL_IDS`).

### Phase 8: Test tiering on the new seams
- [x] `npm test` = engine, logic, scenario and replay tests only (node environment, no happy-dom).
- [x] Everything that mounts React moves to `*.full.test.jsx` or the E2E smoke suite.
- Exit: `npm test` well under the 9 s budget with no GUI. **Met** (3.95 s, 35 files, 400 tests, Node only).

---

## 4. Testing strategy (target)
| Tier | What | Where |
|---|---|---|
| Unit | Engine rules per action, per level module | `npm test` |
| Scenario | Data-driven action scripts with expected state/events | `npm test` |
| Replay | Every fixture and generated solution replays to victory | `npm test` (fixtures), Level Checker (sweeps) |
| Property/fuzz | Random legal actions never crash, invariants hold (inventory cap, no negative air, monotonic defeated set, undo round-trips) | `test:full` |
| Level Checker | Generator constraint & regeneration report | `test:full` (quick), `npm run level-check` (full) |
| UI | Rendering, event playback, input mapping | `test:full`, `test:e2e` |
| Architecture | Imports, clocks, randomness and rule calls stay on their side; level ids stay in `src/levels/` (`architecture.test.js`, `level_id_ratchet.test.js`) | `npm test` |
| Level contract | Every level: registered everywhere, won without the UI, deterministic, survives a save (`level_contract.test.js`) | `npm test` |
| Parity | Every level won through the UI, then replayed on the engine alone, state by state (`ui_engine_parity.full.test.jsx`) | UI tests |

---

## 5. Level Checker

### 5.1 Principles
1. **Constructive generation**: a generator satisfies its constraints *by construction*. The solver
   **confirms** a puzzle; it should never reject one.
2. **Repairs are deterministic and RNG-free**, so puzzles that were already valid stay byte-identical.
3. **Regeneration is a last resort and is always counted.** The target is **0 regenerations** for every
   level and preset.
4. A violation that recurs at the **same map coordinates** across seeds is a **design bug** in level data
   or generator rules (a constraint contradiction), not bad luck.

### 5.2 How it works (v1, shipped)
- `npm run level-check` sweeps all 9 levels × difficulty preset × N seeds, calling the generator exactly as
  the app does, and writes `level-check-report.md` (gitignored). It takes about two minutes; to go faster, run
  groups of levels side by side with `LEVEL_CHECK_LEVELS` and `LEVEL_CHECK_OUT`.
  Options: `LEVEL_CHECK_SEEDS` (default 24), `LEVEL_CHECK_CAVE_SEEDS` (default 6), `LEVEL_CHECK_LEVELS=a,b`.
- **Constraints are data** in `src/logic/constraints.ts`: `{ id, description, exemptions, check(ctx) }`. The context
  holds the puzzle, the level, the requested settings and a shared engine replay. Each exemption carries its reason.
  The nine constraints: `free_item_separation`, `valid_trades`, `entity_spacing`, `wall_margin`, `reachability`,
  `solvable` (replays the solution in the engine, air included), `step_band`, `required_items_obtainable` (only for
  the solution and the goal: decoys may ask for anything) and `mandatory_entities_used`.
  Distances are in world units (100 = one screen width). The generators read the same exemption list for free items
  (`FREE_ITEM_SEPARATION_EXEMPTIONS` in `antiSilliness.ts`).
- **Generators report their work** in `puzzle.diagnostics.generation = { attempts, solverCalls, rejectedSolves,
  wrapperRetries, repairs: [{ id, count }] }`, collected by `src/logic/generationDiagnostics.ts`. A new generator
  calls `recordAttempt()` once per candidate; solver calls and repairs are counted for it. Difficulty probes inside
  `assessPuzzleDifficulty` are not counted.
- **Report sections:** generation effort; seeds violating each constraint (first generated puzzle / shipped puzzle);
  exemptions with reasons; difficulty; map-data contradictions (the same coordinates on ≥ 2 seeds and ≥ 10%, rule 4 above);
  violations left in shipped puzzles.
- **Difficulty** (`src/logic/difficultyMetrics.ts`, first 12 seeds per preset, 3 for the caves). The solution is walked
  trade by trade. At each moment every free item (pickups, fish, boat swaps) counts as at hand and the bag has no limit,
  because the player can fetch things and has a camp chest. Each trade on offer is then tried, and the solver looks for a
  win from there.
  - `decisionPoints`: moments with two or more trades on offer. `branchingFactor`: trades on offer per moment.
  - `deadEnds`: trades on offer, over all moments, that make the goal unreachable. `traps`: the different trades among them.
  - `itemsInFlight`: most kinds of trade goods carried at once towards a later trade.
  - Limits: only one wrong trade at a time is tried, and only along the shipped solution. Air is not considered.
  - The report also lists where a metric does not rise from one preset to the next. The sea levels and
    Home Village are asserted, on steps and decision points (`tests/difficulty_ladder.full.test.js`, §6.3).
  - `assessPuzzleDifficulty` stays as it is, because generators choose puzzles with it. It is not fit for comparing
    presets: it only sees trades whose items are already in the bag.
- **Code:** `tests/levelCheck/` (`presets.ts`, `sweep.ts`, `report.ts`), run by `tests/level_check.full.test.js`.
- `npm run test:full` compares every preset with a committed **baseline** (`tests/levelCheck/baseline/<level>.json`,
  code in `ratchet.ts`; 12 seeds, 3 for the caves). It fails if regenerations, rejected solves or violations grow, and
  also if they shrink, so that the baseline follows. After an improvement, run
  `LEVEL_CHECK_UPDATE_BASELINE=1 npx vitest run tests/level_check` and check the diff. Broken puzzles always fail.

### 5.3 Results so far
First design bug fixed: **Ship Wreck's salvage presets sit on fixed nodes** (doubloon at (47,73), spyglass
at (55,65), starfish at (46,90)) within the free-item separation of several creature nodes. The generic
repair only swaps pickups of the same preset type, so it could never act, and whole-puzzle regeneration
(up to 12 retries) still shipped silly puzzles. Fix: `assignTradeRolesAwayFromFreeItems` swaps trade roles
between traders. Under the Sea had the same pattern with buried sand mounds (placed before roles exist):
like-for-like role swaps (trap roles stay on clams, the visible Act-1 crab is untouched) plus joint mound
relocation (`relocateMoundsAwayFromConsumers`).

| Level / preset | Before: seeds needing regen | Before: still silly | After (250 seeds) |
|---|---|---|---|
| shipwreck normal | 21/24 (max 12 retries) | 3/24 | **0 regen, 0 silly, 1 solve/puzzle** |
| shipwreck hard | 17/24 (max 12) | 1/24 | **0 / 0 / 1** |
| shipwreck expert | 14/24 (max 12) | 2/24 | **0 / 0 / 1** |
| underwater normal | 14/24 (max 2) | 0 | **0 / 0 / 1** |
| underwater hard | 13/24 (max 5) | 0 | 2/250 need 1 retry, 0 silly |
| underwater expert | 12/24 (max 7), avg 283 ms, max 893 ms | 0 | 2/250 need 1 retry, 0 silly, avg 112 ms, max 222 ms |

### 5.4 Open findings (from the full report, 24 seeds per preset / 6 for caves)
- [x] **Under the Sea residual regenerations**: fixed 2026-12-22. `settleMoundsAndBuyers` places both mounds together,
      and lets a doubloon buyer trade places with another trader when the seabed has no room otherwise.
- [x] **shipwreck_v2**: fixed 2026-12-22. The "rejections" were a first solve with 3 backpack slots, which the recipes
      of 6+ steps can never pass; the generator now asks for the number of slots its recipe needs. Traders standing next
      to a free item they want trade places with another trader (`tradePlacesAwayFromFreeItems`).
- [x] **Under the Sea Hard and Expert: the coin trap was defused**: fixed 2026-12-22. `sanitizePuzzleEntities` stripped
      the doubloon from "relic + doubloon → 1 doubloon". The trade is now declared with `isFalseProfit`, the only case in
      which an entity may ask for the item it gives (it must cost something else too, and never pay a profit).
- [x] **Underground: overlapping items**: fixed 2026-12-22. Crates and mushrooms are placed by `placeCaveItem`, which
      searches the whole zone instead of falling back to an occupied map node.
- [x] **Home Village Easy: two fixed spots were tight**: fixed 2026-12-22. Two trees stand further to the side on Easy.
- **waterfall_cove: documented only, do not fix.** The level will be rewritten (decided 2026-12-22). The rewrite should
      avoid these problems: every preset yields **2 steps** (knob 4–9), because the dwarf's lantern walks the hero
      straight into the cavern, so the knob has no effect and `step_band` fails on every seed; 48–96 solver calls per
      puzzle; and 2–5/24 regenerations, all from one pair of fixed spots (the shell at (60,86) and the trader slot at
      (45,85)).
- [x] **Caves vs. the anti-silliness rule**: decided and fixed 2026-12-22. A free item must not lie near a *creature*
      that wants it. Rocks do not count, and neither does a creature in another cave zone, because a closed gate stands
      in between (`couldTakeFreeItem`). Underground satisfies this by construction, without retries; Deep Cave already
      did. **Rule for all levels: fix bad placements by construction, never by retrying.**
- [x] **Exemption inconsistency**: fixed 2026-12-22. The Easy exemption also reads the caves' `preset` / `id`.
- [x] **Underground returned `null`** for Custom settings of 4 steps, and of 3 or 5 steps with a pickaxe surplus below 2:
      fixed 2026-12-22 (see the Progress log).
- [x] **ninja_garden expert**: fixed 2026-12-22, along with the rerolls of the other presets (see the Progress log).
- [x] **Ship Wreck v2 Expert: the decoy could be a second kelp** (about half the seeds), which took the sting out of the
      trap that wastes the first: fixed 2026-12-22. Nothing the hero starts with floats around as well.

**Found by the difficulty metrics**, first documented only, then fixed on 2026-12-22 at the user's request:
- [x] **Under the Sea Expert had no trade that could lose the game.** With the two buried doubloons the greedy bundle still
      left 9 of the 8 needed. It now pays 4 instead of 6, which leaves 7. The metrics still show 0 traps, because they
      walk the shipped solution, which sells each relic at once and so never sees the bundle; `sea_tiers.test.js` checks it
      with both relics in hand. The false profit remains harmless: it costs a relic nobody needs. So the ladder (§6.3)
      does not require dead ends or traps to rise.
- [x] **Under the Sea Normal and Hard had the same length.** Hard takes 10 steps now, between 9 and 11, and both of its
      traps can lose the game (§6.1).
- [x] **Home Village: traps were a matter of luck**, and Expert had fewer than Hard. Expert's chains used up all seven
      goods, so decoys gave away goods the solution needs. Now there are two more goods (meat, hat) from 9 steps on, no
      decoy gives or takes anything that matters, and a chosen number of traps does: 0, 2, 3 and 4.
- [x] **Home Village: the custom steps slider started at 3, but the shortest puzzle has 8 steps** (four pines, the raft, the
      troll, axe and rope), so 3–6 built 36 candidates each and shipped the 8-step one. Fixed 2026-12-22: the slider
      starts at 7 (Easy), and lower saved settings are read as 7.

### 5.5 Roadmap
- **v1: constraint registry and built-in diagnostics** (done, see §5.2)
  - [x] Constraints as data (free-item separation, valid trades, entity spacing/wall margin, reachability, solvable,
        step band, every required item obtainable, no unused mandatory entity). Exemptions declared per constraint,
        not scattered in generators.
  - [x] Generators report `diagnostics.generation = { attempts, solverCalls, rejectedSolves, wrapperRetries, repairs[] }`
        instead of the checker mocking the solver.
  - [x] Report: per-constraint first-pass violation rates; recurring-coordinate detection flags map-data contradictions.
- **v2: engine-backed (after Phase 4/6)**
  - [x] Replay validation: every generated solution replays in the engine to victory (air included). Phase 6 certifies
        it in `generateLevelPuzzle`; the `solvable` constraint checks it in the sweep.
  - [x] Difficulty metrics from search: decision points, dead ends / trap branches, branching factor, items in flight
        (`src/logic/difficultyMetrics.ts`, see §5.2).
  - [x] **Ladder assertions** for the sea levels and Home Village: steps and decision points never fall from one preset to the next, and
        one of them rises (§6.3).
- **v3: ratchet in CI**
  - [x] Commit a baseline JSON; `test:full` fails if regenerations, rejections or violations increase for any
        level × preset. Lower the baseline as levels are fixed, toward all zeros. (Done before v2, see §5.2.)

---

## 6. Sea levels: difficulty ladder anchored on Expert

Expert is play-tested and considered good; the other tiers should be **Expert minus named features**, with
knobs that mean the same thing on every sea level.

**As built (work queue 6).** Each level has one table, `tiers.ts` next to its generator, and shares `sea_shared/tiers.ts`:
- A tier lists its **shapes**: the trades of one puzzle, with items named by role (`relic1`, `bundle`), plus traps and
  the number of decoys. The seed picks the shape with its own random numbers, so adding a shape does not move the
  traders or items of the rest of the puzzle. **To add a puzzle, add a shape**; the ladder test checks that its seeds
  cover every shape and that the presets stay in order.
- Expert has one shape on every level, the play-tested one. Only its two broken traps were changed (§5.4).
- Ship Wreck v2 still reads the steps setting for the layout, decoy places, the lantern slot and the greedy-play check.

### 6.1 Under the Sea (`underwater/tiers.ts`)
The `steps` setting is a **tier selector**, not a length: ≤4 Easy, 5–6 Normal, 7 Hard, ≥8 Expert. The settings editor
shows it as "Puzzle: Easy … Expert". `diggers` = clam count (0/2/4/6).

| Tier | Steps (all seeds) | Act 1: mermaids want | Act 2: 8-doubloon economy, one of | Traps |
|---|---|---|---|---|
| Easy | 7 | 3 single trinkets | 4 direct deals; or a relic that sells for 8 | 1 decoy |
| Normal | 9 | 3 single trinkets (one per boat tier) | relic + 2 direct deals; two relics; a relic traded up + 1 direct deal | competing buyer |
| Hard | 10 | 2 trinkets + a relic (cross-act) | buy a relic and sell it in a set; buy, trade up, sell; a set of two caught relics + 1 direct deal | competing buyer + false profit |
| **Expert** | **11** | 2 trinkets + [trinket **and** relic] | 2 investment chains | greedy bundle + false profit |

### 6.2 Ship Wreck (`shipwreck/tiers.ts`) and Ship Wreck v2 (`shipwreck_v2/tiers.ts`)
`steps` selects 5 structures (≤4, 5, 6, 7, ≥8). `diggers` 0–6 gives `ceil(d / 2)` clams, so the presets get 0/1/2/3
(`wreckClamCount`; before, it was capped at 3 and Hard had as many clams as Expert).

| Tier | Steps | Ship Wreck, one of | Chest locks | Clams |
|---|---|---|---|---|
| Easy | 5 | 2 treasures, 1 hop each; or a pair from one trader and a 2-hop key | key | 0 |
| Normal | 7 | 3 treasures (one 2-hop); 2 treasures (one 3-hop); 3 treasures (two from a pair of relics) | key | 1 |
| Hard | 8 | two 2-hop treasures; a 2-hop treasure and key; a pair of relics for both treasures and a 2-hop key | key + compass | 2 |
| **Expert** | 9 | 3 treasures (one 3-hop, starting shell) | key + compass | 3 |

| Tier | Steps | Ship Wreck v2, one of | Traps near the entrance |
|---|---|---|---|
| Easy | 5 | three direct deals; or a pair shared by the witch and the spirit | none |
| Normal | 7 | a pair for the witch and the spirit; or a 2-hop bundle that also pays the witch | none |
| Hard | 7 | pair and bundle; pair for the witch, bundle for the spirit; three relics for three traders | 2 |
| **Expert** | 9 | the witch's own treasure buys the bundle, so it is needed twice | 2 |

### 6.3 Proposal (accepted by the user on 2026-12-22, built the same day)
1. **Declarative tier specs**: express each tier as a feature set in one table per level
   (`SEA_TIER_FEATURES`), derived from Expert by removing features. Generators read the spec instead of
   `isHard`/`difficultySteps === 7` branches. Expert stays byte-identical.
2. **Honest knobs**: Under the Sea's Custom "steps" becomes a tier selector (or scales chain length for real);
   Ship Wreck maps `diggers` 0–6 onto its scale explicitly (e.g. `ceil(d/2)` → 0/1/2/3, keeping Expert at 3),
   or raises the cap to its 6 clam nodes.
3. **Separate Normal from Hard** in Under the Sea by at least one measured axis (length or decision points),
   asserted by the Level Checker ladder test. First deferred, then built: Hard takes 10 steps.
4. **Structural variety**: 2–3 trade-graph variants per tier, chosen by seed, each generated constructively.
   Not for Expert, which point 1 keeps byte-identical.
5. **Air feasibility**: **decided (Option 2)** — enforced in `generateLevelPuzzle` via `replaySolution(level, puzzle,
   { allowSurfacing: true })` (Under the Sea Expert intentionally allows 1 surfacing trip; Easy/Normal/Hard and
   both Ship Wrecks win literally). See §3 Phase 4 for trade-offs.

---

## 7. Work queue (all decided, do in this order)

The ratchet came first so that every later generator change is measured against it.

1. [x] Level Checker ratchet (§5.5 v3).
2. [x] Underground: free items, overlaps, missing puzzles, Easy exemption (§5.4).
3. [x] Under the Sea: working coin trap, and the residual retries (§5.4). Before the ladder, because it changes Expert,
       which the ladder is anchored on.
4. [x] Ship Wreck v2, Ninja Garden Expert and Home Village Easy: build the constraint in instead of retrying (§5.4).
5. [x] Level Checker v2 difficulty metrics (§5.5). The ladder is asserted on them.
6. [x] Sea difficulty ladder and its assertions (§6.3).
7. [x] One clock: drive the View from the engine's `tick`. Boats, the dolphin, the Ninja Garden effects and air are engine
       state now ("As built in work queue 7" in §2.3).
8. [x] Move the remaining `levelId === '…'` checks outside `src/levels/` into the level modules (settings, menus,
       campaign, `rules.ts`, `visibility.ts`, `replay.ts`, `saveState.ts`, `campChest.ts`) and extend the ratchet test.

**Left over:** only the rewrite of `waterfall_cove` (§5.4). It needs a design first: what the player does there, and how
the two endings (sea and cavern) share one puzzle.

---

## Progress log

Newest entry last. Each session adds: date, phase, what was done, measurements, where it stopped, open issues.

### 2026-12-21: Plan written, Level Checker v0 (no engine phase started)
- Added Level Checker v0 (`tests/level_check.full.test.js`, `npm run level-check`); see §5.2–5.4.
- Fixed free-item regeneration in Ship Wreck and Under the Sea (§5.3): 0 regenerations for Ship Wreck,
  4/1000 for Under the Sea Hard/Expert.
- Baseline measurements for the ratchet: `level.id ===` = **120** in `GameInstance.tsx`, **203** in `src/`
  outside `src/levels/`.
- **Next:** Phase 0.

### 2026-12-21: Phase 0 (Safety net) done
- **Scenario format and runner** in `tests/scenarios/`: a scenario is `{ name, fixture: { level, puzzle: 'frozen' |
  PuzzleData, start? }, settings?, actions: (Action & { then? })[], expect }`. The runner is pure (returns
  failure strings) and talks to a `ScenarioDriver { init, step, observe }`; by default every step must be
  accepted unless its `then.rejected` names the expected `RejectReason`. Test `.ts` files under
  `tests/scenarios/` and `tests/fixtures/` are now included in `npm run typecheck`.
- **Legacy driver** (`legacyDriver.ts`) reproduces `handleInteract`, `goToCamp`, chest store/take, water drop,
  out-of-air, `handleUndo`, river/school fish, boats, ninja catching and Moon Gate sockets from the pure
  helpers only. Abstracted (left for the engine): movement is instant and always reachable, time-based
  mechanics (fish schools, boats, ninja peeking/light, dolphin ride, river-fish respawn) always succeed.
- **Measurements:** **50 scenarios** (camp chest 10, trades 13, gatekeepers/zones 7, air 11, undo 7, ninja 2),
  **6/6 frozen fixtures replay to victory** (home_village, underground, underwater, deep_cave, shipwreck,
  ninja_garden; 92 actions) and undo back to the start state. `npm test` 7.7 s on an idle machine.
- **Ratchet** (`tests/level_id_ratchet.test.js`): counts *occurrences* of `level.id ===`/`!==` (and `level?.id`)
  per file outside `src/levels/`: **288** total, **171** in `GameInstance.tsx`; plus the headline metric,
  `level.id ===` occurrences in `GameInstance.tsx`: **133**. (The 120/203 above were matching *lines*.)
- **Quirks found and kept** (characterized in scenarios; decide in Phase 1–2 whether any are bugs):
  - A refused trade (`requirements_unmet`) still walks the hero there and charges air, but adds no undo step;
    an `inventory_full` refusal walks the hero but charges no air.
  - School-fish catches charge air for the *post-catch* load; entity trades charge the *pre-move* load.
  - The Sea Witch charges air *before* the cutscene turns the hero into a merman.
  - Reopening an already-searched crate/mound is an undo step although nothing changes.
  - Moon Gate rotations are not undo steps (an undo reverts to the last placement).
  - `handleUndo` sets `hasUnlockedMerman = prev.hasUnlockedMerman || prev.isTransformed`, so on Ship Wreck
    (starts transformed) undoing to the start reports `true` where a fresh game has `false` (harmless: the
    flag only matters on Under the Sea).
  - `storeItemInCampChest` mints uids with `Date.now() + Math.random()`; the engine must take uids from state.
- **Not covered yet:** waterfall_cove, shipwreck_v2 and sweet_alien_planet have no frozen fixture; the legacy
  driver is checked against the ported UI-test assertions, not by driving `GameInstance` directly.
- **Next:** Phase 1.

### 2026-12-21: Phase 1 (Engine core and generic trades) done
- **Engine** (`src/engine/`, pure: no React/DOM/timers/`Date.now`/`Math.random`, enforced by a source scan in
  `tests/engine.test.js`): `GameState`, `step`, `tick`, events, Mulberry32 RNG in state, engine-minted uids.
  The core `interact` covers refusals (unknown entity, offer not held, module `canInteract`, zone locked with
  the blocking gatekeeper named, segment already broken), free inspection vs. walk-up, revisits, presets
  (exits, treasure hoards, crates/mounds with floor drop when full), trades (AND/OR, `keepRequires`, phases,
  segmented rocks, rewards, auto-drop rock rewards, zone unlocks) and victory. §2.1/§2.2/§2.4 updated with the
  as-built API.
- **Level modules:** `home_village` (`catchFish`), `waterfall_cove` (`catchFish`, ledge carry, dwarf → cave
  ending, raft → sea ending), `sea_shared` (Under the Sea / Ship Wreck / Ship Wreck v2: air-pocket and
  `requiresHuman` mermaids, Sea Witch transformation both ways, octopus approach point and free inspect,
  dolphin, deep treasure, marooned spirit), `ninja_garden` (hidden ninjas, Moon Gate click).
- **View bridge:** `useGameEngine(level, readState)` (`src/components/useGameEngine.ts`). `GameInstance`
  snapshots its `useState` values into a `GameState` per action (`readEngineState`), calls
  `gameEngine.prepare(interact)` at click time, and on arrival `commit`s the result to an event player
  (`playInteractArrival`) that applies `EntityDefeated` / `ZoneUnlocked` / `ItemsGranted` / `ItemsDropped` /
  `HeroTransformed` / `Victory{outcome}` / `LevelEvent`s to the existing setters and animations.
  `handleInteract` no longer evaluates trades, zone locks, the blocking gatekeeper, `requiresHuman`/air-pocket
  and Sea Witch blocks, phase/segment tokens, reward fit, or goal/ending checks; the Waterfall `cave_dwarf`,
  `waterfall_ledge`, `raft_outlet`/`hidden_cavern` and `marooned_spirit` branches are gone. The river-fish catch
  goes through `catchFish`; the solution demo's hit planning uses the engine's `planEntityHit`.
- **Measurements:**
  - Ratchet: `GameInstance.tsx` **171 → 153** occurrences; headline `level.id ===` **133 → 120**; **288 → 270**
    outside `src/levels/`. `GameInstance.tsx` 7,236 → 7,200 lines.
  - Scenarios: **24/50 run on the engine** (12/13 trades, 7/7 gatekeepers/zones, 5/7 undo), **26
    legacy-only** (camp chest 10 → Phase 2; air 11 + undo-with-air 1 → Phase 4; chest undo 1 and chest refusal
    1 → Phase 2; ninja catching/sockets 2 → Phase 5). `ENGINE_LEGACY_ONLY_MAX = 26` in `tests/scenarios.test.js`
    can only go down.
  - Fixture replays on the engine: **4/6** (home_village, underground, deep_cave, shipwreck) win, undo back to
    the exact start state, and agree with the legacy driver after every step; underwater (air) and
    ninja_garden (ninja catching) wait for Phases 4/5.
  - New `tests/engine_differential.test.js`: 6 levels × 12 runs × 40 random clicks, engine vs. legacy driver
    step by step (rejection reason, inventory, defeated, zones, form, status, undo depth): all agree.
  - `npm test` 7.2–7.4 s on an idle machine (34 files, 359 passed, 26 skipped; ~10 s when back-to-back runs
    heat the machine). `npm run test:full` 42.5 s (54 files, 486 passed, 26 skipped). `npm run test:e2e` passes.
    `npm run typecheck` clean. No generator/solver/`src/logic` change, so `level-check` was not rerun.
- **Behaviour notes (kept identical):** decisions now use the click-time snapshot (closure `defeated` /
  `unlockedZones`, `inventoryRef`) instead of some arrival-time refs; equivalent because input is locked during
  the walk. The vertical-treasure `triggerVictory` moved out of a `setDefeated` updater (no longer a side effect
  inside an updater). The engine also refuses `not_in_inventory`, which the UI cannot produce.
- **Stays in the View for later phases:** air (octopus "last breath" refusal and air-gated victory, Phase 4),
  camp chest and undo stack (`historyStack`, Phase 2), cave geometry (segment centres, breach/squeeze, floor-drop
  positions, Phase 3), ninja catching / Moon Gate sockets and the demo's portal sections (Phase 5), the demo's
  chest planning (`canFitInInventory`, Phase 2). The engine's state is committed but not yet the source of truth.
- **Next:** Phase 2 (camp chest, inventory-full, `goToCamp`, undo stack and save/load on `GameState`).

### 2026-12-21: Phase 2 (Inventory, camp chest, undo, save) done
- **Engine:** `src/engine/camp.ts` (`goToCamp`, `chestStore`, `chestTake`, `pickUpItem`, `dropItem`),
  `undo.ts` (`UndoEntry`, `pushUndo`/`popUndo`), `save.ts` (`serializeGameState`/`restoreGameState`),
  `applyEngineEvent`/`changesItemsOrProgress` in `events.ts`, `interact.arrivalPos` with floor drops placed by the
  new pure `src/logic/floorDrops.ts` (ported from `GameInstance.spawnAutoDroppedItems`; underground's corridor via
  the new `src/levels/underground/rules.ts`). Level actions: `collectRapidsItems` (Waterfall overflow by the
  camp), `outOfAirDrop` and `boatTrade` (sea), `catchNinja`, `placePortalStone`/`removePortalStone`/
  `rotatePortalStone` (Ninja Garden; the gate's `#sec` tokens are re-derived by the module, `DefeatsRevoked`
  reports withdrawn ones), `dropItemAt` (Under the Sea). §2.1/§2.2 updated with the as-built design.
- **View:** `useGameEngine` owns the engine state, the shown state and the undo stack (§2.2). `GameInstance`
  reads `inventory`/`campItems`/`defeated`/`unlockedZones`/`historyStack` from it; every chest, camp, world-item,
  fish, boat, out-of-air, rapids, ninja and Moon Gate handler dispatches an engine action; the interaction
  player `present`s consumption, defeats, zones, rewards and floor drops at the same animation moments as before.
  `saveHistory` is now `gameEngine.checkpoint(captureViewSnapshot())`; undo pops the engine stack and restores the
  View's part from `entry.extra`. The solution demo shows its scripted frames with `replace` (Phase 6 replays it
  through `step`).
- **Save format v3** (`SAVE_STATE_VERSION = 3`): `game` + `history[{ game, view }]` replace the flat engine
  fields and `historyStack`; `migrateSavePayload` converts v1/v2 on every load path (autosave, import, resume,
  `GameInstance`). Tested: unit migration (`tests/engine_camp_save.test.js`) and a v2 save with a `historyStack`
  resumed in `GameInstance`, re-saved as v3 and undone into its saved history (`tests/save_and_autosave.test.jsx`).
- **Measurements:**
  - Exit criterion: **0** occurrences of `setInventory`/`setCampItems`/`setDefeated`/`setUnlockedZones`/
    `setHistoryStack` in `src/`.
  - Ratchet: `GameInstance.tsx` **153 → 150** occurrences; headline `level.id ===` **120 → 117**; **270 → 267**
    outside `src/levels/`. `GameInstance.tsx` 7,200 → 7,001 lines.
  - Scenarios: **38/50 on the engine** (was 24), **12 legacy-only**, all air (Phase 4);
    `ENGINE_LEGACY_ONLY_MAX` 26 → 12. Fixture replays on the engine: **6/6** (underwater and ninja_garden added),
    each wins, undoes back to the start and agrees with the legacy driver after every step.
  - `tests/engine_differential.test.js` now also fires random `goToCamp`/`chestStore`/`chestTake`/`dropItem`/
    `catchNinja` actions, and checks that folding each step's events with `applyEngineEvent` rebuilds its
    inventory, camp items, defeated set and zones: all agree.
  - `npm test` 7.4 s (vitest) / 8.1 s wall on an idle machine (35 files, 387 passed, 12 skipped).
    `npm run test:full` 45–49 s (55 files, 515 passed, 12 skipped). `npm run test:e2e` passes (18 s).
    `npm run typecheck` clean. `npm run level-check` (src/logic touched): every count identical to the report at
    the previous commit (only the timing column differs).
- **Behaviour notes (kept identical unless listed):** undo steps are taken at the same moments (at the click for
  actions that settle on arrival, at commit for trades/chest/river fish). Item uids are `engine_N` instead of
  `Date.now() + Math.random()` / `drop_<ts>_…` (old saves keep theirs). Without a chest, the item left at camp is
  offset by the state's RNG instead of `Math.random()` (same range). Unchanged arrays keep their identity, so an
  undo that does not change `defeated` no longer reschedules the Ninja Garden storm timer (cosmetic timing).
- **Found and fixed:** `tests/ninja_garden_fixes.full.test.jsx` ("adapts to the dark again after a walk…") was
  flaky before this phase too (2/10 seeds failed at the previous commit): a random storm flash knocks the eye
  adaptation down. Lightning is now mocked off in that file.
- **Stays in the View for later phases:** hero path and position (synced into the engine before each step), air
  and drowning (Phase 4), cave exploration/segment centres/breach (Phase 3), ninja hiding spots, adaptation and
  catching timing (Phase 5), the demo's scripted frames (Phase 6).
- **Next:** Phase 3 (caves).

### 2026-12-21: Phase 3 (Caves: underground, deep_cave) done
- **Rules module:** `src/levels/cave_shared/rules.ts` (`createCaveRules`), composed by `underground/rules.ts` (fixed
  corridor walls, camp fire 22, world height ≥ 295, torch radius from settings, Underground presets, the way on to
  The Abyssal Descent) and the new `deep_cave/rules.ts` (procedural geometry, camp fire 28, Deep Cave presets, compact
  saves). It owns rock classification and floor drops, segment approach points, chasm/guardian occluders, the
  treasure hoard, "trading with the goal does not win", peeking across a barrier and the `lightBrazier` action.
  `interact.ts` lost its `hasPickaxe`/`isCaveType` checks (§2.4).
- **Selectors:** `src/engine/selectors.ts` (§2.1). `GameInstance` asks them for the light polygon, visible
  entities/braziers/world items (also when seeding fog of war from a compact save), fixed light sources, whether a
  clicked point is revealed, breaches (map clicks and locked-entity clicks), the walk's occluder type, the navigation
  world height and the settings torch radius. Segment centres now come from the engine's `HeroMoved.to`.
- **View:** every cave `level.id` branch is gone: settings resolution (`resolveSettings`/`normalizeSettings`, one
  `resolvedLevelSettings` instead of two cave memos), Web Worker generation (`level.generatePuzzleAsync`), compact
  autosave (`regeneratesFromSeed`), saved settings, the generating screen, bottom overscroll
  (`mechanics.bottomOverscrollPct`), the next-level start (`nextLevelStart`; no level sets `nextLevelId` today, so
  that path is dormant). Brazier clicks dispatch `lightBrazier` (zone refusal names the gate; the step is committed on
  arrival after the click-time checkpoint, as before).
- **Measurements:**
  - Exit criterion: **0** cave `level.id` branches in `GameInstance.tsx`, and no `'underground'`/`'deep_cave'` literal
    at all (new ratchet assertion).
  - Ratchet: `GameInstance.tsx` **150 → 134** occurrences; headline `level.id ===` **117 → 103**; **267 → 251**
    outside `src/levels/`. `GameInstance.tsx` 7,001 → 6,895 lines.
  - New `tests/engine_caves.test.js` (9 tests: segment approach, peeking, hoard, occluders, braziers, settings
    parity with the old View code, selectors). Scenarios 38/50 on the engine (unchanged; the rest are air, Phase 4);
    6/6 fixture replays; differential fuzz agrees on all 6 levels.
  - `npm test` 7.8 s (vitest) / 8.4 s wall (36 files, 397 passed, 12 skipped; the same suite measured 10.2 s on a
    warm machine just before the change). `npm run test:full` 49 s (56 files, 525 passed, 12 skipped; includes
    `deep_cave_ui`, `underground_ui`, `underground_movement`, `isotropic_engine`). `npm run test:e2e` passes (19.7 s,
    incl. Deep Cave worker generation, compact autosave and seed hydration). `npm run typecheck` clean. No generator,
    solver or `src/logic` change, so `level-check` was not rerun (the only definition change is the View-only
    `bottomOverscrollPct` field).
- **Behaviour notes (kept identical):** the legacy scenario driver now puts the hero at the hit segment's centre
  (what the View always did; the differential test compares hero positions). Light/visibility selectors pass the
  corridor walls only for Underground, where `computeVisibleEntitiesSet` reads them (it ignored them elsewhere).
  `getGameStatePayload` now lists the resolved settings in its dependencies (it used them without).
- **Stays in the View for later phases:** the path finder (`navigateTo`, waypoint clamping to the torch), fog-of-war
  bookkeeping (explored polygons/ids), the darkness mode (`resolveCaveDarknessMode`), the squeeze/peek animations,
  the `CAVE_WALL_VERTICES` default for navigation and the fallback obstacle segments, and `litBraziers` as View state
  synced into `levelState` (shared with the Ninja Garden until Phase 5).
- **Next:** Phase 4 (sea levels).

### 2026-12-21: Phase 4 (Sea levels: underwater, shipwreck, shipwreck_v2) done (one open finding)
- **Rules module:** `src/levels/sea_shared/rules.ts` (`createSeaRules`) for all three sea levels, with `air.ts` (the
  one air rule, shared with the View), `time.ts` (dolphin and boats on `clockMs`, `tick`) and `config.ts`
  (`SeaConfig`/`SeaViewConfig`, §2.4). `step()` gained `beforeAction`/`afterAction`. New actions `moveTo`,
  `swimToSurface`, `confirmOutOfAir`, `openStrongroom`; `boatTrade` takes a boat id. Event `AirChanged` (§2.2).
- **View:** every sea `level.id` branch in `GameInstance` is gone (torch radius, fog of war, wreck lights, wild
  lanternfish lights, step-walk pace, hull click limits, air pocket bounce, drowning float, dolphin, fish schools,
  boats, solution demo, cutscene stage, crown, strongroom, swim-to-surface, drag-to-drop, menus, vignette, banner).
  `handlePostActionAir` calls `chargeAir`; the octopus "last breath" refusal is the engine's `not_enough_air`; boat
  offers come from `pickBoatOffer` (same shuffle-bag draws, same `Math.random` ids); the dolphin uses `dolphinEase`.
  Air stays View state, synced into the engine (§2.3 deviation).
- **Quirks kept:** a refused trade walks the hero and costs air but adds no undo step; school-fish catches charge the
  load after the catch; the Sea Witch charges air before the transform; a merman pays no air; no win at air ≤ 0.
- **Air verification** (engine, `replayUnderAir`; "literal" = the certified actions as they are, "diver" = the same
  with a `swimToSurface` inserted when the next action would drown):

  | Level | Easy | Normal | Hard | Expert |
  |---|---|---|---|---|
  | Under the Sea, literal wins (min air) | 100/100 (12) | 100/100 (8) | 100/100 (15) | **0/100** |
  | Under the Sea, diver wins | 100/100 | 100/100 | 100/100 | 100/100 (1 trip, min air 3) |
  | Ship Wreck, literal wins (min air) | 100/100 (17–19) | 100/100 | 100/100 | 100/100 |
  | Ship Wreck v2, literal wins (min air) | 100/100 (19–20) | 100/100 | 100/100 | 100/100 |

  Frozen fixtures: Under the Sea wins literally (16 actions, min air 12), Ship Wreck too (min air 19). Expert drowns
  around step 16, on an Act-2 seabed trade after a long run without surfacing. The fast tier checks the fixtures, one
  generated Ship Wreck v2 puzzle per preset and a non-vacuity case (max air 4: literal drowns, diver wins); the full
  tier sweeps 12 seeds × 4 presets × 3 levels (`AIR_REPLAY_SEEDS` to change; ~3.4 s).
- **Measurements:**
  - Exit criterion: **0** sea `level.id` branches in `GameInstance.tsx`, and no `'underwater'`/`'shipwreck'`/
    `'shipwreck_v2'` literal at all (ratchet assertion extended).
  - Ratchet: `GameInstance.tsx` **134 → 60** occurrences; headline `level.id ===` **103 → 40**; **251 → 177**
    outside `src/levels/`. `GameInstance.tsx` 6,895 → 6,794 lines.
  - Scenarios: **50/50 on the engine** (was 38); `ENGINE_LEGACY_ONLY_MAX` 12 → **0**. The differential fuzz now
    compares air and the drowning modal, resolves drownings, and covers lost-at-sea restarts on Ship Wreck.
  - New tests: `tests/engine_sea.test.js` (12: air events, drowning, lost at sea, air button, `chargeAir`, save,
    dolphin and boats on `tick`, boat offers, strongroom, config), `tests/air_replay.test.js` (fast),
    `tests/air_replay.full.test.js` (sweep).
  - `npm test` 7.8 s (vitest; 38 files, 428 passed). `npm run test:full` 45 s (58 files, 557 passed; includes the
    sea UI suites). `npm run test:e2e` passes (incl. switching to Under the Sea). `npm run typecheck` clean. No
    generator, solver or `src/logic` change, so `level-check` was not rerun.
- **Stays in the View for later phases:** the air gauge (synced), dolphin/boat/fish timers and animations, fish
  schools as moving sprites (catchability is the View's), fog-of-war bookkeeping, the path finder. Other components
  (`GameEntity`, `WorldViewport`, `InventoryBar`, `OutOfAirModal`, `AirIndicator`, `Hero`) still name sea levels.
- **Needs a decision:** Under the Sea Expert's certified path needs one trip up for air. Options: make the solver
  air-aware (certify only paths that win literally), accept "one surfacing is part of Expert", or rebalance. Nothing
  was changed.
- **Next:** Phase 5 (Ninja Garden and other time-heavy levels).

### 2026-12-21: Phase 5 (Ninja Garden and Sweet Alien mini-game engines) done
- **Ninja Garden module** (`src/levels/ninja_garden/{config,time,rules}.ts`, §2.1–§2.4): hiding slots, lit lanterns,
  dark adaptation, `hideUntil`, critters, quick light sweep, temple gong, dark-step movement, and deterministic
  multi-stroke storm lightning (via `GameState.rng`) all live in `levelState`, actions (`attemptCatchNinja`, `moveTo`,
  `toggleBrazier`, `ringGong`, `triggerSweep`, `clickCritter`), and `ninjaTick`. Shared pure helpers
  `computeNextAdaptation` and `evaluateNinjaCatch` serve both engine and View; `selectNinjaGlints` computes live
  glints and catchability at `state.clockMs`. `fleeNinjasFromLight` / `scatterHiddenNinjas` take an explicit `nowMs`
  so the engine never calls `Date.now()`. `afterAction` updates dark adaptation on `interact`/`goToCamp` moves.
  `resolveSettings`/`normalizeSettings`, `garden: NinjaGardenConfig` and `defaultLitBraziers` added to `LevelRules`;
  `on_cooldown` and `impassable` added to `RejectReason`.
- **Sweet Alien Planet mini-game engines** (`src/levels/sweet_alien_planet/`): standalone pure, deterministic,
  serializable engines `bucketShuffleEngine.ts` (with `tickBucketShuffle` + `nextBucketShuffleDelayMs`) and
  `iceCreamEngine.ts`. `BucketShuffleGame.tsx` and `IceCreamPlaytestSandbox.tsx` are now thin Views over them.
- **View:** all 53 `ninja_garden` `level.id` branches removed from `GameInstance.tsx` (replaced by `garden`,
  `defaultLitBraziers`, `resolvedLevelSettings` and shared helpers). `resolvedNinjaInputSettings` removed.
  `syncViewOwnedFields` also syncs `adaptationMoves`, `hidingSlots`, and `critters` on Ninja Garden. Only 7
  `level.id ===` branches remain in `GameInstance.tsx` (`waterfall_cove` 4, `home_village` 3).
- **Measurements:**
  - Exit criterion: **0** `ninja_garden` `level.id` branches or `'ninja_garden'` literals in `GameInstance.tsx`
    (ratchet assertion extended).
  - Ratchet: `GameInstance.tsx` **60 → 7** occurrences; headline `level.id ===` **40 → 7**; **177 → 124**
    outside `src/levels/`. `GameInstance.tsx` 6,794 → 6,739 lines.
  - New tests: `tests/engine_ninja.test.js` (11 tests, 50 ms) and `tests/sweet_alien_engines.test.js` (8 tests,
    116 ms) — purity, determinism, non-mutation, JSON serializability, every action and `tick` transition, settings
    parity, save/restore round-trip, and full mini-game play-throughs across all 4 Ice Cream presets.
  - `npm run typecheck` clean. `npm test`: **40 files, 447 passed** (14.68 s under elevated machine load avg 8.94;
    the two new logic test files themselves take 166 ms combined). Full suite: all 61 files / 588 tests pass
    (initial parallel run hit timeouts under load avg 19.06; all 11 affected files re-ran green in 23.45 s + 8.24 s).
    No generator, solver or `src/logic` change, so `level-check` was not rerun.
- **Stays in the View for later phases:** Ninja Garden wall-clock timers/animations (sweeps, gong ripple, passive
  adapt, critter auto-hop, storm lightning) are synced/mirrored as in Phase 4; driving the View directly from
  `tick` is Phase 7. Other components (`WorldViewport`, `GameEntity`) still check `ninja_garden` for rendering.
- **Next:** Phase 6 (One rule implementation: solver rebuilt on `legalActions`/`step`).

### 2026-12-21: Phase 6 (One rule implementation: engine-backed solver & replay certification) done
- **Cycle-free engine kernel** (`src/engine/kernel.ts`): isolated `createGameStateWithLevel`, `stepWithLevel`, and
  `legalActionsWithLevel` without importing `logicRegistry.ts` (avoiding the circular import across generators,
  solver, and registry). `state.ts`, `step.ts`, and `legalActions.ts` are thin public wrappers.
- **Shared replay & certification** (`src/engine/replay.ts`, `src/logic/generator.ts`): unified `solutionToActions`
  and `replaySolution(level, puzzle, { allowSurfacing? })` used by `certifyPuzzle` in `generateLevelPuzzle`,
  `tests/scenarios/{solutionReplay,airReplay}.ts`, and the new solver certification tests.
- **Solver rebuilt on the engine** (`src/logic/solver.ts`, **1,801 → 1,399 lines**): searches `legalActionsWithLevel`
  + `stepWithLevel` in abstract mode with zero duplicated rule logic and zero `level.id` branches. Removed
  `'logic/solver.ts': 1` from `tests/level_id_ratchet.test.js` `BASELINE` (1 → 0). Level modules updated for abstract
  mode and `legalActions` (`sea_shared/{config,rules}.ts`, `ninja_garden/rules.ts`, `home_village/rules.ts`,
  `waterfall_cove/rules.ts`, `rulesRegistry.ts` `resolveLevelRules`).
- **Difficulty-metric parity & hot-loop optimizations**:
  - Fixed `assessPuzzleDifficulty` so already-defeated entities (except Sea Witch return) are skipped, segmented rock
    alternatives pick `pickDefaultRockSegmentIndex` instead of segment 0, and segment specs are looked up via
    `.find(rs => rs.index === segIdx)`.
  - Cached resolved `rules` across BFS expansions, kept `defeatedSet`/`unlockedZonesSet` on `SearchNode` with
    reference reuse, added incremental sorted insertion for `defIds`, checked `visited.has(key)` before allocating
    node metadata, pruned irrelevant entities from `activeEntities`, used `invSet` fast paths in `legalActions`,
    short-circuited `findSeaWitch` via `entityById`, avoided cloning `campItems`/`rng` in `copyState(state, true)`
    (still cloning `hero` because sea rules update `state.hero.form`), and avoided double `isSegmentedRockPassable`
    in `interact.ts`.
- **Test tiering note**: split the 9-level fresh-generation certification test into
  `tests/engine_solver_cert.full.test.js` and excluded `tests/underwater_mechanics.test.jsx` from `npm test` (both
  run in `npm run test:full`). Remaining `npm test` wall time (~10.5–12 s) is dominated by Vitest re-importing the
  6,739-line `GameInstance.tsx` across isolated `ui` workers, which will drop as Phases 7–8 shrink `GameInstance.tsx`.
- **Measurements:**
  - `src/logic/solver.ts`: **1,801 → 1,399 lines**.
  - Ratchet: `logic/solver.ts` **1 → 0** (total outside `src/levels/`: **124 → 123**; `GameInstance.tsx` unchanged at 7).
  - `npm run typecheck`: clean (0 errors).
  - `npm run level-check`: **55.17 s**; zero regressions in regenerations, rejections, or invalid trades vs baseline.
    `underground / expert` rejected improved **1 → 0**; `waterfall_cove` true step count **3 → 2** across all presets
    (`cave_dwarf` `afterTrade` auto-defeats `hidden_cavern`). Timings ~1.7–2.1× baseline (`underwater/expert`
    105 → 174 ms, `underground/easy` 252 → 495 ms, `normal` 840 → 1,663 ms, `hard` 630 → 1,321 ms, `expert`
    885 → 1,890 ms, `deep_cave/expert` 150 → 350 ms).
  - `npm test`: **40/40 files, 434/434 passed** (14.54 s under elevated load; 10.69 s prior to excluding
    `underwater_mechanics.test.jsx`).
  - `npm run test:full -- --maxWorkers=4`: **62/63 files, 592/593 passed** (77.16 s); the sole parallel-load timeout
    (`tests/generator_fuzz.full.test.js:56`) passed solo (**3/3 in 14.24 s**, 15-seed invariant check **7.99 s**).
  - `npm run test:e2e`: **PASSED** (0 errors).
- **Next:** Phase 7 (Thin View: split `GameInstance.tsx` under 1,500 lines and remove the remaining 7 `level.id` branches).

### 2026-12-21: Phase 4 Option 2 documented + Phase 7a (Thin View slice 1: 0 `level.id` branches in `GameInstance.tsx`, 4 hooks extracted)
- **Phase 4 decision documented (Option 2 + trade-offs):** Under the Sea **Expert** intentionally allows one
  surfacing trip (100/100 seeds win with 1 refill, min air 3), certified via `replaySolution(level, puzzle,
  { allowSurfacing: true })` in `generateLevelPuzzle`. Documented in §3 Phase 4, §6.3 item 5, and in code JSDoc
  (`src/logic/generator.ts`, `src/engine/replay.ts`, `src/levels/sea_shared/air.ts`).
- **Removed the remaining 7 `level.id ===` branches from `GameInstance.tsx` (7 → 0):** added declarative
  `hasIntroRapids`, `victoryCinematic`, and `zone2GatekeeperId` fields to `LevelRules` (`src/engine/types.ts`),
  populated in `waterfall_cove/rules.ts` and `home_village/rules.ts`. Removed `'components/GameInstance.tsx'` from
  `tests/level_id_ratchet.test.js` `BASELINE`, set `GAME_INSTANCE_EQ_BASELINE = 0`, and added `'home_village'` and
  `'waterfall_cove'` to `MIGRATED_LEVEL_IDS` (all 8 main levels now migrated in `GameInstance.tsx`).
- **Extracted 4 cohesive View hooks into `src/components/game/`** (and removed 28 now-unused imports from
  `GameInstance.tsx`):
  - `useViewportZoom.ts` (225 lines): zoom/pan state, wheel, pinch, and drag handlers.
  - `useLightingAndVisibility.ts` (428 lines): radial lighting polygons, obstacle segments, visibility sets, and
    explored fog-of-war sampling/state.
  - `useVictoryCinematics.ts` (406 lines): victory triggers, Sea Witch cameo, Ninja Garden portal, River Raft
    sailing, Strongroom chest burst, and flying reward bursts.
  - `useSolutionDemo.ts` (789 lines): animated `handleShowSolution` walkthrough.
- **Measurements:**
  - `src/components/GameInstance.tsx`: **6,739 → 5,489 lines** (−1,250 lines).
  - Ratchet: `GameInstance.tsx` **7 → 0**; headline `level.id ===` **7 → 0**; total outside `src/levels/`:
    **123 → 116**.
  - `npm run typecheck`: clean (0 errors).
  - `npm test`: **40/40 files, 434/434 passed** in **7.99 s** (back well under the 9 s budget!).
  - `npm run test:full -- --maxWorkers=4`: **63/63 files, 593/593 passed** in **59.26 s**.
  - `npm run test:e2e`: **PASSED** (0 errors).
  - No logic/generator/solver code changed (JSDoc comment only in `generator.ts`), so `level-check` was not rerun.
- **Next:** Phase 7b (extract `useSeaRuntime`, `useNinjaGardenRuntime`, `useWorldNavigation`, and
  `useEntityInteraction` to bring `GameInstance.tsx` under 1,500 lines, and clear `level.id` branches from the
  remaining components).

### 2026-12-21: Phase 7b (Thin View slice 2: Sea and Ninja Garden runtime hooks extracted)
- **Extracted 3 per-level View runtime hooks into `src/components/game/`** (and removed 43 now-unused imports
  from `GameInstance.tsx`):
  - `useSeaEnvironment.ts` (516 lines): bubbles/splashes, `revertMermanOnSurface`, `handlePostActionAir`, dolphin
    shuttle animation loop, school-fish spawner, lanternfish light sync, and roaming boat spawner.
  - `useSeaActions.ts` (948 lines): `spookFishById`, `handleConfirmOutOfAir`, `handleResolveFishingCatch`,
    `handleFlushKelp`, air-refill interval, `handleCatchRiverFish`, `handleCatchSchoolFish`, `handleBoatTrade`,
    `triggerAirPocketBlocked`, `handleStrongroomChestClick`, and `handleSwimToSurface`.
  - `useNinjaGardenRuntime.ts` (1,139 lines): non-blocking stepper, ambient effects (dark adaptation, critter
    hops, storm lightning), lantern/gong/stealth/critter handlers, Moon Gate portal handlers + keyboard
    shortcuts, `isNinjaNightVision`, and `memoizedNinjaGardenProps`.
- **Measurements:**
  - `src/components/GameInstance.tsx`: **5,489 → 3,834 lines** (−1,655 lines in 7b; **−3,402** from 7,236).
  - Ratchet: unchanged (`GameInstance.tsx` **0**; total outside `src/levels/`: **116**).
  - `npm run typecheck`: clean (0 errors).
  - `npm test`: **40/40 files, 434/434 passed** in **8.53 s** (under the 9 s budget).
  - `npm run test:full -- --maxWorkers=4`: **63/63 files, 593/593 passed** in **61.54 s**.
  - `npm run test:e2e`: **PASSED** (0 errors).
  - No logic/generator/solver code changed, so `level-check` was not rerun.
- **Next:** Phase 7c (extract `useEntityInteraction`, `useWorldNavigation`, `useGamePersistence`, and `GameWorldHud`
  to bring `GameInstance.tsx` under 1,500 lines, plus clear `level.id` branches from remaining components).

### 2026-12-21: Phase 7c (Thin View slice 3: `GameInstance.tsx` under 1,500 lines)
- **Extracted 6 cohesive modules into `src/components/game/`:**
  - `useHeroMovement.ts` (167 lines): `navigateTo` + `walkWaypointsStepByStep`.
  - `useGamePersistence.ts` (574 lines): `restoreSavedGame`/`hydrateViewEntry`/`serializeViewEntry`, `saveHistory`,
    `handleUndo`, `resetGameState`, `triggerInventoryFullAlert`, `triggerSqueezeFeedback`, autosave/clear effects,
    export/import, and `handleReplay`.
  - `usePuzzleLifecycle.ts` (325 lines): `isClamEntity`, puzzle init/async generation/save-hydration effect, and
    digger-bury effect.
  - `useWorldNavigation.ts` (716 lines): camp chest/drop/pickup/goToCamp handlers, `handleCellClick`,
    `toggleInventoryType`, `getCustomEntityMovement`, and `handleLightBrazier`.
  - `useEntityInteraction.ts` (1,012 lines): `handleInteract` + `handleInteractStable` event player.
  - `GameWorldShell.tsx` (877 lines): `generationFailed`/`!puzzle` views, camera/visual position calculations, and
    the full JSX shell (`WorldViewport`, overlays, modals, `InventoryBar`, `GameMenu`).
- **Measurements:**
  - `src/components/GameInstance.tsx`: **3,834 → 933 lines** (−2,901 lines in 7c; **−6,303** from 7,236; **< 1,500 target met**).
  - Ratchet: unchanged (`GameInstance.tsx` **0**; total outside `src/levels/`: **116**).
  - `npm run typecheck`: clean (0 errors).
  - `npm test`: **40/40 files, 434/434 passed** in **7.99 s** (under the 9 s budget).
  - `npm run test:full -- --maxWorkers=4`: **63/63 files, 593/593 passed** in **58.96 s**.
  - `npm run test:e2e`: **PASSED** (0 errors).
- **Next:** Phase 7d (eliminate all 116 remaining `level.id` branches outside `src/levels/`).

### 2026-12-21: Phase 7d (Thin View slice 4: 0 `level.id` branches outside `src/levels/` — Phase 7 complete)
- **Eliminated all 116 remaining `level.id ===`/`!==` branches outside `src/levels/` (116 → 0):**
  - `src/logic/` (23 → 0, cycle-free): added `campArrivalMaxY` (`underwater/definition.ts`) for `campChest.ts`,
    `useRiverCrossingChain` (`home_village/definition.ts`) for `generator.ts`, `inferZone` (`underwater`,
    `shipwreck`, `home_village` `definition.ts`) for `navigation.ts`, and pure cycle-free
    `src/levels/sea_shared/profiles.ts` (`getSeaProfile`) for `underwater.ts`.
  - Small UI components (18 → 0): `AirIndicator.tsx`, `OutOfAirModal.tsx`, `Hero.tsx`, and `InventoryBar.tsx` now
    read `getLevelRules(level.id).sea`.
  - `WorldViewport.tsx` (29 → 0): extended `SeaViewConfig` (`hullLighting`, `filterExtraLights`,
    `hullDarknessPolygon`, `alwaysLitPolygons`, `syncViewportDurationToHero`, `octopusShowsGuardedReward`),
    `CaveConfig` (`visibilityBottomExtension`, `skipZoneFog`), and `LevelRules` (`defaultRiverFishY`,
    `entityView`); attached `WaterOverlayComponent` (`underwater`, `shipwreck`, `shipwreck_v2`) and
    `ForegroundOverlayComponent` (`waterfall_cove`) in each level's `index.ts`.
  - `GameEntity.tsx` (46 → 0): added `src/levels/sea_shared/renderEntityShared.tsx`,
    `src/levels/sea_shared/renderShipwreckEntity.tsx`, and per-level `renderEntity.tsx` modules for `underwater`,
    `ninja_garden`, `home_village`, `waterfall_cove`, `sweet_alien_planet`, and `underground` (attached in
    `index.ts` only, keeping `definition.ts` React-free); added `src/levels/sweet_alien_planet/rules.ts`
    (registered in `rulesRegistry.ts`).
- **Ratchet tightened:** `tests/level_id_ratchet.test.js` now enforces `BASELINE = {}` and lists all 9 levels in
  `MIGRATED_LEVEL_IDS`.
- **Measurements:**
  - `src/components/GameInstance.tsx`: **933 lines** (down from 7,236; **< 1,500 target met**).
  - `grep -rnE '\blevel\??\.id\s*[!=]==' src/ --exclude-dir=levels`: **0 matches**.
  - `npm run typecheck`: clean (0 errors).
  - `npm test`: **40/40 files, 434/434 passed** in **8.39 s** (under the 9 s budget).
  - `npm run level-check`: zero regressions across all 32 rows (matches Phase 6 counts identically;
    `underground / expert` rejected remains `0`, down from `1` in the original baseline; `waterfall_cove` step count
    `2/2/2`).
  - `npm run test:full -- --maxWorkers=4`: **62/63 files, 592/593 passed** (59.62 s); the sole parallel-load
    timeout (`tests/generator_fuzz.full.test.js:56`, 15 s cap under 4 workers) passed solo (**3/3 in 13.64 s**,
    15-seed invariant check **7.38 s**).
  - `npm run test:e2e`: **PASSED** (0 errors).
- **Next:** Phase 8 (Test tiering on the new seams: node-only fast `npm test` with no happy-dom).

### 2026-12-21: Review of Phases 5–7 (4 bugs fixed)
- **How:** read the diffs, and compared the code before and after each phase. Puzzles: every level × preset, several
  seeds, before Phase 6 against now. Rendered HTML of `GameInstance`: 8 levels × 4 states at 0/1/12/30 s with a fake
  clock and seeded randomness, before Phase 5, before Phase 6 and now.
- **Fixed, each with a test unless noted:**
  - Under the Sea boats spawned non-stop (36 in 20 s instead of 4), from Phase 7b. `inventoryRef` and `liveDefeated`
    were new on every render but listed as effect dependencies, so each render restarted the boat spawner. They are
    now stable (`tests/roaming_boats.full.test.jsx`).
  - The solver's difficulty metrics drifted in Phase 6: the greedy simulation kept hitting opened rocks, and rocks
    whose default gem does not fit the bag no longer counted as a choice. Deep Cave Easy reported 2 greedy traps
    instead of 0. Checked with the puzzle comparison; there is no dedicated test.
  - A puzzle that failed `certifyPuzzle` crashed the game. It now shows the generation-failed screen
    (`tests/generation_failed.full.test.jsx`).
  - `legalActions` left out crates and mounds while the bag is full, although `step` opens them and drops the loot on
    the floor (`tests/engine_legal_actions.full.test.js`, the random-legal-action property test from §4).
- **After the fixes:** rendered HTML is identical in 225 of 225 records across all three versions (Sweet Alien Planet
  is not covered; its two engines were reviewed by reading). Puzzles are identical except:
  - `waterfall_cove` counts one step fewer (known since Phase 6).
  - `ninja_garden / hard`: 1 of 40 seeds lists the same solution steps in another order.
  - `underground / expert`: 3 of 16 seeds give a different puzzle. The old solver ran out of its 25,000-state budget
    on a candidate that the new one solves. Kept: only `deep_cave` saves regenerate from the seed, and those match.
- **Not a bug, but worth knowing:** the ratchet test only sees `level.id ===`. Comparisons on a plain `levelId` remain
  outside `src/levels/`, in `GameMenu.tsx`, `DifficultyControls.tsx`, `levelSettings.ts` and `engine/replay.ts`.
- **Measurements:** `npm test` 434 passed, 8.3 s. `test:full` 604 passed, run in two parts (the generator fuzz and
  Level Checker files separately from the rest). `typecheck` and `test:e2e` clean. `level-check`: every count
  identical to the previous report.
- **Next:** Phase 8.

### 2026-12-21: Phase 8 (Test tiering on the new seams) done
- **`npm test` is now `vitest run --project logic --exclude '**/*.full.test.*'`**: the Node project only, so a `.jsx`
  test cannot end up in it. The list of 12 excluded files is gone; the file name alone decides the tier.
- **Every `.test.jsx` is now `*.full.test.jsx`.** The two slow Node files that were excluded by name became
  `deep_cave_generator.full.test.js` and `underground_upgrade.full.test.js`.
- **Logic tests that lived in `.jsx` files stay in the fast tier.** Seven files were split: `camp_chest`, `zoom`,
  `sweet_alien_planet`, `deep_cave_geometry`, `isotropic_engine`, `shipwreck_perf` and `shipwreck_v2`. The three zoom
  tests are new to the fast tier.
- **Left in the full tier:** the logic tests inside `save_and_autosave`, `shipwreck`, `underground_movement`,
  `underwater_mechanics` and `deep_cave_ui`. They were not in `npm test` before either.
- **Consequence:** `npm test` no longer renders anything, so View changes also need `npx vitest run --project ui`.
  `AGENTS.md` says so.
- **Measurements:** `npm test` 8.34 s → **3.95 s** (4.5 s wall; 434 → 400 tests). `test:full` still has 604 tests, all
  passing (run in two parts, as above). `typecheck` clean. No code under `src/` changed.
- **Next:** Level Checker v1 (§5.5). The sea difficulty ladder (§6.3) waits for a decision.

### 2026-12-22: Level Checker v1 (constraint registry and built-in diagnostics) done
- **Built:** `src/logic/constraints.ts` (nine constraints with their exemptions), `src/logic/generationDiagnostics.ts`
  (the counters behind `diagnostics.generation`) and `tests/levelCheck/` (sweep and report). The checker no longer mocks
  the solver, and now covers Sweet Alien Planet too. See §5.2.
- **Design notes:**
  - `check` takes one context object instead of `(puzzle, level)`, so the requested settings and a single engine replay
    are shared between constraints.
  - The counters use one ambient collector instead of a parameter through every solver and repair call. Generation is
    synchronous, so runs cannot mix.
- **Puzzles did not change:** 408 puzzles (every level × preset, 12 seeds, 6 for Underground) are byte-identical before
  and after, apart from the new `diagnostics.generation`.
- **Counts did not change:** steps, regenerations, solver calls and rejections match the previous report on all 32 rows.
- **New findings, logged in §5.4 and not fixed:** the defused coin trap in Under the Sea Hard and Expert, overlapping
  items in Underground, and two tight fixed spots in Home Village Easy. `reachability`, `solvable`, `valid_trades`,
  `wall_margin`, `required_items_obtainable` and `mandatory_entities_used` have no violations in any level.
- **Flaky test:** the first test in `underground_ui.full.test.jsx` needs about 3 s alone but about 10 s in the full run,
  so it sometimes hit the 10 s limit (on the previous commit too). Its limit is now 20 s.
- **Next:** Level Checker v2 (difficulty metrics; its ladder assertions wait for §6.3), or the open findings in §5.4.

### 2026-12-22: Decisions, Level Checker ratchet, Underground built without retries (work queue 1–2)
- **Decisions** recorded in §5.4, §6.3 and the new work queue (§7).
- **Ratchet:** `tests/levelCheck/ratchet.ts` and one baseline file per level. The caves are swept in
  `tests/level_check_caves.full.test.js`, so they run in parallel with the other levels.
- **Free items in Underground:** `placeCaveItem` puts each crate and mushroom near its map node, else anywhere open in its
  zone, else in a zone the hero crosses earlier, always at least 34 units from a creature in the same zone that wants it.
- **Why short Underground puzzles failed** (5 steps or fewer):
  - The trader that feeds a deeper trader could land in the other wing, which costs 2 pickaxes nobody had planned for.
    Every right-wing layout was unsolvable, so Easy always sent the player through the left wing.
  - At 4 steps the plan came out 2 steps too long.
  - One of the two mushrooms lay behind a gate the player could not open yet.
  - A gem in the second rock filled the backpack (4 kinds) before the mushrooms could be picked up. It is now in the third.
- **Measurements:** 222 Underground puzzles over 9 settings (steps 3–11): all built at the first attempt, 0 rejected solves,
  0 violations. Generation time per puzzle is unchanged. Before, Easy threw candidates away on about half the seeds.
- **Players will notice:** Easy now uses both wings. Underground puzzles differ from before for the same seed; saves store
  the whole puzzle, so they are unaffected. Deep Cave's generator is unchanged.
- **Checks:** `npm test` 409 passed, 5.7 s. `typecheck` and `test:e2e` clean. Full suite: 622 of 624 passed with the two
  projects running side by side (7 workers on 8 cores); the other two (`generator_fuzz`, `ninja_garden_ui`) timed out under
  that load and pass on their own in 5.3 s and 1.9 s.
- **Next:** work queue 3 (Under the Sea coin trap).

### 2026-12-22: Under the Sea trap, and four levels built without retries (work queue 3–4)
- **Coin trap** (Under the Sea Hard and Expert): works as designed again. Until now its trader gave a free doubloon, which
  on Expert also made up for the coin that the greedy-bundle trap costs. Saved games keep the trades they were saved with.
- **Buried mounds:** the trap trader now wants doubloons too, so the mounds must keep away from it as well. See §5.4.
- **Ninja Garden**, three causes of thrown-away candidates:
  - Some Expert recipes charged for a floor item that did not exist, because the last token was spent before a trade that
    multiplies tokens, or because a stone was to be traded for itself. These were the solver rejections.
  - A hiding spot could have no room for a meditation mat close by. Such spots are no longer picked.
  - Greedy play could win, so there was no trap. Two traders now exchange their trades until greedy play gets stuck
    (`putTrapInGreedyPath`).
- **Measurements** (1000 seeds per preset for the two sea levels, 500 for Ninja Garden): one attempt and one solve per puzzle,
  0 regenerations, 0 rejected solves, 0 violations, on every preset of Ship Wreck v2 and Ninja Garden and on Hard and Expert
  of Under the Sea. Before, 24 puzzles took 66 attempts on Ninja Garden Normal and 55 on Expert. The baselines of Home
  Village, Ninja Garden and Ship Wreck v2 are lowered to zero.
- **Players will notice:** Under the Sea Hard and Expert are a little harder. For the same seed, some puzzles differ from
  before in Under the Sea, Ship Wreck v2 and Ninja Garden. Unchanged (24 seeds per preset): Home Village Normal to Expert,
  Under the Sea Easy and Normal, Ship Wreck v2 Easy and Expert, and all of Ship Wreck.
- **Tests:** new `tests/constructive_generation.test.js`. `npm test` 424 passed, 5.1 s. `typecheck` and `test:e2e`
  clean. Full suite: 637 of 639 passed with the two projects side by side; the other two (`generator_fuzz`,
  `save_and_autosave`) timed out under that load and pass on their own.
- **Next:** work queue 5 (Level Checker v2 difficulty metrics).

### 2026-12-22: Level Checker v2 difficulty metrics (work queue 5)
- **Built:** `src/logic/difficultyMetrics.ts` and two report sections, "Difficulty" and "Where the ladder does not rise"
  (§5.2). Not part of the ratchet: `test:full` does not measure difficulty.
- **Bug found and fixed in the solver:** a search started in the middle of a game forgot the stones already placed in the
  Moon Gate, so it called winning positions lost. `SolverOptions.initialLevelState` now carries them over. No generator
  depended on it. The metrics throw if the search ever calls the solution's own trade a dead end.
- **Sea levels**, averages over 12 seeds, for the ladder (§6.3):

  | Level / preset | Steps | Decision points | Trades on offer | Dead ends | Traps | Items in flight |
  |---|---|---|---|---|---|---|
  | underwater easy | 7.0 | 6.0 | 6.0 | 0.0 | 0.0 | 1.0 |
  | underwater normal | 9.0 | 8.0 | 3.8 | 1.0 | 1.0 | 1.0 |
  | underwater hard | 9.0 | 8.0 | 3.9 | 1.0 | 1.0 | 2.0 |
  | underwater expert | 11.0 | 10.0 | 3.9 | 0.0 | 0.0 | 4.0 |
  | shipwreck easy | 5.0 | 3.5 | 2.6 | 1.9 | 0.8 | 2.0 |
  | shipwreck normal | 7.0 | 4.8 | 3.8 | 9.1 | 3.4 | 3.7 |
  | shipwreck hard | 8.0 | 6.1 | 4.3 | 11.7 | 3.9 | 3.2 |
  | shipwreck expert | 8.9 | 7.6 | 5.0 | 12.8 | 2.9 | 3.6 |
  | shipwreck_v2 easy | 5.0 | 3.1 | 2.3 | 1.1 | 0.6 | 2.0 |
  | shipwreck_v2 normal | 7.0 | 5.8 | 3.6 | 3.5 | 1.3 | 4.0 |
  | shipwreck_v2 hard | 7.0 | 6.0 | 3.5 | 5.0 | 2.0 | 4.0 |
  | shipwreck_v2 expert | 9.0 | 7.6 | 3.9 | 4.9 | 1.6 | 3.6 |

- **For the ladder:** steps and decision points order the presets best. They tie only between Normal and Hard: both in
  Under the Sea, steps in Ship Wreck v2. Trades on offer and traps do not follow the presets today. New findings in §5.4.
- **Puzzles did not change:** every level and preset, 6 seeds each (2 for the caves), is byte-identical to the previous commit.
- **Checks:** `npm test` 434 passed, 4.7 s. `typecheck` and `test:e2e` clean. Full suite, both projects side by side: 648 of
  649 passed; `generator_fuzz` timed out under that load and passes on its own.
- **Next:** work queue 6 (sea difficulty ladder). The new findings in §5.4 are documented only and not handled for now, so Under
  the Sea Expert keeps its traps as they are.

### 2026-12-22: No level id checks outside the level modules (work queue 8)
- **Built:** see "As built in work queue 8" in §2.4. `DifficultyControls.tsx` went from 705 to about 310 lines: one editor
  driven by each level's settings instead of six copies.
- **Behaviour did not change:** the settings functions, the settings editor (every preset and knob clicked, both languages),
  the menu and the campaign's settings are identical before and after for every level. One exception: starting Waterfall
  Rapids from the menu now clamps its settings like the other levels do. The menu never offers a value outside the limits.
- **Left as it is:** the campaign's own story rules compare campaign *node* ids (which waterfall exit leads where).
- **Not a bug, but worth knowing:** Waterfall Rapids shows no difficulty badge or chips in the menu. It never did. Giving
  its settings a `diggerIcon` would add them.
- **Checks:** `npm test` 435 passed, 5.2 s. `typecheck`, `level-check` and `test:e2e` clean. Full suite: all pass, but
  several UI tests and `generator_fuzz` time out when everything runs at once, on the previous commit too. The UI tests
  pass with `--testTimeout=60000`; `generator_fuzz` has its own limit and passes alone.

### 2026-12-22: One clock (work queue 7)
- **Built:** see "As built in work queue 7" in §2.3. `GameInstance.tsx` and `components/game/` went from 9,255 to 8,715 lines.
  `GameInstance.tsx` itself went from 936 to 959: it now derives what the hooks used to keep.
- **Small differences for the player:**
  - The first boat still comes after 0.4 s. Later ones come 6.5 s apart counted from it, so 0.4 s later than before. What they
    offer now follows the puzzle's seed instead of `Math.random`. A boat that sails off while the hero swims to it still gives its deal.
  - Air is paid for the spot where the hero lands. A save made while the gauge is still filling stores the full value.
  - A waiting dolphin leaves when the hero arrives somewhere else to interact, not when they set out.
  - Ninjas' peeking starts from the moment the level opens, not from the time of day.
  - A gong still cooling down when the hero arrives counts only as a walk.
- **Removed:** the View's light-sweep handler, which nothing called. The engine's `triggerSweep` stays.
- **Test changed:** the "second tap cut short" garden test jumped the time by 20 s. Eyes now adapt on that same clock, so it
  jumps by 3 s.
- **Checks:** `npm test` 445 passed, 5.0 s. UI tests 166/166 and the slow logic tests 55/55 (`generator_fuzz` run on its own).
  `typecheck` and `test:e2e` clean. `level-check` gives the same report as before, apart from generation times. In headless
  Chrome over 20 s, before and after: Under the Sea 57 and 56 fps, Ninja Garden 60 and 60 fps, no page errors.
- **Next:** work queue 6 (sea difficulty ladder).

### 2026-12-22: Sea difficulty ladder (work queue 6)
- **Built:** the tier tables and shapes in §6, the clam mapping of the wrecks, the puzzle choice in the Under the Sea
  settings, and the ladder test. Tests: `sea_tiers.test.js` (fast), `sea_ladder.full.test.js` (about 13 s).
- **Expert did not change.** Moving the generators onto the tables left all 822 compared puzzles (every steps and clam
  setting, 40 seeds per preset) byte-identical, before any shape was added. After adding them, Expert is still identical on
  40 seeds per level. One stored value differs: Ship Wreck v2 now saves the clam setting as asked (6) instead of the clam count (3).
- **Changes for the player:** Easy, Normal and Hard have new puzzles. Normal wrecks have 1 clam instead of 2, Hard wrecks 2
  instead of 3. Saved games keep their puzzle. An old seed can give a different puzzle on these three presets.
- **Under the Sea Normal got a little easier to read:** its new shapes offer fewer trades at a time (table).
- **Measured** (averages over 12 seeds, before → after):

  | Level / preset | Steps | Decision points | Dead ends | Traps | Items in flight |
  |---|---|---|---|---|---|
  | underwater easy | 7.0 | 6.0 | 0.0 | 0.0 | 1.0 |
  | underwater normal | 9.0 | 8.0 → 6.6 | 1.0 | 1.0 | 1.0 → 1.6 |
  | underwater hard | 9.0 | 8.0 | 1.0 → 1.8 | 1.0 → 1.4 | 2.0 |
  | shipwreck easy | 5.0 | 3.5 → 3.3 | 1.9 → 0.9 | 0.8 → 0.6 | 2.0 → 1.4 |
  | shipwreck normal | 7.0 | 4.8 → 5.4 | 9.1 → 8.6 | 3.4 → 3.0 | 3.7 → 3.5 |
  | shipwreck hard | 8.0 | 6.1 | 11.7 → 11.1 | 3.9 → 3.5 | 3.2 → 3.4 |
  | shipwreck_v2 easy | 5.0 | 3.1 | 1.1 → 0.8 | 0.6 → 0.5 | 2.0 → 2.1 |
  | shipwreck_v2 normal | 7.0 | 5.8 | 3.5 → 3.8 | 1.3 → 1.4 | 4.0 |
  | shipwreck_v2 hard | 7.0 | 6.0 | 5.0 → 6.2 | 2.0 | 4.0 → 3.0 |

- **Generation:** one attempt per puzzle, no regenerations and no violations, also over 1,512 puzzles with every custom
  setting. The baselines did not change.
- **Checks:** `npm test` 453 passed, 4.6 s. UI tests 166/166, slow logic tests 55/55, `generator_fuzz` 3/3 (it pinned the old
  clam counts). `typecheck`, `level-check` and `test:e2e` clean.
- **Next:** the work queue is empty; see "Left over" in §7.

### 2026-12-22: The leftovers: sea traps, a longer Hard, Home Village traps
- **Built:** the fixes ticked in §5.4. The ladder test is now `difficulty_ladder.full.test.js`; it covers Home Village too and
  no longer lets Normal and Hard tie in Under the Sea.
- **Expert changed on purpose** in two places: the bundle in Under the Sea pays 4 instead of 6, and the spare salvage in Ship
  Wreck v2 is never a kelp. The winning routes are the same.
- **Home Village:** Easy is byte-identical (60 seeds). Retries are gone too (Hard needed up to 6 candidates per puzzle). They came
  from a toll trader that did not fit in the step budget, and from traders who gave a fish, which the hero can simply catch.
- **Measured** (averages over 12 seeds, before → after):

  | Level / preset | Steps | Decision points | Dead ends | Traps |
  |---|---|---|---|---|
  | underwater hard | 9.0 → 10.0 | 8.0 → 8.4 | 1.8 → 2.8 | 1.4 → 2.0 |
  | underwater expert | 11.0 | 10.0 | 0.0 (3.0 with both relics in hand) | 0.0 (1.0) |
  | shipwreck_v2 expert | 9.0 | 7.6 → 8.0 | 4.9 → 7.0 | 1.6 → 2.0 |

  Home Village (16 seeds): traps on Normal 2.4 → 2.0, Hard 3.3 → 3.0, Expert 1.4 → 4.0, now the same on every seed.
- **Checks:** `npm test` 459 passed. UI tests 166/166, slow logic tests 56/56, `generator_fuzz` 3/3. `typecheck` and `test:e2e`
  clean. `level-check` on the three changed levels: one attempt per puzzle, no violations. The same holds for every custom
  setting (Home Village's now start at 7 steps, §5.4).
- **Next:** a design for `waterfall_cove`.

### 2026-12-22: No rules in React, and tests that keep it so
- **Why:** a review found that "the migration is complete" was not true. Fish were spawned, startled and caught in hooks with
  `Math.random()` and `Date.now()`; the strongroom chest counted its own clicks; "Show Solution" simulated the whole game by
  itself; and the View copied state into the engine before every step.
- **Built:** see "As built after the queue" in §2.3. Not touched: `WaterfallRapidsMiniGame.tsx`.
- **Guardrails** (§4, `AGENTS.md`): `architecture.test.js`, `level_contract.test.js`, `ui_engine_parity.full.test.jsx`, the
  parity check in six existing UI suites, and a pre-push hook with `typecheck` and `npm test`.
- **What plays differently:** fish come from the puzzle's seed and pause with the game clock. The first ones appear 50 ms
  after the level opens.
- **Parity covers** every level with Show Solution, and seven by clicking. Ninja Garden is won by hand in its own suite. Under
  the Sea has no whole game by clicks: fish, kelp and boats are tested one by one.
- **Checks:** `npm test` 554 passed, 5.6 s. UI tests 186/186, slow logic tests 82/82, `generator_fuzz` 3/3. `typecheck`,
  `test:e2e` and `level-check` clean; the baselines did not change.
- **Next:** a design for `waterfall_cove`. Its rapids then get an engine file, and the last exception goes.
