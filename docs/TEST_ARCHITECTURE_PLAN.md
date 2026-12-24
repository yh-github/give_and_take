# Test Architecture & Performance Plan

Status tracker for making tests fast, isolated, and maintainable without sacrificing real integration coverage.

## Goals
- Keep `npm test` (default fast suite) under **20 seconds** (9 until December 2026; the machine is often busy) with minimal import/transform overhead.
- Reserve live procedural puzzle generation for tests that actually test generation, solvability, difficulty, determinism, or anti-silliness.
- Eliminate incidental unseeded Underground generation from unrelated UI and persistence tests.
- Decouple pure level logic from React/TSX components to speed up logic tests and enable future Vite code-splitting.

---

## Phase 1 — Injectable `<App />`, Frozen Fixtures & Top 5 Slow UI Tests
- [x] Add `DEFAULT_START_LEVEL_ID`, `defaultLevelId`, and `initialSavedState` props to `index.tsx` so tests never trigger an unintended hardcoded `'underground'` generation on mount.
- [x] Create `scripts/update_test_fixtures.mjs` and `"update-fixtures"` npm script to deterministically regenerate golden puzzle JSON fixtures under `tests/fixtures/puzzles/` for `home_village`, `underground`, `underwater`, `deep_cave`, `shipwreck`, and `ninja_garden`.
- [x] Create `tests/fixtures/puzzleFixtures.ts` with `loadFrozenPuzzle`, `makeFrozenSavePayload`, and `makeMinimalPuzzle`.
- [x] Convert the top 5 slowest UI/persistence test files to use frozen fixtures / `initialSavedState`:
  - [x] `tests/save_and_autosave.test.jsx`
  - [x] `tests/gameplay_regression.test.jsx`
  - [x] `tests/components.test.jsx` (and restore default `10000ms` timeout)
  - [x] `tests/zoom.test.jsx`
  - [x] `tests/camp_chest.test.jsx`

## Phase 2 — Decouple Logic from UI in `LEVEL_REGISTRY`
- [x] Extract `CAVE_WALL_VERTICES`, `getUndergroundObstaclePolygons`, `UNDERGROUND_BRAZIERS`, `UNDERGROUND_LANDMARK_SLOTS`, `buildUndergroundLandmarks`, and `UNDERGROUND_LANDMARKS` from `src/levels/underground/components.tsx` into `src/levels/underground/geometry.ts`, re-exporting them from `components.tsx`.
- [x] Update `src/levels/underground/generator.ts` to import from `./geometry.ts` instead of `./components.tsx`.
- [x] Split `src/levels/<id>/definition.ts` (pure logic, zero React/TSX) from `src/levels/<id>/index.ts` (attaches UI components) for all 9 levels.
- [x] Create `src/levels/logicRegistry.ts` exporting `LEVEL_LOGIC_REGISTRY`.
- [x] Update pure-logic `.test.js` files (`rules_and_rng`, `anti_silliness`, `levels_regression`, `ninja_garden`, `ninja_facing_walk`, `campaign`, `deep_cave_generator`, `generator_fuzz.full`, `tests.test.js`) to import `LEVEL_LOGIC_REGISTRY` or `<id>/definition.ts` (and `underground/geometry.ts` for `CAVE_WALL_VERTICES`).

## Phase 3 — Convert Remaining UI Interaction Tests
- [x] `tests/underground_upgrade.test.js` (renamed from `.jsx`, pure Node, `logicRegistry.ts` + `underground/geometry.ts`, early-exit seed loops).
- [x] `tests/underwater_ui.test.jsx` (11 of 12 generator calls replaced with frozen Underwater fixture; `numDiggers: 1` clam test kept live).
- [x] `tests/shipwreck.test.jsx` (3 UI interaction calls replaced with frozen Shipwreck fixture; determinism/scaling and 2-clam tests kept live).
- [x] `tests/deep_cave_ui.test.jsx` (compact-autosave fallback `<App />` passed `defaultLevelId="home_village"`; exact seed round-trip tests kept live).
- [x] `tests/underground_movement.test.jsx` (all 5 `<App />` mounts + 1 generator call switched to frozen Underground fixture + `underground/geometry.ts`).
- [x] `tests/gameplay.test.jsx` (deterministic seeds in generator check + frozen Underground fixture for `<App />` mount).
- [x] `tests/shipwreck_v2_ui.full.test.jsx` (reviewed — `shipwreck_v2` generation is already ~1–4ms, left live intentionally).

