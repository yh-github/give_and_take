/**
 * Level Checker ratchet (docs/HEADLESS_ENGINE_PLAN.md §5.5, v3): `baseline/<levelId>.json` holds the known
 * generation problems per preset. A number may only go down; when it does, the baseline must follow.
 *
 * After a deliberate improvement: `LEVEL_CHECK_UPDATE_BASELINE=1 npx vitest run tests/level_check`.
 */
import fs from 'node:fs';
import path from 'node:path';
import { expect } from 'vitest';
import type { ConstraintId } from '../../src/logic/constraints.ts';
import { LEVEL_PRESET_CALLS } from './presets.ts';
import { sweepPreset, type SweepRow } from './sweep.ts';

/** Problem counts of one preset. Zeros are left out, so a clean preset is `{}`. */
type ProblemCounts = Record<string, number>;

/** These may never be violated, whatever the baseline says. */
const MUST_HOLD: readonly ConstraintId[] = [
  'valid_trades', 'reachability', 'solvable', 'required_items_obtainable', 'mandatory_entities_used'
];

const BASELINE_DIR = path.resolve(import.meta.dirname, 'baseline');
const UPDATE = process.env.LEVEL_CHECK_UPDATE_BASELINE === '1';

export function countProblems(row: SweepRow): ProblemCounts {
  const counts: ProblemCounts = {
    regenerations: row.generation.reduce((n, g) => n + g.wrapperRetries, 0),
    rejectedSolves: row.generation.reduce((n, g) => n + g.rejectedSolves, 0)
  };
  for (const [id, tally] of row.constraints) counts[id] = tally.finalSeeds;
  return Object.fromEntries(Object.entries(counts).filter(([, n]) => n > 0));
}

/** Differences between a baseline and new counts, as `name: before → after`. */
export function compareProblems(
  baseline: ProblemCounts,
  current: ProblemCounts
): { grew: string[]; shrank: string[] } {
  const names = [...new Set([...Object.keys(baseline), ...Object.keys(current)])];
  const changes = names.map(name => ({ name, before: baseline[name] ?? 0, after: current[name] ?? 0 }));
  const describeChange = (c: (typeof changes)[number]) => `${c.name}: ${c.before} → ${c.after}`;
  return {
    grew: changes.filter(c => c.after > c.before).map(describeChange),
    shrank: changes.filter(c => c.after < c.before).map(describeChange)
  };
}

/** Sweeps every preset of a level and compares it with the level's baseline. */
export function checkLevelAgainstBaseline(levelId: string, seeds: number): void {
  checkRowsAgainstBaseline(levelId, seeds, LEVEL_PRESET_CALLS[levelId].map(call => sweepPreset(levelId, call, seeds)));
}

/** The same for a level that is already swept: `rows` has one row per preset. */
export function checkRowsAgainstBaseline(levelId: string, seeds: number, rows: readonly SweepRow[]): void {
  expect(rows.map(row => row.call.presetId)).toEqual(LEVEL_PRESET_CALLS[levelId].map(call => call.presetId));
  const current: Record<string, ProblemCounts> = {};
  for (const row of rows) {
    const { call } = row;
    const name = `${levelId}/${call.presetId}`;
    expect(row.nulls, `${name} null puzzles`).toBe(0);
    expect(row.failures, `${name} failed generations`).toEqual([]);
    for (const id of MUST_HOLD) {
      const tally = row.constraints.get(id);
      if (tally) expect(tally.finalSeeds, `${name} ${id}: ${tally.example}`).toBe(0);
    }
    current[call.presetId] = countProblems(row);
  }

  const file = path.join(BASELINE_DIR, `${levelId}.json`);
  if (UPDATE) {
    fs.mkdirSync(BASELINE_DIR, { recursive: true });
    fs.writeFileSync(file, `${JSON.stringify({ seeds, presets: current }, null, 2)}\n`);
    return;
  }
  const baseline = JSON.parse(fs.readFileSync(file, 'utf8')) as { seeds: number; presets: typeof current };
  expect(baseline.seeds, 'the baseline was measured with another number of seeds').toBe(seeds);

  const grew: string[] = [];
  const shrank: string[] = [];
  for (const [presetId, counts] of Object.entries(current)) {
    const diff = compareProblems(baseline.presets[presetId] ?? {}, counts);
    grew.push(...diff.grew.map(d => `${levelId}/${presetId} ${d}`));
    shrank.push(...diff.shrank.map(d => `${levelId}/${presetId} ${d}`));
  }
  expect(grew, 'puzzle generation got worse (npm run level-check has the details)').toEqual([]);
  expect(shrank, 'puzzle generation improved: update the baseline (see tests/levelCheck/ratchet.ts)').toEqual([]);
}
