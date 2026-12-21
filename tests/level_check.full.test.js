/**
 * Level Checker: an offline sweep over every level × difficulty preset × many seeds that
 * reports level-design "bugs" (constraint contradictions) and how much regeneration
 * the generators needed to reach a valid puzzle.
 *
 * Two modes:
 * - `npm run test:full` (default): quick sweep of the sea levels with hard assertions.
 * - `npm run level-check`: full report over all levels, written to `level-check-report.md`
 *   (gitignored). Tune with LEVEL_CHECK_SEEDS, LEVEL_CHECK_CAVE_SEEDS and LEVEL_CHECK_LEVELS.
 *
 * The goal is 0 regenerations: a constructive generator should satisfy its constraints by
 * construction, so the solver only *confirms* a puzzle and never rejects one.
 * See docs/HEADLESS_ENGINE_PLAN.md (§5 Level Checker).
 */
import fs from 'node:fs';
import { describe, it, expect, vi } from 'vitest';

const solverStats = { calls: 0, rejected: 0 };
vi.mock('../src/logic/solver.ts', async (importOriginal) => {
  const mod = await importOriginal();
  return {
    ...mod,
    solvePuzzle: (...args) => {
      solverStats.calls++;
      const result = mod.solvePuzzle(...args);
      if (!result) solverStats.rejected++;
      return result;
    }
  };
});

const { generateLevelPuzzle } = await import('../src/logic/generator.ts');
const { findSillyFreeItemPairs, shouldEnforceAntiSilliness } = await import('../src/logic/antiSilliness.ts');
const { isValidEntityTrade } = await import('../src/logic/rules.ts');
const { default: LEVEL_REGISTRY } = await import('../src/levels/logicRegistry.ts');
const { SEA_PRESETS } = await import('../src/levels/sea_shared/presets.ts');
const { RIVER_PRESETS } = await import('../src/levels/home_village/presets.ts');
const { WATERFALL_PRESETS } = await import('../src/levels/waterfall_cove/presets.ts');
const { UNDERGROUND_PRESETS, normalizeUndergroundSettings } = await import('../src/levels/cave_shared/presets.ts');
const { DEEP_CAVE_PRESETS } = await import('../src/levels/deep_cave/presets.ts');
const { NINJA_GARDEN_PRESETS, resolveNinjaGardenSettings } = await import('../src/levels/ninja_garden/presets.ts');

const REPORT_MODE = process.env.LEVEL_CHECK === '1';
const CAVE_LEVELS = new Set(['underground', 'deep_cave']);

/** How the app calls the generator for each level (mirrors GameInstance's generation effect). */
const LEVEL_PRESET_CALLS = {
  underwater: Object.entries(SEA_PRESETS).map(([id, p]) => [id, p.targetSteps, p.numDiggers, null]),
  shipwreck: Object.entries(SEA_PRESETS).map(([id, p]) => [id, p.targetSteps, p.numDiggers, null]),
  shipwreck_v2: Object.entries(SEA_PRESETS).map(([id, p]) => [id, p.targetSteps, p.numDiggers, null]),
  home_village: Object.entries(RIVER_PRESETS).map(([id, p]) => [id, p.targetSteps, p.numDiggers, null]),
  waterfall_cove: Object.entries(WATERFALL_PRESETS).map(([id, p]) => [id, p.targetSteps, p.numDiggers, null]),
  ninja_garden: Object.entries(NINJA_GARDEN_PRESETS).map(([id, p]) => [
    id, p.targetSteps, p.critterCount, resolveNinjaGardenSettings(p.targetSteps, p)
  ]),
  underground: Object.entries(UNDERGROUND_PRESETS).map(([id, p]) => [
    id, p.targetSteps, p.numDiggers, normalizeUndergroundSettings(p)
  ]),
  // The app generates Deep Cave in a worker with the same settings object.
  deep_cave: Object.entries(DEEP_CAVE_PRESETS).map(([id, p]) => [id, p.targetSteps, p.numDiggers, p])
};

const median = (xs) => {
  if (xs.length === 0) return 0;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
};

