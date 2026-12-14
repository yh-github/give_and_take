import { describe, expect, it } from 'vitest';
import LEVEL_REGISTRY from '../src/levels/index.ts';
import {
  findSillyFreeItemPairs,
  repairSillyFreeItemPlacements,
  shouldEnforceAntiSilliness
} from '../src/logic/antiSilliness.ts';
import { generateLevelPuzzle } from '../src/logic/generator.ts';
import { HIDING_SPOTS } from '../src/levels/ninja_garden/data.ts';
import { NINJA_GARDEN_PRESETS } from '../src/levels/ninja_garden/presets.ts';

describe('Global non-silliness constraint for free items', () => {
  it('exempts tutorial first levels, single-screen levels, and Easy difficulty', () => {
    expect(shouldEnforceAntiSilliness(LEVEL_REGISTRY.home_island, 7)).toBe(false);
    expect(shouldEnforceAntiSilliness(LEVEL_REGISTRY.river_crossing, 7)).toBe(false);

    const singleScreenMock = {
      ...LEVEL_REGISTRY.ninja_garden,
      id: 'single_screen_mock',
      mechanics: { ...LEVEL_REGISTRY.ninja_garden.mechanics, screens: 1, screensX: 1, useIsotropicCoords: false }
    };
    expect(shouldEnforceAntiSilliness(singleScreenMock, 7, { presetId: 'normal' })).toBe(false);

    expect(shouldEnforceAntiSilliness(LEVEL_REGISTRY.ninja_garden, 4, { presetId: 'easy' })).toBe(false);
    expect(shouldEnforceAntiSilliness(LEVEL_REGISTRY.underwater, 4)).toBe(false);
    expect(shouldEnforceAntiSilliness(LEVEL_REGISTRY.underwater, 6)).toBe(true);
    expect(shouldEnforceAntiSilliness(LEVEL_REGISTRY.shipwreck, 5)).toBe(true);
    expect(shouldEnforceAntiSilliness(LEVEL_REGISTRY.ninja_garden, 5, { presetId: 'normal' })).toBe(true);
    expect(shouldEnforceAntiSilliness(LEVEL_REGISTRY.ninja_garden, 9, { presetId: 'expert' })).toBe(true);
  });

  it('prevents Ninja Garden free pickups from spawning beside traders, hiding spots, or Moon-Gate across Normal/Hard/Expert', () => {
    const level = LEVEL_REGISTRY.ninja_garden;
    const spotMap = new Map(HIDING_SPOTS.map(s => [s.id, s]));

    for (const presetName of ['normal', 'hard', 'expert']) {
      const preset = NINJA_GARDEN_PRESETS[presetName];
      for (let i = 1; i <= 3; i++) {
        const puzzle = generateLevelPuzzle(level, preset.targetSteps, 1, `ns-ng-${presetName}-${i}`, preset);
        expect(puzzle, `${presetName}:${i}`).toBeTruthy();

        const extraPositionsByEntityId = new Map();
        for (const ent of puzzle.puzzleEntities) {
          if (typeof ent.hidingSpotId === 'string') {
            const spot = spotMap.get(ent.hidingSpotId);
            if (spot) extraPositionsByEntityId.set(ent.id, [{ x: spot.x, y: spot.y }]);
          }
        }
        const pairs = findSillyFreeItemPairs(puzzle.puzzleEntities, level, { extraPositionsByEntityId });
        expect(pairs, `${presetName}:${i} silly pairs: ${JSON.stringify(pairs)}`).toHaveLength(0);
      }
    }
  });

  it('repairs synthetic silly placements via compatible same-zone swaps and enforces globally on multi-screen levels', () => {
    const mockLevel = {
      mechanics: { screens: 2.5, screensX: 1, useIsotropicCoords: false }
    };
    const synthetic = [
      { id: 'pick_a', isPreset: 'floor_pickup', isShiny: true, zone: 1, x: 20, y: 20, requires: [], reward: 'ruby' },
      { id: 'pick_b', isPreset: 'floor_pickup', isShiny: true, zone: 1, x: 85, y: 80, requires: [], reward: 'pearl' },
      { id: 'trader_a', zone: 1, x: 23, y: 21, requires: ['ruby'], reward: 'key' },
      { id: 'trader_b', zone: 1, x: 82, y: 79, requires: ['pearl'], reward: 'seal' }
    ];
    expect(findSillyFreeItemPairs(synthetic, mockLevel)).toHaveLength(2);
    const repaired = repairSillyFreeItemPlacements(synthetic, mockLevel);
    expect(repaired).toBe(true);
    expect(findSillyFreeItemPairs(synthetic, mockLevel)).toHaveLength(0);

    // Multi-screen non-Easy underwater & shipwreck puzzles generated globally stay non-silly
    for (const levelId of ['underwater', 'shipwreck']) {
      const level = LEVEL_REGISTRY[levelId];
      const puzzle = generateLevelPuzzle(level, 6, 2, `ns-global-${levelId}`);
      expect(puzzle, levelId).toBeTruthy();
      expect(findSillyFreeItemPairs(puzzle.puzzleEntities, level), levelId).toHaveLength(0);
    }
  });
});
