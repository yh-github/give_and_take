// Slow because it needs many seeds, and Deep Cave and Underground puzzles take 0.1-2 s each to generate.
import { describe, it, expect } from 'vitest';
import deepCave from '../src/levels/deep_cave/definition.ts';
import { generateDeepCavePuzzle } from '../src/levels/deep_cave/generator.js';
import { DEEP_CAVE_PRESETS } from '../src/levels/deep_cave/presets.js';
import {
  DEEP_CAVE_HERO_RADIUS,
  DEEP_CAVE_MIN_ENTITY_DIST,
  DEEP_CAVE_MIN_WALL_MARGIN
} from '../src/constants.js';
import LEVEL_REGISTRY from '../src/levels/logicRegistry.ts';
import { generateLevelPuzzle } from '../src/logic/generator.js';
import { isValidEntityTrade, validateEntitySpacing } from '../src/logic/rules.js';
import { getProceduralObstacleSegments } from '../src/logic/visibility.js';
import { findGlobalPath } from '../src/logic/pathfinding.js';
import { solvePuzzle } from '../src/logic/solver.js';

describe('Extended Multi-Seed Generator Fuzz Suite', () => {
  it('verifies Deep Cave solvability, spacing, navigability, and preset targets across all 4 difficulty presets (5 seeds each)', () => {
    for (const [presetId, preset] of Object.entries(DEEP_CAVE_PRESETS)) {
      for (let i = 0; i < 5; i++) {
        const seed = `preset-${presetId}-${i}`;
        const p = generateDeepCavePuzzle(deepCave, preset, null, seed);

        expect(p.steps).toBeGreaterThanOrEqual(preset.targetSteps);
        expect(p.steps).toBeLessThanOrEqual(preset.targetSteps + 1);

        const sol = solvePuzzle(p.startItems, p.puzzleEntities, p.goalEntityId, deepCave, { maxStates: 6000 });
        expect(sol).not.toBeNull();
        expect(sol.steps).toBe(p.steps);

        // No self-guarded items & gatekeepers never give rewards & anti-silliness: no creature shares a zone with a free required item
        for (const ent of p.puzzleEntities) {
          if (ent.isGatekeeper) {
            expect(ent.reward).toBeNull();
          }
          if (ent.reward) {
            expect(ent.requires || []).not.toContain(ent.reward);
          }
          if (ent.isGatekeeper && ent.gateType === 'guardian') {
            expect(ent.emoji).toBe('🧌');
          }
          if (!ent.isPreset && ent.requires?.length > 0 && ent.gateType !== 'rock' && ent.gateType !== 'chasm') {
            const sameZoneFree = p.puzzleEntities.find(
              other =>
                other.isPreset &&
                (!other.requires || other.requires.length === 0) &&
                other.reward &&
                other.zone === ent.zone &&
                ent.requires.includes(other.reward)
            );
            expect(sameZoneFree).toBeUndefined();
          }
        }

        // Diggers count respects preset (up to available non-gatekeeper traders + decoys)
        const moles = p.puzzleEntities.filter(e => e.id?.startsWith('mole') && !e.isGoal);
        expect(moles.length).toBeLessThanOrEqual(preset.numDiggers);

        // Every floor pickup / preset item must have non-empty name & emoji so it renders visibly
        for (const ent of p.puzzleEntities) {
          if (ent.isPreset || ent.reward) {
            expect(typeof ent.emoji).toBe('string');
            expect(ent.emoji.length).toBeGreaterThan(0);
            expect(typeof ent.name).toBe('string');
            expect(ent.name.length).toBeGreaterThan(0);
          }
        }

        const spacing = validateEntitySpacing(p.puzzleEntities, {
          minEntityDistance: DEEP_CAVE_MIN_ENTITY_DIST,
          wallPolylines: p.geometry.wallPolylines,
          minWallMargin: DEEP_CAVE_MIN_WALL_MARGIN,
          checkAllPairs: true
        });
        expect(spacing.isValid).toBe(true);

        const allGateIds = p.puzzleEntities.filter(e => e.isGatekeeper).map(e => e.id);
        const segs = getProceduralObstacleSegments(p.puzzleEntities, p.geometry, allGateIds);
        const goal = p.puzzleEntities.find(e => e.id === p.goalEntityId);
        const path = findGlobalPath(
          p.geometry.campPos,
          { x: goal.x, y: goal.y },
          segs,
          { width: p.geometry.worldWidth, height: p.geometry.worldHeight },
          p.geometry.obstaclePolygons,
          3,
          { radius: DEEP_CAVE_HERO_RADIUS, maxIters: 4500 }
        );
        expect(path.length).toBeGreaterThan(0);
      }
    }
  }, 60000);

  it('strictly enforces across 15 seeds that no entity ever asks for the item it guards/rewards', () => {
    // Underground: level_check_underground and underground_short check this on the puzzles they generate anyway.
    for (const levelId of ['home_village', 'underwater', 'shipwreck']) {
      const level = LEVEL_REGISTRY[levelId];
      for (let s = 1; s <= 15; s++) {
        const seed = `invariant-test-${levelId}-${s}`;
        const puzzle = generateLevelPuzzle(level, 5, 1, seed);

        expect(puzzle).toBeDefined();
        expect(puzzle.puzzleEntities.length).toBeGreaterThan(0);

        puzzle.puzzleEntities.forEach(ent => {
          if (ent.reward && Array.isArray(ent.requires) && ent.requires.length > 0) {
            expect(ent.requires.includes(ent.reward)).toBe(false);
          }
          expect(isValidEntityTrade(ent)).toBe(true);
        });
      }
    }
  }, 60000);

  it('scales quest chain length with targetSteps (3, 5, 8) and respects numDiggers (0..3) across all 4 levels', () => {
    for (const levelId of ['home_village', 'underground', 'underwater', 'shipwreck']) {
      const level = LEVEL_REGISTRY[levelId];
      const easy = generateLevelPuzzle(level, 3, 0, 'scale-seed');
      const medium = generateLevelPuzzle(level, 5, 2, 'scale-seed');
      const hard = generateLevelPuzzle(level, 8, 3, 'scale-seed');

      expect(easy.steps).toBeGreaterThanOrEqual(3);
      expect(medium.steps).toBeGreaterThanOrEqual(5);
      expect(hard.steps).toBeGreaterThanOrEqual(7);
      expect(hard.steps).toBeGreaterThan(easy.steps);

      const countDiggers = (p) =>
        p.puzzleEntities.filter(
          e => level.specialEntityTemplate && e.id?.startsWith(level.specialEntityTemplate) && !e.isGoal
        ).length;

      expect(countDiggers(easy)).toBe(0);
      // A wreck has one clam for every two steps of the setting (`wreckClamCount`).
      const onWreck = levelId === 'shipwreck';
      expect(countDiggers(medium)).toBe(onWreck ? 1 : 2);
      expect(countDiggers(hard)).toBe(onWreck ? 2 : 3);
    }
  }, 60000);
});
