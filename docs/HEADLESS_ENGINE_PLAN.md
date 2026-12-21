# Headless Game Engine Plan

> **Purpose**: Move the game's rules out of React into a deterministic, serializable, headless engine
> (Model) that the UI (View) only renders and animates. One rule implementation then serves the game,
> the solver, the generators, the Level Checker and the tests.
>
> **Status**: Phase 0 (safety net: scenarios, fixture replays, `level.id` ratchet) done; Phase 1 next.
> Level Checker v0 is live (`npm run level-check`). See the **Progress log** at the end for the latest state.

**To start a session:** `Read docs/HEADLESS_ENGINE_PLAN.md and do the next phase.`

---

## 0. How to work on this plan (read first, every session)

### 0.1 Session protocol
1. **Read this whole document**, then the **Progress log** (end of file) to see where the last session stopped.
2. **Pick the work**: the first phase in §3 with unchecked boxes, unless the log says a phase is in progress.
   Phases run in order; never start a phase before the previous one meets its exit criteria.
   §5.5 (Level Checker roadmap) and §6.3 (sea difficulty ladder) are separate tracks: do them only when the
   user asks for them by name. §6.3 needs the user's decision first.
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
- **Every session ends green**: `npm test` (under 9 s), `npm run test:full`, `npm run typecheck`, and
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
- **Undo** = a stack of previous `GameState`s (structural sharing keeps it cheap). Replaces `historyStack`.
- **Save/Load** = serialize `GameState` (+ version/migration). `SavePayload` becomes a thin wrapper.
- **Replays** = `seed + settings + Action[]`, enough to reproduce any bug report exactly.

### 2.2 Events, not setters
The engine returns facts; the View decides how they look:

`HeroMoved{path, durationHint}` · `ItemsConsumed{entityId, items}` · `ItemsGranted{entityId, item, count}` ·
`EntityDefeated{entityId}` · `ZoneUnlocked{zone}` · `RockSegmentBroken{entityId, index}` ·
`AirChanged{from, to}` · `HeroTransformed{form}` · `TradeRejected{reason}` · `Victory` · `Defeat{reason}` · level-specific events.

An `EventPlayer` in the View maps events to existing animations (`flyingItem`, `breakingRockIds`, cinematics…).
Input is locked while events play, which replaces today's guards (`isAnimatingLoot`, `isDemonstrating`,
`isCutsceneActive`… in the first line of `handleInteract`).

### 2.3 Movement and time
- **Movement** stays geometric but pure: the engine validates reachability with `pathfinding.ts` and
  moves the hero instantly in state; `HeroMoved` carries the path for the View to animate.
  Movement costs (air, weight slowdown) are charged by rules, not by animation timers.
- **Time** (air depletion, circling mermaids, roaming boats, ninja glints, dolphin) moves to `tick()`
  with simulated time. The View calls `tick` from `requestAnimationFrame`; tests and the solver call it
  directly. Rules that depend on "where is the boat now" become deterministic functions of `clockMs`.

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
Shared mechanics are modules too, composed per level (`sea_shared` → air + transformation + boats;
`cave_shared` → rocks, segments, pickaxes, braziers). Each `level.id` branch in `GameInstance` is moved
into the module that owns it; the count of `level.id ===` outside `src/levels/*/rules.ts` is the
migration progress metric.

### 2.5 Solver on the engine
- The solver searches `legalActions` + `step` (geometry-free "abstract mode": movement as zone/reachability
  checks, no animation). Existing solver heuristics become **move ordering** and **state canonicalization**,
  not separate rules.
- Every solution the generator ships must **replay** in the full engine to `status: 'won'`, including air,
  so certification and gameplay can no longer drift.
- Performance guardrails: hashed canonical states, per-level macro-actions (e.g. "complete fishing trip"),
  and a budget per call. Underground's solver cost (0.4–1.4 s per 7-step puzzle today) is the benchmark.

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
- [ ] `src/engine/` with `GameState`, `Action`, `step`, `EngineEvent`, core rules built on `rules.ts`
      (`evaluateEntityTrade`, `canFitInInventory`, `computeUnlockedZones`).
- [ ] `useGameEngine()` hook: holds `GameState`, dispatches actions, feeds events to an `EventPlayer`.
- [ ] Route plain trades and gatekeepers in `handleInteract` through `step` (home_village, waterfall_cove first).
- Exit: generic trade/gatekeeper logic no longer in `GameInstance`; scenarios pass on the engine.

