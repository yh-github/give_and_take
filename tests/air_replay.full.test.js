// Phase 4 air verification sweep (docs/HEADLESS_ENGINE_PLAN.md): generated sea puzzles, every preset, many seeds,
// replayed through the engine with air on (`tests/scenarios/airReplay.ts`).
//
// The contract is the *diver*: playing the certified solution, plus a trip to the surface / air pocket whenever the
// next action would drown a human, must win every puzzle. The *literal* replay (no trips for air) is measured and
// printed, not asserted: some presets need a trip for air by design (Under the Sea Expert, see the Progress log).
// Seeds per preset: AIR_REPLAY_SEEDS (default 12).
import { describe, it, expect } from 'vitest';
import { generateLevelPuzzle } from '../src/logic/generator.ts';
import LEVEL_REGISTRY from '../src/levels/logicRegistry.ts';
import { SEA_PRESETS } from '../src/levels/sea_shared/presets.ts';
import { replayUnderAir } from './scenarios/airReplay.ts';

const SEEDS = Number(process.env.AIR_REPLAY_SEEDS) || 12;
const SEA_LEVELS = ['underwater', 'shipwreck', 'shipwreck_v2'];

describe(`generated sea puzzles win under air (${SEEDS} seeds per preset)`, () => {
  const rows = [];
  for (const levelId of SEA_LEVELS) {
    for (const [presetId, preset] of Object.entries(SEA_PRESETS)) {
      it(`${levelId} ${presetId}`, () => {
        const started = performance.now();
        const failures = [];
        let literalWins = 0;
        let refills = 0;
        let minAir = Infinity;
        for (let i = 0; i < SEEDS; i++) {
          const seed = `aircheck-${levelId}-${presetId}-${i}`;
          const puzzle = generateLevelPuzzle(LEVEL_REGISTRY[levelId], preset.targetSteps, preset.numDiggers, seed, null);
          if (!puzzle) {
            failures.push(`${seed}: no puzzle`);
            continue;
          }
          const report = replayUnderAir(levelId, puzzle);
          if (report.literal.won) literalWins++;
          refills += report.diver.refills;
          minAir = Math.min(minAir, report.diver.minAir);
          if (!report.diver.won) failures.push(`${seed}: ${report.diver.failure}`);
        }
        rows.push(
          `${levelId.padEnd(13)} ${presetId.padEnd(7)} diver ${SEEDS - failures.length}/${SEEDS}  literal ${literalWins}/${SEEDS}  ` +
            `air trips ${refills}  min air ${minAir}  ${Math.round(performance.now() - started)} ms`
        );
        expect(failures).toEqual([]);
      });
    }
  }
  it('prints the table', () => {
    console.log(`Air replay (engine), ${SEEDS} seeds per preset:\n${rows.join('\n')}`);
    expect(rows.length).toBe(SEA_LEVELS.length * Object.keys(SEA_PRESETS).length);
  });
});
