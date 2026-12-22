/**
 * Level Checker: an offline sweep over every level × difficulty preset × many seeds that reports
 * constraint violations (`src/logic/constraints.ts`) and how much work the generators needed
 * (`puzzle.diagnostics.generation`).
 *
 * Two modes:
 * - `npm run test:full` (default): quick sweeps with hard assertions.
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
import { formatReport } from './levelCheck/report.ts';
import { sweepPreset } from './levelCheck/sweep.ts';

const REPORT_MODE = process.env.LEVEL_CHECK === '1';

describe('Level Checker', () => {
  if (REPORT_MODE) {
    it('writes the full level-check report', () => {
      const seeds = Number(process.env.LEVEL_CHECK_SEEDS || 24);
      const caveSeeds = Number(process.env.LEVEL_CHECK_CAVE_SEEDS || 6);
      const only = process.env.LEVEL_CHECK_LEVELS?.split(',').map(s => s.trim()).filter(Boolean);
      const rows = Object.entries(LEVEL_PRESET_CALLS)
        .filter(([levelId]) => !only || only.includes(levelId))
        .flatMap(([levelId, calls]) =>
          calls.map(call => sweepPreset(levelId, call, CAVE_LEVELS.has(levelId) ? caveSeeds : seeds)));
      const out = process.env.LEVEL_CHECK_OUT || 'level-check-report.md';
      fs.writeFileSync(out, formatReport(rows, `${seeds} seeds per preset (${caveSeeds} for cave levels)`));
      console.log(`Level check report written to ${out}`);
    }, 30 * 60 * 1000);
    return;
  }

  it.each(['underwater', 'shipwreck'])(
    '%s: every preset satisfies every constraint without a rejected solve',
    (levelId) => {
      for (const call of LEVEL_PRESET_CALLS[levelId]) {
        const name = `${levelId}/${call.presetId}`;
        const row = sweepPreset(levelId, call, 12);
        expect(row.nulls, `${name} null puzzles`).toBe(0);
        expect(row.failures, `${name} failed generations`).toEqual([]);
        for (const [id, tally] of row.constraints) {
          expect(tally.finalSeeds, `${name} ${id}: ${tally.example}`).toBe(0);
        }
        const rejected = row.generation.reduce((n, g) => n + g.rejectedSolves, 0);
        expect(rejected, `${name} solver rejections`).toBe(0);
      }
    },
    60000
  );

  // Caves take seconds per puzzle and have their own multi-seed suites; the full report covers them.
  it('no preset outside the caves ships a broken puzzle', () => {
    const mustHold = ['valid_trades', 'reachability', 'solvable', 'required_items_obtainable', 'mandatory_entities_used'];
    for (const [levelId, calls] of Object.entries(LEVEL_PRESET_CALLS)) {
      if (CAVE_LEVELS.has(levelId)) continue;
      for (const call of calls) {
        const name = `${levelId}/${call.presetId}`;
        const row = sweepPreset(levelId, call, 4);
        expect(row.nulls, `${name} null puzzles`).toBe(0);
        expect(row.failures, `${name} failed generations`).toEqual([]);
        for (const id of mustHold) {
          const tally = row.constraints.get(id);
          if (tally) expect(tally.finalSeeds, `${name} ${id}: ${tally.example}`).toBe(0);
        }
      }
    }
  }, 60000);
});