### Phase 2: Inventory, camp chest, undo, save
- [ ] Camp chest store/take/drop, inventory-full rejection, `goToCamp` as engine actions.
- [ ] Undo as a `GameState` stack; save/load via `GameState` (with a migration from today's `SavePayload`).
- Exit: `historyStack`, `campItems`, `inventory`, `defeated`, `unlockedZones` setters gone from `GameInstance`.

### Phase 3: Caves (underground, deep_cave)
- [ ] `cave_shared` rules module: rocks, rock segments, pickaxes, crates, braziers, chasms, peeking.
- [ ] Reachability and visibility queries as pure engine selectors (View still renders the light/shadow).
- Exit: no cave `level.id` branches in `GameInstance`.

### Phase 4: Sea levels (underwater, shipwreck, shipwreck_v2)
- [ ] `sea_shared` module: air (as rules + `tick`), transformation, dolphin shuttle, roaming boats,
      fishing, kelp, sand mounds, air pockets.
- [ ] Solver and engine share the air model: **verify every certified sea puzzle is winnable under air**.
- Exit: no sea `level.id` branches; the sea solver replays to victory in the engine.

### Phase 5: Ninja Garden and other time-heavy levels
- [ ] Ninja hiding/glints/adaptation, portal sections, critters, gong/brazier sweeps as module state + `tick`.
- [ ] Sweet Alien Planet mini-games as their own small engines (they are already mostly separate logic).

### Phase 6: One rule implementation
- [ ] Solver rebuilt on `legalActions`/`step` with the abstractions from §2.5; delete duplicated rule code.
- [ ] Generators keep their constructive builders but certify via the engine-backed solver.
- Exit: `solver.ts` contains search only; every shipped solution replays to victory.

### Phase 7: Thin View
- [ ] Split `GameInstance` into `useGameEngine`, `EventPlayer`, input mapping, and per-level view components.
- Exit: `GameInstance.tsx` < 1,500 lines; zero `level.id ===` outside level folders.

### Phase 8: Test tiering on the new seams
- [ ] `npm test` = engine, logic, scenario and replay tests only (node environment, no happy-dom).
- [ ] Everything that mounts React moves to `*.full.test.jsx` or the E2E smoke suite.
- Exit: `npm test` well under the 9 s budget with no GUI.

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

### 5.2 v0 (shipped): `tests/level_check.full.test.js`
- `npm run level-check` sweeps every level × difficulty preset × N seeds, calling the generator exactly as
  the app does, and writes `level-check-report.md` (gitignored).
  Options: `LEVEL_CHECK_SEEDS` (default 24), `LEVEL_CHECK_CAVE_SEEDS` (default 6), `LEVEL_CHECK_LEVELS=a,b`.
- Per row: actual steps (min/median/max) vs knob, null puzzles, **anti-silliness regenerations**
  (whole-puzzle retries by `generateLevelPuzzle`), **solver calls / rejected solves** (internal retries
  inside level generators), first-pass vs final constraint violations, invalid trades, timings.
- "Constraint contradictions" section: violating pairs aggregated by item and coordinates.
- `npm run test:full` runs a quick mode (12 seeds) that **asserts** zero nulls, zero invalid trades,
  zero silly puzzles and zero solver rejections for `underwater` and `shipwreck`.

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
- [ ] **Under the Sea residual (4/1000 Hard+Expert puzzles, 1 retry each)**: a doubloon-buying crab on the
      mound band that role swaps can't relieve (most likely a crab holding a *trap* role, which may only move
      to another crab). Fix by keeping doubloon-buying slots off the mound band at slot-selection time.
- [ ] **shipwreck_v2**: no silly puzzles left, but the generator's solver **rejects** 42 (normal), 27 (hard),
      11 (expert) candidates per 24 puzzles, and the wrapper still regenerates (9/24 normal). Its constraint
      should be built in, not searched for.
- [ ] **waterfall_cove**: every preset yields **3 steps** (knob 4–9), 48–96 solver calls per puzzle, and
      2–5/24 regenerations. The knob has no effect on puzzle length; check whether that's intended.
- [ ] **Caves vs. the anti-silliness rule**: **every** underground puzzle and 1/3 of deep_cave puzzles ship
      with a free pickaxe/mushroom next to its consumer. `generateLevelPuzzle` deliberately skips retries for
      caves ("pickaxe crates near rock gatekeepers"). The rule contradicts the cave design: **decide**
      whether caves are exempt (make it explicit) or the rule is enforced constructively.
- [ ] **Exemption inconsistency**: Easy is exempt from anti-silliness when settings carry `presetId` /
      `difficulty` (ninja) or `targetSteps <= 4` (sea); Underground settings use `id`, so Underground Easy
      is *not* exempt.
