# Test Architecture & Performance Plan

Status tracker for making tests fast, isolated, and maintainable without sacrificing real integration coverage.

## Goals
- Keep `npm test` (default fast suite) comfortably under **9 seconds** with minimal import/transform overhead.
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

## Phase 3 — Convert Remaining UI Interaction Tests (Follow-up)
- [ ] `tests/underwater_ui.test.jsx` (13 generator calls) — reuse frozen Underwater fixtures for individual interaction tests; keep live generation only where puzzle structure is asserted.
- [ ] `tests/shipwreck.test.jsx` (12 generator calls) — reuse frozen Shipwreck fixture for clam/air/anchor UI tests.
- [ ] `tests/deep_cave_ui.test.jsx` (4 generator calls + 2 `<GameInstance>` mounts) — reuse frozen `deep_cave` fixture.
- [ ] `tests/underground_movement.test.jsx` (6 `<GameInstance>` mounts + 2 generator calls) — reuse frozen `underground` fixture / minimal movement layout.
- [ ] `tests/gameplay.test.jsx` — use frozen fixture or `defaultLevelId="home_village"`.
- [ ] `tests/shipwreck_v2_ui.full.test.jsx` (4 generator calls) — reuse frozen fixture where possible.

## Phase 4 — Promote Fast Tests Back into `npm test` (Follow-up)
- [ ] Re-measure each excluded test file in `package.json` after Phases 1–3.
- [ ] Move newly fast UI/persistence tests (e.g., `zoom.test.jsx`, `save_and_autosave.test.jsx`, `gameplay_regression.test.jsx`, `components.test.jsx`) back into the default fast `npm test` suite while keeping total wall-clock time comfortably under 9s.

## Phase 5 — Long-Term Architecture (Optional / Incremental)
- [ ] Incrementally extract pure state-transition reducers/helpers from `src/components/GameInstance.tsx` (7,216 lines) whenever mechanics are modified, following the pattern of `campChest.ts`, `zoom.ts`, and `rules.ts`.
- [ ] Use the Phase 2 `definition.ts` / `index.ts` split to dynamically `import()` level UI bundles in Vite, eliminating the large single-chunk build warning.

---

## Measured Benchmarks
| Metric | Before Phases 1–2 | After Phases 1–2 |
| --- | ---: | ---: |
| `npm test` wall time | 7.40s–8.64s | **6.93s–7.51s** |
| `npm test` cumulative import time | 20.56s–22.13s | **19.25s–21.37s** |
| `npm test` cumulative transform time | 12.76s–13.05s | **11.92s–13.90s** |
| `npm run test:full` wall time | 55.66s | **47.98s–55.80s** (bottlenecked by `underground_upgrade.test.jsx` at 47.8s) |
| `npm run test:full` cumulative test time | 304.29s | **265.04s–306.46s** |
| `save_and_autosave.test.jsx` (in `test:full`) | 31.7s | **16.0s–20.3s** |
| `gameplay_regression.test.jsx` (in `test:full`) | 21.2s | **10.8s** |
| `components.test.jsx` (in `test:full` / alone) | 10.2s (35s timeout) / 4.4s | **8.1s (10s default timeout) / 1.87s** |
| `zoom.test.jsx` (in `test:full`) | 6.1s | **2.65s–3.15s** |
| `camp_chest.test.jsx` (in `npm test` / `test:full`) | 1.94s / 6.6s | **1.70s / 4.65s–5.05s** |

### Note on `test:full` Wall Time
`underground_upgrade.test.jsx` is now the single long pole of `test:full` (**47.8s** under parallel load). Splitting its 3 heavy generator tests or moving its pure-logic assertions to a Node `.test.js` file (`isolate: false`, no `happy-dom`) will directly unlock further `test:full` speedups alongside Phase 3.