## Phase 4 — Promote Fast Tests Back into `npm test`
- [x] Re-measured excluded candidate files individually (`zoom.test.jsx` 1.54s, `components.test.jsx` 3.53s, `gameplay_regression.test.jsx` 4.07s, `underground_movement.test.jsx` 5.57s, `save_and_autosave.test.jsx` 6.83s).
- [x] Tested promoting `zoom.test.jsx` + `components.test.jsx` (pushed `npm test` to **10.13s**) and `zoom.test.jsx` alone (pushed `npm test` to **8.74s** / real **9.38s**, over the 9s cap). Kept full-`<App />` `happy-dom` files excluded so `npm test` stays comfortably at **7.30s** (`< 9s` per `AGENTS.md`).

## Phase 5 — Long-Term Architecture (Optional / Incremental)
- [ ] Incrementally extract pure state-transition reducers/helpers from `src/components/GameInstance.tsx` (7,216 lines) whenever mechanics are modified, following the pattern of `campChest.ts`, `zoom.ts`, and `rules.ts`.
- [ ] Use the Phase 2 `definition.ts` / `index.ts` split to dynamically `import()` level UI bundles in Vite, eliminating the large single-chunk build warning.

---

## Measured Benchmarks
| Metric | Before Phases 1–2 | After Phases 1–2 | After Phases 3–4 |
| --- | ---: | ---: | ---: |
| `npm test` wall time | 7.40s–8.64s | 6.93s–7.51s | **7.30s** (real 7.96s) |
| `npm test` cumulative import time | 20.56s–22.13s | 19.25s–21.37s | **20.99s** |
| `npm test` cumulative transform time | 12.76s–13.05s | 11.92s–13.90s | **14.05s** |
| `npm run test:full` wall time | 55.66s | 47.98s–55.80s | **45.26s** (real 45.88s) |
| `npm run test:full` cumulative test time | 304.29s | 265.04s–306.46s | **241.02s** |
| `underground_upgrade.test.js` (in `test:full` / alone) | 47.8s (`.jsx`) | 47.8s (`.jsx`) | **19.1s / 8.67s** |
| `deep_cave_ui.test.jsx` (in `test:full`) | 10.4s | — | **4.96s** |
| `gameplay.test.jsx` (in `test:full`) | 11.5s | — | **6.93s** |
| `shipwreck.test.jsx` (in `test:full`) | 5.4s | — | **4.97s** |
| `save_and_autosave.test.jsx` (in `test:full`) | 31.7s | 16.0s–20.3s | **21.6s** (6.83s w/ 5 workers) |
| `gameplay_regression.test.jsx` (in `test:full`) | 21.2s | 10.8s | **10.5s** (4.07s w/ 5 workers) |
| `components.test.jsx` (in `test:full` / alone) | 10.2s (35s timeout) / 4.4s | 8.1s / 1.87s | **8.75s / 3.53s w/ 5 workers** |
| `zoom.test.jsx` (in `test:full` / alone) | 6.1s | 2.65s–3.15s | **3.42s / 1.54s w/ 5 workers** |
| `camp_chest.test.jsx` (in `npm test` / `test:full`) | 1.94s / 6.6s | 1.70s / 4.65s–5.05s | **1.75s / 4.88s** |

### Takeaway After Phase 4
Procedural generation is no longer the main bottleneck for most UI tests; **mounting the 7,216-line `<App />` / `<GameInstance>` tree inside `happy-dom`** now dominates those files (`save_and_autosave`, `underground_movement`, `gameplay_regression`, `components`, `zoom`). Further speedups into `npm test` will come naturally from **Phase 5** (splitting pure logic out of `GameInstance.tsx`, and splitting pure unit tests like `zoom.ts` out of `.jsx` files).
