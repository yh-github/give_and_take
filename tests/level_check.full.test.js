/**
 * Level Checker: an offline sweep over every level × difficulty preset × many seeds that reports
 * constraint violations (`src/logic/constraints.ts`) and how much work the generators needed
 * (`puzzle.diagnostics.generation`).
 *
 * Two modes:
 * - `npm run test:full` (default): quick sweeps compared with the committed
 *   baseline (`tests/levelCheck/ratchet.ts`): problems may only go down.
 * - `npm run level-check`: full report over all levels, written to `level-check-report.md`
 *   (gitignored). Tune with LEVEL_CHECK_SEEDS, LEVEL_CHECK_CAVE_SEEDS and LEVEL_CHECK_LEVELS.
 *
 * The goal is 0 regenerations: a constructive generator should satisfy its constraints by
 * construction, so the solver only *confirms* a puzzle and never rejects one.
 * See docs/HEADLESS_ENGINE_PLAN.md (§5 Level Checker).
 */
import fs from 'node:fs';
import { describe, it, expect } from 'vitest';
import { CAVE_LEVELS, LEVEL_PRESET_CALLS } from './levelCheck/presets.ts';
import { checkLevelAgainstBaseline, compareProblems } from './levelCheck/ratchet.ts';
import { formatReport } from './levelCheck/report.ts';
import { sweepPreset } from './levelCheck/sweep.ts';

const REPORT_MODE = process.env.LEVEL_CHECK === '1';
/** Measuring difficulty is slow, and the averages settle quickly. */
const MAX_DIFFICULTY_SEEDS = 12;
const MAX_DIFFICULTY_SEEDS_CAVES = 3;

describe('Level Checker', () => {
  if (REPORT_MODE) {
    it('writes the full level-check report', () => {
      const seeds = Number(process.env.LEVEL_CHECK_SEEDS || 24);
      const caveSeeds = Number(process.env.LEVEL_CHECK_CAVE_SEEDS || 6);
      const only = process.env.LEVEL_CHECK_LEVELS?.split(',').map(s => s.trim()).filter(Boolean);
      const rows = Object.entries(LEVEL_PRESET_CALLS)
        .filter(([levelId]) => !only || only.includes(levelId))
        .flatMap(([levelId, calls]) =>
          calls.map(call => (CAVE_LEVELS.has(levelId)
            ? sweepPreset(levelId, call, caveSeeds, MAX_DIFFICULTY_SEEDS_CAVES)
            : sweepPreset(levelId, call, seeds, MAX_DIFFICULTY_SEEDS))));
      const out = process.env.LEVEL_CHECK_OUT || 'level-check-report.md';
      fs.writeFileSync(out, formatReport(rows, `${seeds} seeds per preset (${caveSeeds} for cave levels)`));
      console.log(`Level check report written to ${out}`);
    }, 30 * 60 * 1000);
    return;
  }

  // The caves have their own files: tests/level_check_caves.full.test.js and tests/level_check_underground.full.test.js.
  it.each(Object.keys(LEVEL_PRESET_CALLS).filter(id => !CAVE_LEVELS.has(id)))(
    '%s is no worse than its baseline',
    levelId => checkLevelAgainstBaseline(levelId, 12),
    60000
  );

  it('the ratchet tells improvements from regressions', () => {
    expect(compareProblems({ step_band: 3, regenerations: 1 }, { step_band: 2, rejectedSolves: 4 })).toEqual({
      grew: ['rejectedSolves: 0 → 4'],
      shrank: ['step_band: 3 → 2', 'regenerations: 1 → 0']
    });
  });
});
