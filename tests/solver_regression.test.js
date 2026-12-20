import { describe, it, expect } from 'vitest';
import { assessPuzzleDifficulty, solvePuzzle } from '../src/logic/solver.js';

describe('Solver Comprehensive Regression Suite', () => {
  const dummyLevel = {
    mechanics: { hasTransformation: false }
  };

  it('solves simple 1-step direct requirement', () => {
    const startItems = ['apple'];
    const entities = [
      { id: 'troll', requires: ['apple'], reqType: 'AND', reward: 'key', zone: 1, isGatekeeper: false }
    ];
    const solution = solvePuzzle(startItems, entities, 'troll', dummyLevel);
    expect(solution).not.toBeNull();
    expect(solution.path).toHaveLength(1);
    expect(solution.path[0].entityId).toBe('troll');
    expect(solution.path[0].usedItems).toEqual(['apple']);
  });

  it('solves multi-step chain with intermediate rewards', () => {
    const startItems = ['apple'];
    const entities = [
      { id: 'baker', requires: ['apple'], reqType: 'AND', reward: 'bread', zone: 1, isGatekeeper: false },
      { id: 'knight', requires: ['bread'], reqType: 'AND', reward: 'shield', zone: 1, isGatekeeper: false },
      { id: 'dragon', requires: ['shield'], reqType: 'AND', reward: 'treasure', zone: 1, isGatekeeper: false }
    ];
    const solution = solvePuzzle(startItems, entities, 'dragon', dummyLevel);
    expect(solution).not.toBeNull();
    expect(solution.path).toHaveLength(3);
    expect(solution.path.map(p => p.entityId)).toEqual(['baker', 'knight', 'dragon']);
  });

  it('handles OR requirements properly', () => {
    const startItems = ['gem'];
    const entities = [
      { id: 'wizard', requires: ['wand', 'gem'], reqType: 'OR', reward: 'potion', zone: 1, isGatekeeper: false }
    ];
    const solution = solvePuzzle(startItems, entities, 'wizard', dummyLevel);
    expect(solution).not.toBeNull();
    expect(solution.path).toHaveLength(1);
    expect(solution.path[0].itemId).toBe('gem');
  });

  it('handles AND requirements with multiple required items', () => {
    const startItems = ['key1', 'key2'];
    const entities = [
      { id: 'vault', requires: ['key1', 'key2'], reqType: 'AND', reward: 'gold', zone: 1, isGatekeeper: false }
    ];
    const solution = solvePuzzle(startItems, entities, 'vault', dummyLevel);
    expect(solution).not.toBeNull();
    expect(solution.path).toHaveLength(1);
    expect(solution.path[0].usedItems).toEqual(expect.arrayContaining(['key1', 'key2']));
  });

  it('respects zone locking by gatekeepers', () => {
    const startItems = ['apple'];
    const entities = [
      { id: 'gate', requires: ['apple'], reqType: 'AND', reward: null, zone: 1, unlocksZones: [2], isGatekeeper: true },
      { id: 'miner', requires: ['bread'], reqType: 'AND', reward: 'gold', zone: 2, isGatekeeper: false }
    ];
    // Cannot reach zone 2 without unlocking gatekeeper first
    const solutionNoGate = solvePuzzle(['bread'], entities, 'miner', dummyLevel);
    expect(solutionNoGate).toBeNull();

    // With apple + bread, can unlock gate then trade with miner
    const solutionWithBoth = solvePuzzle(['apple', 'bread'], entities, 'miner', dummyLevel);
    expect(solutionWithBoth).not.toBeNull();
    expect(solutionWithBoth.path).toHaveLength(2);
    expect(solutionWithBoth.path[0].entityId).toBe('gate');
    expect(solutionWithBoth.path[1].entityId).toBe('miner');
  });

  it('respects inventory limit of 4 unique items', () => {
    // Start with 4 items; trading for a new 5th unique item without consuming is disallowed
    const startItems = ['item1', 'item2', 'item3', 'item4'];
    const entities = [
      { id: 'freebie', requires: [], reqType: 'AND', reward: 'item5', zone: 1, isGatekeeper: false }
    ];
    const solution = solvePuzzle(startItems, entities, 'freebie', dummyLevel);
    // Cannot collect item5 because inventory is full (4 items) and none consumed
    expect(solution).toBeNull();
  });

  it('solves transformation puzzle in underwater realm', () => {
    const levelWithTransform = {
      mechanics: { hasTransformation: true }
    };
    const startItems = ['fish', 'gold'];
    const entities = [
      { id: 'sea_witch', requires: ['fish'], reqType: 'AND', reward: null, zone: 1, isGatekeeper: false },
      { id: 'deep_clam', requires: ['gold'], reqType: 'AND', reward: null, zone: 2, isGoal: true, isGatekeeper: false }
    ];

    const solution = solvePuzzle(startItems, entities, 'deep_clam', levelWithTransform);
    expect(solution).not.toBeNull();
    expect(solution.path.map(p => p.entityId)).toContain('sea_witch');
    expect(solution.path.map(p => p.entityId)).toContain('deep_clam');
  });

  it('returns null for impossible cycles or missing requirements', () => {
    const startItems = ['rock'];
    const entities = [
      { id: 'e1', requires: ['sword'], reqType: 'AND', reward: 'shield', zone: 1, isGatekeeper: false },
      { id: 'e2', requires: ['shield'], reqType: 'AND', reward: 'sword', zone: 1, isGatekeeper: false }
    ];
    const solution = solvePuzzle(startItems, entities, 'e2', dummyLevel);
    expect(solution).toBeNull();
  });

  it('does not prune valid solutions when a non-pickaxe preset would prematurely fill the 4th inventory slot', () => {
    // Player starts with 3 items: a, b, c.
    // Zone 1 has a mushroom preset (reward: 'mushroom') AND an entity e1 that requires ['a'] and rewards ['d', 'e'] via chain,
    // or e1 requires ['a'] -> rewards 'd', e2 requires ['b'] -> rewards 'e', goal requires ['d', 'e', 'mushroom'].
    // Specifically: if mushroom is forced first, inventory becomes [a, b, c, mushroom] (4 unique items).
    // Now suppose entity 'miner' requires [] (free pickup or trade that needs an empty slot) -> rewards 'key',
    // and goal requires ['a', 'b', 'c', 'key']!
    // If mushroom is forced into slot 4, 'miner' cannot give 'key' because inventory has 4 unique items [a, b, c, mushroom].
    // Delaying or skipping mushroom allows picking up 'key' and solving 'goal'.
    const startItems = ['a', 'b', 'c'];
    const entities = [
      { id: 'preset_mush', isPreset: 'mushroom', requires: [], reqType: 'AND', reward: 'mushroom', zone: 1, isGatekeeper: false },
      { id: 'free_key', requires: [], reqType: 'AND', reward: 'key', zone: 1, isGatekeeper: false },
      { id: 'vault', requires: ['a', 'b', 'c', 'key'], reqType: 'AND', reward: 'treasure', zone: 1, isGatekeeper: false }
    ];
    const solution = solvePuzzle(startItems, entities, 'vault', dummyLevel);
    expect(solution).not.toBeNull();
    expect(solution.path.map(p => p.entityId)).toContain('vault');
  });

  it('ignores non-reward presets like bubble vents and preserves transformation state across preset pickups', () => {
    const levelWithTransform = {
      mechanics: { hasTransformation: true }
    };
    const startItems = ['fish'];
    const entities = [
      { id: 'vent_1', isPreset: 'bubble_vent', requires: [], reqType: 'AND', reward: null, zone: 1, isGatekeeper: false },
      { id: 'sea_witch', requires: ['fish'], reqType: 'AND', reward: null, zone: 1, isGatekeeper: false },
      { id: 'preset_pick', isPreset: 'pickaxe', requires: [], reqType: 'AND', reward: 'pickaxe', zone: 2, isGatekeeper: false },
      { id: 'deep_clam', requires: ['pickaxe'], reqType: 'AND', reward: null, zone: 2, isGoal: true, isGatekeeper: false }
    ];
    const solution = solvePuzzle(startItems, entities, 'deep_clam', levelWithTransform);
    expect(solution).not.toBeNull();
    expect(solution.path.map(p => p.entityId)).not.toContain('vent_1');
    expect(solution.path.map(p => p.entityId)).toEqual(['sea_witch', 'preset_pick', 'deep_clam', 'sea_witch']);
  });

  it('integrates O(1) roaming boat trade (fish -> boatOfferedItem) in underwater level', () => {
    const underwaterLevel = {
      mechanics: {
        hasTransformation: true,
        hasSchoolsOfFish: true
      }
    };
    const startItems = ['comb', 'shell'];
    const entities = [
      { id: 'sea_witch', requires: ['comb', 'shell'], reqType: 'AND', reward: null, zone: 2, isGatekeeper: false },
      { id: 'clam_3', requires: ['locket'], reqType: 'OR', reward: 'crown', zone: 3, isGoal: true, isGatekeeper: false }
    ];
    // Without boatOfferedItem, locket is unobtainable
    expect(solvePuzzle(startItems, entities, 'clam_3', underwaterLevel)).toBeNull();

    // With boatOfferedItem: 'locket', solver uses roaming_boat to trade fish -> locket
    const solution = solvePuzzle(startItems, entities, 'clam_3', underwaterLevel, { boatOfferedItem: 'locket' });
    expect(solution).not.toBeNull();
    const boatStep = solution.path.find(p => p.isBoatTrade);
    expect(boatStep).toBeDefined();
    expect(boatStep.isEnvironmentAction).toBe(true);
    expect(boatStep.itemId).toBe('locket');
  });

  it('requires Sea Witch returnRequires tribute before untransforming after vault victory', () => {
    const underwaterLevel = {
      mechanics: {
        hasTransformation: true,
        hasSchoolsOfFish: true
      }
    };
    const entitiesWithoutTributeSource = [
      { id: 'mermaid_1', requires: ['comb'], reqType: 'OR', reward: 'mermaid_voice', zone: 1 },
      { id: 'mermaid_2', requires: ['boot'], reqType: 'OR', reward: 'mermaid_voice', zone: 2 },
      { id: 'mermaid_3', requires: ['mirror'], reqType: 'OR', reward: 'mermaid_voice', zone: 2 },
      {
        id: 'sea_witch',
        requires: ['mermaid_voice', 'mermaid_voice', 'mermaid_voice'],
        returnRequires: ['abyssal_pearl'],
        reqType: 'AND',
        reward: null,
        zone: 2
      },
      { id: 'sunken_vault', requires: ['starfish'], reqType: 'AND', reward: 'crown', zone: 3, isGoal: true }
    ];

    // Impossible without source for 'abyssal_pearl'
    expect(
      solvePuzzle(['starfish'], entitiesWithoutTributeSource, 'sunken_vault', underwaterLevel, {
        boatOfferedItems: ['comb', 'boot', 'mirror']
      })
    ).toBeNull();

    const fullEntities = [
      ...entitiesWithoutTributeSource,
      { id: 'preset_kelp_0', isPreset: 'kelp', requires: [], reqType: 'AND', reward: 'sea_kelp', zone: 3 },
      { id: 'clam_0', requires: ['sea_kelp'], reqType: 'OR', reward: 'abyssal_pearl', zone: 3 }
    ];

    const sol = solvePuzzle(['starfish'], fullEntities, 'sunken_vault', underwaterLevel, {
      boatOfferedItems: ['comb', 'boot', 'mirror'],
      boatTradeMap: { comb: 'fish', boot: 'fish', mirror: 'gold_fish' }
    });
    expect(sol).not.toBeNull();
    const returnStep = sol.path.find(p => p.entityId === 'sea_witch' && p.isReturnTrip);
    expect(returnStep).toBeDefined();
    expect(returnStep.usedItems).toEqual(['abyssal_pearl']);
    const mirrorTrade = sol.path.find(p => p.isBoatTrade && p.itemId === 'mirror');
    expect(mirrorTrade.reqItem).toBe('gold_fish');
  });

  it('solves Giant Octopus 8-item recipe with repeatable boat/fish counts, surfacing Merman revert, and free Sea Witch re-transform', () => {
    const underwaterLevel = {
      mechanics: {
        hasTransformation: true,
        hasSchoolsOfFish: true
      }
    };
    const krakenEntities = [
      { id: 'mermaid_1', requires: ['comb'], reqType: 'OR', reward: 'mermaid_voice', zone: 2 },
      { id: 'mermaid_2', requires: ['boot'], reqType: 'OR', reward: 'mermaid_voice', zone: 2 },
      { id: 'mermaid_3', requires: ['mirror'], reqType: 'OR', reward: 'mermaid_voice', zone: 2 },
      {
        id: 'sea_witch',
        requires: ['mermaid_voice', 'mermaid_voice', 'mermaid_voice'],
        reqType: 'AND',
        reward: null,
        zone: 2
      },
      { id: 'preset_kelp_0', isPreset: 'kelp', requires: [], reqType: 'AND', reward: 'sea_kelp', zone: 3 },
      { id: 'clam_0', requires: ['sea_kelp'], reqType: 'OR', reward: 'pearl', rewardCount: 2, zone: 3 },
      {
        id: 'giant_octopus',
        requires: ['fish', 'fish', 'fish', 'comb', 'comb', 'starfish', 'pearl', 'pearl'],
        reqType: 'AND',
        reward: null,
        zone: 3,
        isGoal: true
      }
    ];

    const sol = solvePuzzle(['starfish'], krakenEntities, 'giant_octopus', underwaterLevel, {
      boatOfferedItems: ['comb', 'boot', 'mirror'],
      boatTradeMap: { comb: 'fish', boot: 'fish', mirror: 'gold_fish' }
    });
    expect(sol).not.toBeNull();
    const boatCombTrades = sol.path.filter(p => p.isBoatTrade && p.itemId === 'comb');
    expect(boatCombTrades.length).toBeGreaterThanOrEqual(2);
    expect(sol.path.some(p => p.entityId === 'sea_witch')).toBe(true);
    expect(sol.path[sol.path.length - 1].entityId).toBe('giant_octopus');
    // Surfacing for boat trades preserves unlocked/transformed Merman form without extra Witch revisits
    expect(sol.path.filter(p => p.entityId === 'sea_witch')).toHaveLength(1);
  });

  it('unlocks gatekeeper source zone on reverse access across loops (matching computeUnlockedZones)', () => {
    // Zone 1 has an open connection to Zone 3; Zone 2 is behind a gate between Zone 2 <-> Zone 3.
    // Approaching from Zone 3 (reverse access) unlocks Zone 2!
    const entities = [
      { id: 'bridge_to_3', requires: ['rope'], reqType: 'AND', reward: null, zone: 1, unlocksZones: [3], isGatekeeper: true },
      { id: 'reverse_gate', requires: ['pickaxe'], reqType: 'AND', reward: null, zone: 2, unlocksZones: [3], isGatekeeper: true },
      { id: 'goal_in_2', requires: ['gem'], reqType: 'AND', reward: null, zone: 2, isGoal: true }
    ];
    const sol = solvePuzzle(['rope', 'pickaxe', 'gem'], entities, 'goal_in_2', dummyLevel);
    expect(sol).not.toBeNull();
    expect(sol.path.map(p => p.entityId)).toEqual(['bridge_to_3', 'reverse_gate', 'goal_in_2']);
  });

  it('assessPuzzleDifficulty scores linear forward chains lower than trap/backtrack/multi-req puzzles', () => {
    const linearEntities = [
      { id: 't1', requires: ['a'], reqType: 'AND', reward: 'b', zone: 1, x: 50, y: 20 },
      { id: 't2', requires: ['b'], reqType: 'AND', reward: 'c', zone: 1, x: 50, y: 50 },
      { id: 'gate', requires: ['c'], reqType: 'AND', reward: null, zone: 1, unlocksZones: [2], isGatekeeper: true, gateType: 'guardian', x: 50, y: 80 },
      { id: 'goal', requires: [], reqType: 'AND', reward: null, zone: 2, isPreset: 'treasure', isGoal: true, x: 50, y: 120 }
    ];
    const linearReport = assessPuzzleDifficulty(['a'], linearEntities, 'goal', dummyLevel, { campPos: { x: 50, y: 10 } });
    expect(linearReport.solvable).toBe(true);
    expect(linearReport.greedySolvable).toBe(true);
    expect(linearReport.fatalTrapCount).toBe(0);
    expect(linearReport.multiReqGateCount).toBe(0);

    // Non-linear puzzle: Zone 1 has a fatal decoy stealing 'a' AND a shallow trader requiring 'd' obtained deep in Zone 2,
    // plus a 2-item Cave Troll requiring ['c', 'e'].
    const richEntities = [
      { id: 'trap_decoy', requires: ['a'], reqType: 'AND', reward: 'junk', zone: 1, x: 40, y: 20 },
      { id: 'deep_fetch', requires: ['a'], reqType: 'AND', reward: 'd', zone: 1, x: 50, y: 110 },
      { id: 'backtrack_hub', requires: ['d'], reqType: 'AND', reward: 'e', zone: 1, x: 50, y: 25 },
      { id: 'troll', requires: ['b', 'e'], reqType: 'AND', reward: null, zone: 1, unlocksZones: [2], isGatekeeper: true, gateType: 'guardian', x: 50, y: 130 },
      { id: 'goal', requires: [], reqType: 'AND', reward: null, zone: 2, isPreset: 'treasure', isGoal: true, x: 50, y: 170 }
    ];
    const richReport = assessPuzzleDifficulty(['a', 'b'], richEntities, 'goal', dummyLevel, { campPos: { x: 50, y: 10 } });
    expect(richReport.solvable).toBe(true);
    expect(richReport.greedySolvable).toBe(false);
    expect(richReport.greedyTrapCount).toBeGreaterThanOrEqual(1);
    expect(richReport.fatalTrapCount).toBeGreaterThanOrEqual(1);
    expect(richReport.backtrackCount).toBeGreaterThanOrEqual(1);
    expect(richReport.multiReqGateCount).toBe(1);
    expect(richReport.score).toBeGreaterThan(linearReport.score + 30);
  });

  it('supports segmented rock gem-peeking (1 pickaxe), crate pickups, and mustPeekRockIds verification', () => {
    const caveStub = { mechanics: { isCaveType: true, hasPickaxe: true, isVertical: true } };
    const entities = [
      {
        id: 'crate_pick',
        isPreset: 'pickaxe',
        containerType: 'crate',
        requires: [],
        reqType: 'AND',
        reward: 'pickaxe',
        rewardCount: 3,
        zone: 1
      },
      {
        id: 'empty_crate_1',
        isPreset: 'empty_crate',
        containerType: 'crate',
        requires: [],
        reqType: 'AND',
        reward: null,
        zone: 1
      },
      {
        id: 'spur_rock',
        isGatekeeper: true,
        gateType: 'rock',
        requires: ['pickaxe'],
        reqType: 'AND',
        reward: null,
        zone: 1,
        unlocksZones: [2],
        maxPhases: 1,
        requiredAdjacent: 2,
        rockSegments: [{ index: 0 }, { index: 1, reward: 'emerald' }, { index: 2 }, { index: 3 }]
      },
      {
        id: 'main_rock',
        isGatekeeper: true,
        gateType: 'rock',
        requires: ['pickaxe'],
        reqType: 'AND',
        reward: null,
        zone: 1,
        unlocksZones: [3],
        maxPhases: 1,
        requiredAdjacent: 2,
        rockSegments: [{ index: 0 }, { index: 1 }, { index: 2 }, { index: 3 }]
      },
      {
        id: 'troll_gate',
        isGatekeeper: true,
        gateType: 'guardian',
        requires: ['emerald'],
        reqType: 'AND',
        reward: null,
        zone: 3,
        unlocksZones: [4]
      },
      {
        id: 'vault_treasure',
        isPreset: 'treasure',
        isGoal: true,
        requires: [],
        reqType: 'AND',
        reward: null,
        zone: 4
      }
    ];

    // Optimal path mines 1 segment of spur_rock for emerald (1 pickaxe) + breaks 2 segments of main_rock (2 pickaxes)
    // and leaves 1 spare pickaxe — so peeking spur_rock works cleanly, while 2 pickaxes total would fail peek check
    const sol = solvePuzzle([], entities, 'vault_treasure', caveStub);
    expect(sol).not.toBeNull();
    const spurSteps = sol.path.filter(s => s.entityId === 'spur_rock');
    expect(spurSteps).toHaveLength(1);
    expect(spurSteps[0].segmentIndex).toBe(1);
    expect(sol.steps).toBe(2); // 1 for emerald gem + 1 for troll_gate

    // With 3 total pickaxes and no gem on spur_rock, mustPeekRockIds requires 1 spare pickaxe to peek spur_rock
    const noGemSpur = entities.map(e =>
      e.id === 'spur_rock'
        ? { ...e, rockSegments: [{ index: 0 }, { index: 1 }, { index: 2 }, { index: 3 }] }
        : e.id === 'troll_gate'
          ? { ...e, requires: ['bone'] }
          : e.id === 'crate_pick'
            ? { ...e, rewardCount: 2 }
            : e
    );
    expect(solvePuzzle(['bone'], noGemSpur, 'vault_treasure', caveStub)).not.toBeNull();
    expect(solvePuzzle(['bone'], noGemSpur, 'vault_treasure', caveStub, { mustPeekRockIds: ['spur_rock'] })).toBeNull();

    const withPeekSpare = noGemSpur.map(e => (e.id === 'crate_pick' ? { ...e, rewardCount: 3 } : e));
    const peekSol = solvePuzzle(['bone'], withPeekSpare, 'vault_treasure', caveStub, { mustPeekRockIds: ['spur_rock'] });
    expect(peekSol).not.toBeNull();
    expect(peekSol.path.some(s => s.entityId === 'spur_rock')).toBe(true);
  });

  it('does not misclassify exhausted trap probes as fatal traps in assessPuzzleDifficulty', () => {
    // At step 0, player can take either a solvable side trade (which needs >2 states to reach the goal)
    // or the direct main trade. With maxProbeStates: 1, the side trade exhausts its probe budget
    // and must NOT be counted as a proven fatal trap.
    const entities = [
      { id: 'side_a', requires: ['a'], reqType: 'AND', reward: 'x1', zone: 1, x: 30, y: 20 },
      { id: 'side_b', requires: ['x1'], reqType: 'AND', reward: 'x2', zone: 1, x: 30, y: 40 },
      { id: 'side_c', requires: ['x2'], reqType: 'AND', reward: 'key', zone: 1, x: 30, y: 60 },
      { id: 'main_direct', requires: ['a'], reqType: 'AND', reward: 'key', zone: 1, x: 70, y: 20 },
      { id: 'gate', requires: ['key'], reqType: 'AND', reward: null, zone: 1, unlocksZones: [2], isGatekeeper: true, gateType: 'guardian', x: 50, y: 90 },
      { id: 'goal', requires: [], reqType: 'AND', reward: null, zone: 2, isPreset: 'treasure', isGoal: true, x: 50, y: 120 }
    ];
    const report = assessPuzzleDifficulty(['a'], entities, 'goal', dummyLevel, {
      campPos: { x: 50, y: 10 },
      maxProbeStates: 1
    });
    expect(report.solvable).toBe(true);
    expect(report.fatalTrapCount).toBe(0);

    // By contrast, a genuine dead-end trap exhausts the queue cleanly and IS counted as fatal.
    const deadEndEntities = [
      { id: 'fatal_decoy', requires: ['a'], reqType: 'AND', reward: 'junk', zone: 1, x: 30, y: 20 },
      { id: 'main_direct', requires: ['a'], reqType: 'AND', reward: 'key', zone: 1, x: 70, y: 20 },
      { id: 'gate', requires: ['key'], reqType: 'AND', reward: null, zone: 1, unlocksZones: [2], isGatekeeper: true, gateType: 'guardian', x: 50, y: 90 },
      { id: 'goal', requires: [], reqType: 'AND', reward: null, zone: 2, isPreset: 'treasure', isGoal: true, x: 50, y: 120 }
    ];
    const deadEndReport = assessPuzzleDifficulty(['a'], deadEndEntities, 'goal', dummyLevel, {
      campPos: { x: 50, y: 10 }
    });
    expect(deadEndReport.fatalTrapCount).toBeGreaterThanOrEqual(1);
  });

  it('routes fish and boat states through the heap queue when a sectioned portal is present', () => {
    const portalWaterLevel = {
      id: 'test_portal_water',
      mechanics: { hasFish: true, hasSchoolsOfFish: true }
    };
    const entities = [
      {
        id: 'portal_gate',
        zone: 1,
        isGatekeeper: true,
        isGoal: true,
        reqType: 'AND',
        requires: ['pearl'],
        portalSections: [{ index: 0, requiredItem: 'pearl' }]
      }
    ];
    // Fish must be caught via environment action (previously pushed directly to `queue` and dropped when sectionedPortalEntity existed)
    // and then traded via boat for `pearl`.
    const sol = solvePuzzle([], entities, 'portal_gate', portalWaterLevel, {
      boatOfferedItems: ['pearl'],
      boatTradeMap: { pearl: 'fish' },
      maxUnique: 2
    });
    expect(sol).not.toBeNull();
    expect(sol.path.some(s => s.isEnvironmentAction && s.isBoatTrade && s.itemId === 'pearl')).toBe(true);
    expect(sol.path.some(s => s.entityId === 'portal_gate')).toBe(true);
  });
});
