// Difficulty tiers of the sea levels: the tables and the knobs that select from them (docs/HEADLESS_ENGINE_PLAN.md §6).
// The order of the presets is asserted in `difficulty_ladder.full.test.js`.
import { describe, expect, it } from 'vitest';
import { createGameState, step } from '../src/engine/index.ts';
import LEVEL_REGISTRY from '../src/levels/logicRegistry.ts';
import { SEA_PRESETS } from '../src/levels/sea_shared/presets.ts';
import { pickShape, wreckClamCount } from '../src/levels/sea_shared/tiers.ts';
import { getLevelSettingsSpec } from '../src/levels/settingsRegistry.ts';
import { shipwreckTierOf } from '../src/levels/shipwreck/tiers.ts';
import { shipwreckV2TierOf } from '../src/levels/shipwreck_v2/tiers.ts';
import { underwaterTierOf } from '../src/levels/underwater/tiers.ts';
import { measureDifficulty } from '../src/logic/difficultyMetrics.ts';
import { solutionStepToAction, solvePuzzleWithMeta } from '../src/logic/solver.ts';
import STRINGS from '../src/strings.ts';
import { splitRelicSales } from './helpers/relicSales.js';

const TIER_OF = { underwater: underwaterTierOf, shipwreck: shipwreckTierOf, shipwreck_v2: shipwreckV2TierOf };
const settingsOf = (steps, diggers) => ({ steps, diggers, deepCaveSettings: null });

describe('Sea tiers', () => {
  it.each(Object.keys(TIER_OF))('%s: Expert has its one play-tested shape, the other presets have 2 or 3', (levelId) => {
    const shapes = Object.values(SEA_PRESETS).map((p) => TIER_OF[levelId](p.targetSteps).shapes.length);
    expect(shapes.pop()).toBe(1);
    for (const count of shapes) expect([2, 3]).toContain(count);
  });

  it('picks the same shape for the same seed, and every shape for some seed', () => {
    const picks = Array.from({ length: 30 }, (_, k) => pickShape(['a', 'b', 'c'], `seed-${k}`));
    expect(new Set(picks).size).toBe(3);
    expect(Array.from({ length: 30 }, (_, k) => pickShape(['a', 'b', 'c'], `seed-${k}`))).toEqual(picks);
    expect(['a', 'b']).toContain(pickShape(['a', 'b'], null));
  });

  it.each(['shipwreck', 'shipwreck_v2'])('%s: the clam setting 0-6 gives 0-3 clams', (levelId) => {
    const level = LEVEL_REGISTRY[levelId];
    const clams = [0, 1, 2, 3, 4, 5, 6].map((diggers) => {
      expect(wreckClamCount(diggers)).toBe(Math.ceil(diggers / 2));
      const { puzzleEntities } = level.generatePuzzle(level, 8, diggers, 'clams', null);
      return puzzleEntities.filter((e) => e.id.startsWith('clam')).length;
    });
    expect(clams).toEqual([0, 1, 1, 2, 2, 3, 3]);
  });

  it('Ship Wreck v2 remembers the clam setting it was asked for, so the menu recognizes the preset', () => {
    const level = LEVEL_REGISTRY.shipwreck_v2;
    for (const { targetSteps, numDiggers } of Object.values(SEA_PRESETS)) {
      expect(level.generatePuzzle(level, targetSteps, numDiggers, 'kept', null).settings).toEqual({ targetSteps, numDiggers });
    }
  });

  it('Under the Sea Expert: selling both relics as a bundle loses the game', () => {
    const level = LEVEL_REGISTRY.underwater;
    const puzzle = level.generatePuzzle(level, 8, 6, 'bundle', null);
    const { beforeSales, sales } = splitRelicSales(puzzle);
    expect(sales).toHaveLength(2);
    const entityOf = (id) => puzzle.puzzleEntities.find((e) => e.id === id);
    const options = { abstract: true, maxUnique: Infinity };
    const play = (state, action) => {
      const result = step(state, action, level, options);
      expect(result.rejected, JSON.stringify(action)).toBeUndefined();
      return result.state;
    };
    const canWin = (state) => {
      const { result, exhausted } = solvePuzzleWithMeta(state.inventory, puzzle.puzzleEntities, puzzle.goalEntityId, level, {
        initialDef: state.defeated,
        initialTransformed: state.hero.form === 'merman',
        initialLevelState: state.levelState,
        maxUnique: Infinity
      });
      expect(exhausted).toBe(false);
      return result !== null;
    };

    // The hero holds both relics, which is when the bundle tempts.
    const tempted = beforeSales.reduce((s, sol) => play(s, solutionStepToAction(sol, entityOf(sol.entityId))), createGameState(level, puzzle));
    const relics = sales.map((sale) => sale.itemId);
    const bundle = puzzle.puzzleEntities.find((e) => e.reward === 'doubloon' && relics.every((id) => e.requires?.includes(id)));
    expect(canWin(tempted)).toBe(true);
    expect(canWin(play(tempted, { type: 'interact', entityId: bundle.id, offer: relics }))).toBe(false);
  });

  it('Ship Wreck v2 Expert: no spare kelp floats around, so both traps can lose the game', () => {
    const level = LEVEL_REGISTRY.shipwreck_v2;
    for (let k = 0; k < 12; k++) {
      const puzzle = level.generatePuzzle(level, 8, 6, `kelp-${k}`, null);
      expect(puzzle.startItems).toContain('sea_kelp');
      expect(puzzle.puzzleEntities.filter((e) => e.isPreset).map((e) => e.reward)).not.toContain('sea_kelp');
      expect(measureDifficulty(puzzle, level).traps).toBe(2);
    }
  });

  it('Under the Sea: the steps setting is a choice between the four puzzles', () => {
    const spec = getLevelSettingsSpec('underwater');
    const stepsKnob = spec.editor.knobs.find((k) => k.key === 'targetSteps');
    expect(stepsKnob.choice.options.map((o) => o.presetId)).toEqual(['easy', 'normal', 'hard', 'expert']);
    for (const { value, presetId } of stepsKnob.choice.options) expect(underwaterTierOf(value).id).toBe(presetId);
    // Settings saved before: 3 and 5 always gave the Easy and the Normal puzzle.
    expect([3, 4, 5, 6, 7, 8].map((steps) => spec.editor.read(settingsOf(steps, 1)).values.targetSteps)).toEqual([4, 4, 6, 6, 7, 8]);
    for (const dict of Object.values(STRINGS)) {
      expect(dict.knobs[stepsKnob.choice.labelKey]).toBeTruthy();
    }
    // On the wrecks, 5 is a puzzle of its own.
    expect(getLevelSettingsSpec('shipwreck').editor.read(settingsOf(5, 1)).values.targetSteps).toBe(5);
  });
});
