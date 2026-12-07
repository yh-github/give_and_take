import { createRNG, shuffle, type SeedInput } from '../../logic/rng.ts';
import { sanitizePuzzleEntities } from '../../logic/rules.ts';
import { solvePuzzle } from '../../logic/solver.ts';
import type {
  LevelDefinition,
  PuzzleData,
  PuzzleEntity
} from '../../types/index.ts';
import { ISLAND_GOOD_IDS } from './data.ts';
import { normalizeHomeIslandSettings } from './presets.ts';

function buildChainForHomeIsland(
  level: LevelDefinition,
  steps: number,
  numDiggers: number,
  seed: SeedInput
): PuzzleData | null {
  const rng = createRNG(seed);
  const goalNode = level.mapNodes.find(n => n.isGoal) || { x: 50, y: 21, zone: 1, isGoal: true };
  const traderNodes = shuffle(
    level.mapNodes.filter(n => !n.isGoal && !n.isGatekeeper),
    rng
  );
  const traderTemplates = shuffle(
    level.entities.filter(e => e.id !== 'crab'),
    rng
  );
  const crabTemplate = level.entities.find(e => e.id === 'crab') || {
    id: 'crab',
    name: 'Hermit Crab',
    emoji: '🦀'
  };

  const goodPool = shuffle([...ISLAND_GOOD_IDS], rng);

  // Raft goal entity at the wooden pier
  const raftParts = steps <= 2 ? ['driftwood', 'palm_rope'] : ['driftwood', 'palm_rope', 'sail_cloth'];
  const goalEntity: PuzzleEntity = {
    id: 'raft_dock',
    name: 'Unfinished Raft',
    emoji: '🪵',
    x: goalNode.x,
    y: goalNode.y,
    zone: 1,
    isGoal: true,
    requires: [...raftParts],
    reqType: 'AND',
    reward: null
  };

  // Number of essential trades before reaching the raft dock
  const essentialTradeCount = Math.max(1, Math.min(traderNodes.length, steps - 1));
  const branchCount = raftParts.length; // 2 for steps<=2, 3 for steps>=3

  // Determine how many start items are needed for the active branches
  const startItems: string[] = [];
  const chainSpecs: Array<{ req: string; reward: string }> = [];

  if (steps <= 2) {
    // 1 trade + goal = 2 steps; player starts with one good + palm_rope
    startItems.push(goodPool[0], 'palm_rope');
    chainSpecs.push({ req: goodPool[0], reward: 'driftwood' });
  } else {
    // Up to 3 branches producing driftwood, palm_rope, sail_cloth
    const activeBranches = Math.min(branchCount, essentialTradeCount);
    let poolCursor = 0;
    const branchChains: Array<Array<{ req: string; reward: string }>> = [];

    for (let b = 0; b < activeBranches; b++) {
      const startGood = goodPool[poolCursor++];
      startItems.push(startGood);
      branchChains.push([{ req: startGood, reward: raftParts[b] }]);
    }

    // If steps === 3 (only 2 trades before goal), pre-provide the 3rd raft part
    for (let b = activeBranches; b < raftParts.length; b++) {
      startItems.push(raftParts[b]);
    }

    // Extend branches sequentially to reach essentialTradeCount total trades
    let extraTrades = essentialTradeCount - activeBranches;
    let branchIdx = 0;
    while (extraTrades > 0 && poolCursor < goodPool.length) {
      const targetBranch = branchChains[branchIdx % activeBranches];
      const finalTrade = targetBranch[targetBranch.length - 1];
      const midItem = goodPool[poolCursor++];
      const origReq = finalTrade.req;
      targetBranch.splice(targetBranch.length - 1, 1, { req: origReq, reward: midItem }, { req: midItem, reward: finalTrade.reward });
      extraTrades--;
      branchIdx++;
    }

    for (const branch of branchChains) {
      for (const link of branch) {
        chainSpecs.push(link);
      }
    }
  }

  // Place essential chain traders on shuffled island nodes
  const traderEntities: PuzzleEntity[] = [];
  const usedItems = new Set<string>([...startItems, ...raftParts]);
  chainSpecs.forEach(spec => {
    usedItems.add(spec.req);
    usedItems.add(spec.reward);
  });

  // Shuffle node assignment for chain traders so layout varies by seed
  const assignedNodes = traderNodes.slice(0, chainSpecs.length);
  chainSpecs.forEach((spec, idx) => {
    const node = assignedNodes[idx];
    const tpl = traderTemplates[idx % traderTemplates.length];
    traderEntities.push({
      id: `${tpl.id}_${idx}`,
      name: tpl.name,
      emoji: tpl.emoji,
      x: node.x,
      y: node.y,
      zone: node.zone || 1,
      requires: [spec.req],
      reqType: 'AND',
      reward: spec.reward,
      isGoal: false
    });
  });

  // Populate remaining map nodes with lively optional island villagers (decoy trades using unused items)
  const unusedGoods = goodPool.filter(itemId => !usedItems.has(itemId));
  for (let i = chainSpecs.length; i < traderNodes.length && unusedGoods.length >= 2; i++) {
    const node = traderNodes[i];
    const tpl = traderTemplates[i % traderTemplates.length];
    const decoyReq = unusedGoods.shift()!;
    const decoyReward = unusedGoods.shift()!;
    traderEntities.push({
      id: `${tpl.id}_decoy_${i}`,
      name: tpl.name,
      emoji: tpl.emoji,
      x: node.x,
      y: node.y,
      zone: node.zone || 1,
      requires: [decoyReq],
      reqType: 'AND',
      reward: decoyReward,
      isGoal: false
    });
  }

  // Mark up to `numDiggers` traders as Sand Crabs (specialEntityTemplate: 'crab')
  const clampedDiggers = Math.max(0, Math.min(numDiggers, traderEntities.length));
  if (clampedDiggers > 0) {
    const diggerIndices = shuffle(
      traderEntities.map((_, idx) => idx),
      rng
    ).slice(0, clampedDiggers);
    diggerIndices.forEach((entIdx, diggerNum) => {
      const target = traderEntities[entIdx];
      target.id = `crab_${diggerNum}`;
      target.name = crabTemplate.name;
      target.emoji = crabTemplate.emoji;
      target.isDigger = true;
    });
  }

  const puzzleEntities = sanitizePuzzleEntities([goalEntity, ...traderEntities], level.items);
  const solved = solvePuzzle(startItems, puzzleEntities, goalEntity.id, level);
  if (!solved) return null;

  return {
    startItems,
    puzzleEntities,
    goalEntityId: goalEntity.id,
    solution: solved.path,
    steps: solved.steps,
    levelId: level.id,
    seed: seed ?? null
  };
}

/**
 * Generates a deterministic, solver-verified raft-building puzzle for Home Island.
 */
export function generateHomeIslandPuzzle(
  level: LevelDefinition,
  targetSteps: number | Record<string, any> = 4,
  numDiggers = 0,
  seed: SeedInput = null
): PuzzleData | null {
  const resolved = typeof targetSteps === 'object' && targetSteps !== null
    ? normalizeHomeIslandSettings(targetSteps)
    : normalizeHomeIslandSettings({ targetSteps, numDiggers });

  const resolvedSeed = seed ?? `home_${Date.now()}_${Math.floor(Math.random() * 100000)}`;
  const primary = buildChainForHomeIsland(level, resolved.targetSteps, resolved.numDiggers, resolvedSeed);
  if (primary) return primary;

  return buildChainForHomeIsland(level, 4, 0, `${resolvedSeed}_fallback`);
}