/**
 * Generates `seedCount` puzzles for one level × preset and collects regeneration counts,
 * constraint violations, and the design-level causes behind them.
 */
function checkLevelPreset(levelId, presetId, targetSteps, numDiggers, settings, seedCount) {
  const base = LEVEL_REGISTRY[levelId];
  let generateCalls = 0;
  let firstPassPairs = null;
  let firstPassEntities = null;
  const level = base.generatePuzzle
    ? {
        ...base,
        generatePuzzle: (...args) => {
          generateCalls++;
          const puzzle = base.generatePuzzle(...args);
          if (generateCalls === 1 && puzzle?.puzzleEntities) {
            firstPassPairs = findSillyFreeItemPairs(puzzle.puzzleEntities, base);
            firstPassEntities = puzzle.puzzleEntities.map(e => ({ ...e }));
          }
          return puzzle;
        }
      }
    : base;
  const enforced = shouldEnforceAntiSilliness(base, targetSteps, settings);

  const row = {
    levelId, presetId, targetSteps, numDiggers, enforced, seeds: seedCount,
    nulls: 0, steps: [], regenerations: [], solverCalls: [], solverRejected: [], ms: [],
    firstPassSilly: 0, finalSilly: 0, invalidTrades: 0, causes: new Map()
  };

  for (let k = 0; k < seedCount; k++) {
    generateCalls = 0;
    firstPassPairs = null;
    firstPassEntities = null;
    solverStats.calls = 0;
    solverStats.rejected = 0;
    const seed = `level-check-${levelId}-${presetId}-${k}`;
    const t0 = performance.now();
    const puzzle = generateLevelPuzzle(level, targetSteps, numDiggers, seed, settings);
    row.ms.push(performance.now() - t0);
    row.regenerations.push(Math.max(0, generateCalls - 1));
    row.solverCalls.push(solverStats.calls);
    row.solverRejected.push(solverStats.rejected);

    if (!puzzle) {
      row.nulls++;
      continue;
    }
    row.steps.push(puzzle.steps);
    row.invalidTrades += puzzle.puzzleEntities.filter(e => !isValidEntityTrade(e)).length;

    if (!enforced) continue;
    if (firstPassPairs?.length) row.firstPassSilly++;
    const finalPairs = findSillyFreeItemPairs(puzzle.puzzleEntities, base);
    if (finalPairs.length) row.finalSilly++;

    // Aggregate first-pass causes by item + fixed coordinates: the same pair recurring
    // across seeds points at a map-node layout that contradicts the constraint.
    // Report final violations against the final puzzle; otherwise the first-pass (pre-regeneration) ones.
    const useFinal = finalPairs.length > 0;
    const byId = new Map((useFinal ? puzzle.puzzleEntities : (firstPassEntities || [])).map(e => [e.id, e]));
    for (const pair of useFinal ? finalPairs : (firstPassPairs || [])) {
      const pickup = byId.get(pair.pickupId);
      const consumer = byId.get(pair.consumerId);
      if (!pickup || !consumer) continue;
      const key = `${useFinal ? '**unresolved** ' : ''}free \`${pair.itemId}\` (${pickup.isPreset || 'pickup'}) at (${pickup.x},${pickup.y}) ← \`${consumer.id.replace(/_\d+$/, '_N')}\` at (${consumer.x},${consumer.y}), dist ${pair.distance}`;
      row.causes.set(key, (row.causes.get(key) || 0) + 1);
    }
  }
  return row;
}

