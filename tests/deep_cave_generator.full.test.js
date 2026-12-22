// Slow because Hard and Expert caves take 0.1-0.5 s each to generate and verify. Cheaper ones: deep_cave_generator.test.js.
// The checks that every cave must pass are in generator_fuzz.full.test.js.
import { describe, it, expect } from 'vitest';
import deepCave from '../src/levels/deep_cave/definition.ts';
import { generateDeepCavePuzzle } from '../src/levels/deep_cave/generator.js';
import { DEEP_CAVE_PRESETS } from '../src/levels/deep_cave/presets.js';
import { solvePuzzle } from '../src/logic/solver.js';

describe('Phase 3: Deep Cave Puzzle-First Generator', () => {
  it('never assigns reward items to Cave Trolls or other gatekeepers across custom and regression seeds', () => {
    const regressionCases = [
      { settings: { ...DEEP_CAVE_PRESETS.hard }, seed: 'dc-1794672823851-154821' },
      { settings: { ...DEEP_CAVE_PRESETS.normal, rows: 5, branchingFactor: 2 }, seed: 'custom-gatekeeper-1' },
      { settings: { ...DEEP_CAVE_PRESETS.expert, encounterCount: 3 }, seed: 'custom-gatekeeper-2' }
    ];
    for (const { settings, seed } of regressionCases) {
      const p = generateDeepCavePuzzle(deepCave, settings, null, seed);
      for (const ent of p.puzzleEntities) {
        if (ent.isGatekeeper) {
          expect(ent.reward).toBeNull();
        }
      }
      const sol = solvePuzzle(p.startItems, p.puzzleEntities, p.goalEntityId, deepCave, { maxStates: 6000 });
      expect(sol).not.toBeNull();
    }
  });

  it('produces non-linear hard/expert puzzles with multi-item trolls, backtracking, greedy traps, and maze loops', () => {
    let totalLoops = 0;
    for (let i = 0; i < 2; i++) {
      const hardP = generateDeepCavePuzzle(deepCave, DEEP_CAVE_PRESETS.hard, null, `nonlinear-hard-${i}`);
      expect(hardP.difficulty).toBeDefined();
      expect(hardP.difficulty.greedySolvable).toBe(false);
      expect(hardP.difficulty.fatalTrapCount).toBeGreaterThanOrEqual(1);
      expect(hardP.difficulty.backtrackCount).toBeGreaterThanOrEqual(1);
      expect(hardP.difficulty.multiReqGateCount).toBeGreaterThanOrEqual(1);

      const multiReqTrolls = hardP.puzzleEntities.filter(
        e => e.isGatekeeper && e.gateType === 'guardian' && (e.requires?.length || 0) >= 2
      );
      expect(multiReqTrolls.length).toBeGreaterThanOrEqual(1);
      totalLoops += hardP.diagnostics?.loopCount || 0;
    }
    expect(totalLoops).toBeGreaterThanOrEqual(1);

    const expertP = generateDeepCavePuzzle(deepCave, DEEP_CAVE_PRESETS.expert, null, 'nonlinear-expert-check');
    expect(expertP.difficulty.greedySolvable).toBe(false);
    expect(expertP.difficulty.backtrackCount).toBeGreaterThanOrEqual(2);
    expect(expertP.difficulty.score).toBeGreaterThanOrEqual(75);
  });

  it('supports wider horizontal scrolling caves (cols=4 on hard/expert, cols=5 custom) with isotropic room dimensions', () => {
    const hardP = generateDeepCavePuzzle(deepCave, DEEP_CAVE_PRESETS.hard, null, 'wide-hard-check');
    expect(hardP.geometry.worldWidth).toBeCloseTo(400 / 3, 2);
    expect(hardP.settings.cols).toBe(4);
    const hardSol = solvePuzzle(hardP.startItems, hardP.puzzleEntities, hardP.goalEntityId, deepCave, { maxStates: 6000 });
    expect(hardSol).not.toBeNull();

    const wideCustom = generateDeepCavePuzzle(
      deepCave,
      { ...DEEP_CAVE_PRESETS.normal, cols: 5, rows: 4, branchingFactor: 3 },
      null,
      'wide-custom-5cols'
    );
    expect(wideCustom.geometry.worldWidth).toBeCloseTo(500 / 3, 2);
    const customSol = solvePuzzle(wideCustom.startItems, wideCustom.puzzleEntities, wideCustom.goalEntityId, deepCave, { maxStates: 6000 });
    expect(customSol).not.toBeNull();
  });

  it('decouples Mushroom Grotto resources from its immediate entrance vestibule', () => {
    let checkedGrottos = 0;
    for (let i = 0; i < 3; i++) {
      const p = generateDeepCavePuzzle(deepCave, DEEP_CAVE_PRESETS.hard, null, `grotto-sep-${i}`);
      const grottoRock = p.puzzleEntities.find(e => e.id?.startsWith('grotto_rock_'));
      if (!grottoRock) continue;
      checkedGrottos++;
      const mushroomPickups = p.puzzleEntities.filter(e => e.reward === 'mushroom');
      expect(mushroomPickups.length).toBeGreaterThanOrEqual(1);
      // Every creature/gate requiring 'mushroom' must be outside the rock's entrance zone and separated from it
      const consumers = p.puzzleEntities.filter(e => e.requires?.includes('mushroom'));
      expect(consumers.length).toBeGreaterThanOrEqual(1);
      for (const consumer of consumers) {
        expect(consumer.zone).not.toBe(grottoRock.zone);
        expect(Math.hypot(consumer.x - grottoRock.x, consumer.y - grottoRock.y)).toBeGreaterThan(25);
      }
    }
    expect(checkedGrottos).toBeGreaterThanOrEqual(1);
  });

  it('unifies segmented 4-rock barricades, rock-embedded gems, crates/mounds, and off-path peek resilience in deep_cave', () => {
    let totalRockGates = 0;
    let totalEmbeddedGems = 0;
    let totalCrates = 0;
    let totalEmptyCrates = 0;

    for (const [presetId, preset] of Object.entries(DEEP_CAVE_PRESETS)) {
      const p = generateDeepCavePuzzle(deepCave, preset, null, `unified-cave-${presetId}`);
      const rockGates = p.puzzleEntities.filter(e => e.isGatekeeper && e.gateType === 'rock');
      totalRockGates += rockGates.length;
      for (const rg of rockGates) {
        expect(rg.rockSegments?.length).toBe(4);
        expect(rg.requiredAdjacent).toBe(2);
        if (rg.rockSegments.some(s => Boolean(s.reward))) {
          totalEmbeddedGems++;
        }
      }

      // All non-mushroom, non-treasure floor presets live inside crates or mounds
      const bareNonMushPresets = p.puzzleEntities.filter(
        e => e.isPreset && !e.isGoal && !e.isTreasure && e.reward !== 'mushroom' && !e.containerType
      );
      expect(bareNonMushPresets).toEqual([]);

      const crates = p.puzzleEntities.filter(e => e.containerType === 'crate');
      const emptyCrates = crates.filter(e => !e.reward);
      totalCrates += crates.length;
      totalEmptyCrates += emptyCrates.length;

      // Verify peek resilience on any reachable off-path rock gates
      const sol = solvePuzzle(p.startItems, p.puzzleEntities, p.goalEntityId, deepCave, { maxStates: 10000 });
      expect(sol).not.toBeNull();
      const solDef = new Set(sol.def);
      const unlockedZ = new Set([1]);
      for (const ent of p.puzzleEntities) {
        if (ent.isGatekeeper && solDef.has(ent.id)) {
          ent.unlocksZones?.forEach(z => unlockedZ.add(z));
        }
      }
      const offPathRocks = rockGates.filter(r => !solDef.has(r.id) && unlockedZ.has(r.zone)).map(r => r.id);
      if (offPathRocks.length > 0) {
        const peekSol = solvePuzzle(p.startItems, p.puzzleEntities, p.goalEntityId, deepCave, {
          maxStates: 10000,
          mustPeekRockIds: offPathRocks
        });
        expect(peekSol).not.toBeNull();
      }
    }

    expect(totalRockGates).toBeGreaterThanOrEqual(4);
    expect(totalEmbeddedGems).toBeGreaterThanOrEqual(1);
    expect(totalCrates).toBeGreaterThanOrEqual(6);
    expect(totalEmptyCrates).toBeGreaterThanOrEqual(4);
  });
});