- [ ] **Underground** `generateLevelPuzzle(underground, 4, 1, seed)` returns `null` for every seed tried.
- [ ] **ninja_garden expert**: 6 solver rejections per 24 puzzles.

### 5.5 Roadmap
- **v1: constraint registry and built-in diagnostics**
  - [ ] Constraints as data: `{ id, description, appliesTo(level, settings), check(puzzle, level) → Violation[] }`
        (free-item separation, valid trades, entity spacing/wall margin, reachability, solvable, step band,
        every required item obtainable, no unused mandatory entity). Exemptions declared per constraint, not
        scattered in generators.
  - [ ] Generators report `diagnostics.generation = { attempts, solverCalls, rejectedSolves, wrapperRetries, repairs[] }`
        instead of the checker mocking the solver.
  - [ ] Report: per-constraint first-pass violation rates; recurring-coordinate detection flags map-data contradictions.
- **v2: engine-backed (after Phase 4/6)**
  - [ ] Replay validation: every generated solution replays in the engine to victory (air included).
  - [ ] Difficulty metrics from search: decision points, dead ends / trap branches, branching factor, items in flight.
  - [ ] **Ladder assertions**: per level, presets must be strictly ordered on the agreed metrics (§6).
- **v3: ratchet in CI**
  - [ ] Commit a baseline JSON; `test:full` fails if regenerations, rejections or violations increase for any
        level × preset. Lower the baseline as levels are fixed, toward all zeros.

---

## 6. Sea levels: difficulty ladder anchored on Expert

Expert is play-tested and considered good; the other tiers should be **Expert minus named features**, with
knobs that mean the same thing on every sea level. Today:

### 6.1 Under the Sea (`underwater/generator.ts`)
The `steps` knob is a **tier selector**, not a length: ≤4 Easy, 5–6 Normal, 7 Hard, ≥8 Expert
(Custom values 3≡4 and 5≡6 produce identical puzzles). `diggers` = clam count (0/2/4/6), honoured.

| Tier | Steps (all seeds) | Act 1: mermaids want | Act 2: 8-doubloon economy | Traps |
|---|---|---|---|---|
| Easy | 7 | 3 single trinkets | 4 direct coin trades (13 visible coins) | 1 decoy |
| Normal | 9 | 3 single trinkets (one per boat tier) | 1 two-hop relic chain + 2 direct | competing-offer decoy |
| Hard | 9 | 2 trinkets + a relic (cross-act) | 1 coin-investment chain (3 → relic → 6) | competing relic + coin burn |
| **Expert** | **11** | 2 trinkets + [trinket **and** relic] | 2 investment chains | greedy-bundle + false-profit |

The tiers already form a feature-subtraction ladder. Issues: Normal and Hard have the same length (they
differ in traps only); every puzzle in a tier has the same trade-graph shape (variety is item identity
and placement only); the Custom steps knob is misleading.

### 6.2 Ship Wreck (`shipwreck/generator.ts`)
`steps` selects 5 structures (4, 5, 6, 7, ≥8) giving 5/7/8/9 steps. `diggers` is **capped at 3** clams and
3 misdirection levels, although the level has 6 clam nodes and presets ask for 0/2/4/6, so **Hard and
Expert both get 3 clams** and Hard's "4 diggers" is not honoured.

| Tier | Steps | Witch wants | Chest locks | Clams |
|---|---|---|---|---|
| Easy | 5 | 2 treasures (1-hop each) | key | 0 |
| Normal | 7 | 3 treasures (one 2-hop) | key | 2 |
| Hard | 8 | 2 treasures (two 2-hop chains) | key + compass | 3 (asked 4) |
| **Expert** | 9 | 3 treasures (one 3-hop, starting shell) | key + compass | 3 (asked 6) |

### 6.3 Proposal (needs a decision)
1. **Declarative tier specs**: express each tier as a feature set in one table per level
   (`SEA_TIER_FEATURES`), derived from Expert by removing features. Generators read the spec instead of
   `isHard`/`difficultySteps === 7` branches. Expert stays byte-identical.
2. **Honest knobs**: Under the Sea's Custom "steps" becomes a tier selector (or scales chain length for real);
   Ship Wreck maps `diggers` 0–6 onto its scale explicitly (e.g. `ceil(d/2)` → 0/1/2/3, keeping Expert at 3),
   or raises the cap to its 6 clam nodes.
3. **Separate Normal from Hard** in Under the Sea by at least one measured axis (length or decision points),
   asserted by the Level Checker ladder test.
4. **Structural variety**: 2–3 trade-graph variants per tier, chosen by seed, each generated constructively.
5. **Air feasibility**: after Phase 4, every tier's certified solution must replay under the air model.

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