function formatReport(rows, seedInfo) {
  const lines = [
    '# Level Check Report',
    '',
    `Generated ${new Date().toISOString()} · ${seedInfo}`,
    '',
    'Columns: **regen** = whole-puzzle regenerations by the anti-silliness wrapper (seeds needing any / max); ',
    '**solver** = solver calls per puzzle (avg / max) and **rejected** = solver calls that found no solution ',
    '(internal regeneration inside the level generator). Goal: regen 0, rejected 0, silly 0.',
    '**silly 1st/final** = puzzles whose first generation / final result places a free item next to its consumer ',
    '(only where the constraint is enforced; `exempt` otherwise).',
    '',
    '| level | preset | knob (steps/diggers) | actual steps (min/med/max) | null | regen (seeds / max) | solver avg / max | rejected total | silly 1st / final | invalid trades | ms avg / max |',
    '|---|---|---|---|---|---|---|---|---|---|---|'
  ];
  for (const r of rows) {
    const regenSeeds = r.regenerations.filter(n => n > 0).length;
    const avg = (xs) => (xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length));
    const steps = r.steps.length ? `${Math.min(...r.steps)} / ${median(r.steps)} / ${Math.max(...r.steps)}` : '—';
    lines.push(
      `| ${r.levelId} | ${r.presetId} | ${r.targetSteps} / ${r.numDiggers} | ${steps} | ${r.nulls || ''} | ` +
      `${regenSeeds ? `**${regenSeeds}/${r.seeds}** / ${Math.max(...r.regenerations)}` : `0/${r.seeds}`} | ` +
      `${avg(r.solverCalls).toFixed(1)} / ${Math.max(...r.solverCalls)} | ` +
      `${r.solverRejected.reduce((a, b) => a + b, 0) || 0} | ` +
      `${r.enforced ? `${r.firstPassSilly} / ${r.finalSilly ? `**${r.finalSilly}**` : 0}` : 'exempt'} | ` +
      `${r.invalidTrades || 0} | ${avg(r.ms).toFixed(0)} / ${Math.max(...r.ms).toFixed(0)} |`
    );
  }

  const withCauses = rows.filter(r => r.causes.size > 0);
  lines.push('', '## Constraint contradictions (free item too close to its consumer)', '');
  if (withCauses.length === 0) lines.push('None found.');
  for (const r of withCauses) {
    lines.push(`**${r.levelId} / ${r.presetId}**`, '');
    [...r.causes.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .forEach(([cause, n]) => lines.push(`- ${cause} — ${n} seed(s)`));
    lines.push('');
  }
  return lines.join('\n') + '\n';
}

describe('Level Checker', () => {
  if (REPORT_MODE) {
    it('writes the full level-check report', () => {
      const seeds = Number(process.env.LEVEL_CHECK_SEEDS || 24);
      const caveSeeds = Number(process.env.LEVEL_CHECK_CAVE_SEEDS || 6);
      const only = process.env.LEVEL_CHECK_LEVELS?.split(',').map(s => s.trim()).filter(Boolean);
      const rows = [];
      for (const [levelId, calls] of Object.entries(LEVEL_PRESET_CALLS)) {
        if (only && !only.includes(levelId)) continue;
        for (const [presetId, steps, diggers, settings] of calls) {
          const n = CAVE_LEVELS.has(levelId) ? caveSeeds : seeds;
          rows.push(checkLevelPreset(levelId, presetId, steps, diggers, settings, n));
        }
      }
      const out = process.env.LEVEL_CHECK_OUT || 'level-check-report.md';
      fs.writeFileSync(out, formatReport(rows, `${seeds} seeds per preset (${caveSeeds} for cave levels)`));
      console.log(`Level check report written to ${out}`);
    }, 30 * 60 * 1000);
    return;
  }

  it.each(['underwater', 'shipwreck'])(
    '%s: every preset generates valid puzzles with no free item next to its consumer',
    (levelId) => {
      for (const [presetId, steps, diggers, settings] of LEVEL_PRESET_CALLS[levelId]) {
        const row = checkLevelPreset(levelId, presetId, steps, diggers, settings, 12);
        expect(row.nulls, `${levelId}/${presetId} null puzzles`).toBe(0);
        expect(row.invalidTrades, `${levelId}/${presetId} invalid trades`).toBe(0);
        expect(row.finalSilly, `${levelId}/${presetId} silly puzzles`).toBe(0);
        expect(row.solverRejected.every(n => n === 0), `${levelId}/${presetId} solver rejections`).toBe(true);
      }
    },
    60000
  );
});
