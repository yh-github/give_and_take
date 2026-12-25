# Workspace Rules

## Architecture: rules in the engine, pictures in React
The game is a headless engine (`src/engine/`, plus each level's rules in `src/levels/<level>/`) that React only draws. Background: `docs/HEADLESS_ENGINE_PLAN.md` §2.
- **What happens** is decided in the engine: whether an action works, what it costs, what it gives, what moves with time, who wins. **How it looks** is React's: walks, flying items, cutscenes, bubbles, menus, and turning a click into an action.
- A component or hook sends an `Action` (`dispatch`; `prepare` to know the answer first) and plays the events of the `StepResult`. It never counts, rolls dice, starts a game timer, or keeps its own copy of game state.
- Engine and level logic (`.ts`) never import React, a component or a package, and never use `Date.now()`, `Math.random()`, timers or the browser. Time is `state.clockMs` in `tick`; randomness comes from a random stream in the state.
- Game state is plain JSON in `GameState` (level state in `levelState`), so saves, undo, replays and the solver work by themselves.
- Code outside `src/levels/` never asks which level it is on. Give `LevelRules`, the definition or the settings a field instead.
- A mini-game has its own engine file (`bucketShuffleEngine.ts` is the example); its component only draws it.
- When a rule changes, change it in the engine with a test in plain Node first, then the drawing.
- These tests hold the line; do not loosen them to get a change through:
  - `tests/architecture.test.js`: imports, clocks and randomness, rule calls in the UI. Its numbers are ratchets: they only go down.
  - `tests/level_id_ratchet.test.js`: no level ids outside `src/levels/`.
  - `tests/level_contract.test.js`: every level is registered everywhere, can be won without the UI, and survives a save.
  - `tests/ui_engine_parity.full.test.jsx`: every level is won through the real UI, and the engine alone must reach the same state. Call `useEngineParity()` (`tests/helpers/engineParity.js`) in new UI tests that play the game.
- The one known exception is `WaterfallRapidsMiniGame.tsx`, which waits for the `waterfall_cove` rewrite. Add no others.
- To add a level, follow the recipe at the end of `docs/PROJECT_STRUCTURE.md`.

## Drawing and taps: known mistakes
The game is played on phones. `docs/VIEW_LESSONS.md` has the reasons, the past cases and how to measure; read it before adding a full-map effect or an idle animation, and before looking into lag or dead taps.
- No map-sized SVG `<mask>`, blur or CSS `filter` that changes during play. Use a small stretched canvas (`cave_shared/CaveDarkness.tsx`), and draw nothing while nothing moves.
- Idle animations move plain boxes with `transform` or `opacity`: no SVG children, nothing under a CSS `filter`.
- Do every check that can `return` before turning on a lock that blocks taps (`isAnimatingLoot` and the like).
- What the View remembers about game state (a selected item) is checked against the engine state when it is used.
- Never reload the page during a level: go through `triggerAppUpdateReload()`.
- When you fix a playtest problem that a test cannot fully guard, add what was seen, the cause and the rule to that file.

## Testing Before Commits
- Always run `npm run typecheck` and `npm test` after making code changes and before committing. The pre-push hook (`.githooks/pre-push`, installed by `npm install`) runs both again.
- `npm test` runs Vitest in single-run mode (`vitest run`) with strict per-test, hook, and teardown timeouts. Treat any hung or timed-out test as a failure and investigate before committing.
- **20-Second Sanity Check & Test Tiering**:
  - Watch the total runtime of `npm test`. If `npm test` takes longer than **20 seconds**, automatically trigger a review and update/optimization of the tests (and/or the code paths they exercise).
  - When a test is slow, find out why before moving it. In order: test the rule directly instead of through a generated puzzle; use a frozen fixture (`tests/fixtures/puzzleFixtures.ts`); share generated puzzles between checks (`level_check_underground.full.test.js` is the example); speed up the code. Use the slow tier only for tests that need a GUI or many seeds, and say why at the top of the file.
  - There are two tiers:
    1. **Default / Fast Suite (`npm test`)**: Engine, logic, scenario and replay tests in plain Node, with no GUI (`tests/*.test.js`), run on every routine change before committing (`< 20s`).
    2. **Extended Regression / Smoke / System Suite (`npm run test:full` and `npm run test:e2e`)**: Everything that mounts React (`tests/*.full.test.jsx`), slower heavy regression and multi-seed fuzzing (`tests/*.full.test.js`), and headless browser E2E/system tests — run for major or risky changes, new milestones/versions, or when a bug is reported or suspected.
  - `npm test` does not render anything. After changing components, hooks or other View code, also run the UI tests: `npx vitest run --project ui`.
  - Name a new test file `*.test.js` if it is fast and needs no DOM, `*.full.test.js` if it is slow, and `*.full.test.jsx` if it mounts React.

## Automatic Git Commit and Push
- After completing file changes for any user request and verifying that tests pass, automatically stage (`git add -A`) and commit (`git commit`) all changes with a clear, descriptive commit message without waiting for the user to ask.
- Immediately after committing, automatically push (`git push`) the commit to the remote repository (`origin`), since this is a solo-developer repository.
