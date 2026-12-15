import { createRNG, shuffle, type RNG, type SeedInput } from '../../logic/rng.ts';
import { pickValidReplacementReq, sanitizePuzzleEntities } from '../../logic/rules.ts';
import { solvePuzzle } from '../../logic/solver.ts';
import type {
  EntityTemplate,
  LevelDefinition,
  MapNode,
  PuzzleData,
  PuzzleEntity
} from '../../types/index.ts';
import {
  BRIDGE_GATE_NODE,
  NORTH_COMMON_TRADER_IDS,
  NORTH_RARE_TRADER_IDS,
  NORTH_TRADER_NODES,
  NORTH_TREE_NODE,
  RAFT_GOAL_NODE,
  SOUTH_FORAGE_ITEM_IDS,
  SOUTH_FORAGE_NODES,
  SOUTH_TRADER_IDS,
  SOUTH_TRADER_NODES
} from './data.ts';
import { normalizeRiverSettings } from './presets.ts';

const FORAGE_META: Record<string, { name: string; emoji: string }> = {
  flower: { name: 'Wildflower', emoji: '🌸' },
  apple: { name: 'Orchard Apple', emoji: '🍎' },
  egg: { name: 'Fresh Egg', emoji: '🥚' },
  rope: { name: 'Coiled Rope', emoji: '🪢' }
};

const VILLAGE_GOODS = [
  'bread',
  'cheese',
  'honey',
  'bone',
  'gold',
  'map',
  'flute',
  'lantern'
] as const;

function getTemplate(level: LevelDefinition, id: string): EntityTemplate {
  return level.entities.find(e => e.id === id) || level.entities[0];
}

function pickTemplateAccepting(
  candidates: readonly EntityTemplate[],
  reqItem: string,
  usedIds: Set<string>,
  rng: RNG
): EntityTemplate {
  const unusedMatching = shuffle(
    candidates.filter(t => !usedIds.has(t.id) && t.allowedReqs?.includes(reqItem)),
    rng
  );
  if (unusedMatching.length > 0) return unusedMatching[0];

  const anyUnused = shuffle(candidates.filter(t => !usedIds.has(t.id)), rng);
  if (anyUnused.length > 0) return anyUnused[0];

  const anyMatching = shuffle(
    candidates.filter(t => t.allowedReqs?.includes(reqItem)),
    rng
  );
  return anyMatching[0] || candidates[0];
}

function pickNextGroundedItem(
  pool: readonly string[],
  usedItems: Set<string>,
  forTemplate: EntityTemplate | null,
  excludeItem?: string
): string {
  const preferred = forTemplate?.allowedReqs || pool;
  const freshPreferred = pool.find(
    id => !usedItems.has(id) && id !== excludeItem && preferred.includes(id)
  );
  if (freshPreferred) return freshPreferred;

  const freshAny = pool.find(id => !usedItems.has(id) && id !== excludeItem);
  if (freshAny) return freshAny;

  const fallbackPref = preferred.find(id => id !== excludeItem);
  return fallbackPref || pool.find(id => id !== excludeItem) || 'gold';
}

function buildRiverAttempt(
  level: LevelDefinition,
  targetSteps: number,
  numDiggers: number,
  rng: RNG
): PuzzleData | null {
  const safeSteps = Math.max(3, Math.min(8, Math.round(targetSteps || 5)));
  const clampedDiggers = Math.max(0, Math.min(3, Math.round(numDiggers || 0)));

  const southTemplates = SOUTH_TRADER_IDS.map(id => getTemplate(level, id));
  const dogTemplate = getTemplate(level, 'dog');
  const trollTemplate = getTemplate(level, 'troll');
  const northCommonTemplates = NORTH_COMMON_TRADER_IDS.map(id => getTemplate(level, id));
  const northRareTemplates = NORTH_RARE_TRADER_IDS.map(id => getTemplate(level, id));
  const treeTemplate = getTemplate(level, 'timber_tree');
  const raftTemplate = getTemplate(level, 'raft_dock');

  const southSlots = shuffle([...SOUTH_TRADER_NODES], rng);
  const northSlots = shuffle([...NORTH_TRADER_NODES], rng);

  // Choose which rare North-Bank folklore visitor (if any) appears on this seed
  const includeRare = safeSteps >= 4 && rng() < 0.45;
  const rarePick = includeRare ? shuffle(northRareTemplates, rng)[0] : null;
  const northPool: EntityTemplate[] = rarePick
    ? [...northCommonTemplates, rarePick]
    : [...northCommonTemplates];

  const usedItems = new Set<string>(['axe', 'wood']);
  const usedSouthIds = new Set<string>();
  const usedNorthIds = new Set<string>();
  const goodsPool = shuffle([...VILLAGE_GOODS], rng);

  // 1. Free South-Bank forage spots (0-item start!)
  const foragePool = shuffle([...SOUTH_FORAGE_ITEM_IDS], rng);
  const forageCount = safeSteps <= 4 ? 2 : 3;
  const activeForageNodes = SOUTH_FORAGE_NODES.slice(0, forageCount);
  const forageEntities: PuzzleEntity[] = activeForageNodes.map((node, idx) => {
    const itemId = foragePool[idx % foragePool.length];
    usedItems.add(itemId);
    const meta = FORAGE_META[itemId] || { name: itemId, emoji: '🌿' };
    return {
      id: node.id || `forage_${idx}`,
      name: meta.name,
      emoji: meta.emoji,
      x: node.x,
      y: node.y,
      zone: 1,
      requires: [],
      reqType: 'AND',
      reward: itemId,
      isPreset: true,
      isGatekeeper: false,
      isGoal: false
    };
  });

  // 2. Plan chain lengths across South Bank -> Troll -> North Bank -> Timber Pine -> Raft Dock
  // Total puzzle steps = southChainCount + 1 (Troll) + northChainCount + 1 (Timber Pine) + 1 (Raft Dock)
  const remainingSteps = Math.max(0, safeSteps - 3);
  const southChainLen = Math.max(
    0,
    Math.min(
      southSlots.length - 1,
      safeSteps <= 3 ? 0 : Math.min(3, Math.ceil(remainingSteps * 0.5))
    )
  );
  const northChainLen = Math.max(
    1,
    Math.min(
      northSlots.length - 1,
      Math.max(1, remainingSteps - southChainLen)
    )
  );

  const southEntities: PuzzleEntity[] = [];
  const northEntities: PuzzleEntity[] = [];
  let southCursor = 0;
  let northCursor = 0;
  const consumedZeroStepSources = new Set<string>([forageEntities[0].reward!]);

  // Build South-Bank barter chain feeding into Bridge Troll
  let tollItemA = forageEntities[0].reward!;
  const trollReqsPool = shuffle(trollTemplate.allowedReqs || ['bread', 'fish', 'cheese'], rng);

  if (southChainLen > 0) {
    let curItem = forageEntities[0].reward!;
    for (let i = 0; i < southChainLen; i++) {
      const node = southSlots[southCursor++];
      const isLast = i === southChainLen - 1;
      const tpl = pickTemplateAccepting(southTemplates, curItem, usedSouthIds, rng);
      usedSouthIds.add(tpl.id);

      let outItem: string;
      if (isLast) {
        const tollCandidate = trollReqsPool.find(id => !usedItems.has(id) && id !== curItem);
        outItem = tollCandidate || pickNextGroundedItem(goodsPool, usedItems, trollTemplate, curItem);
      } else {
        outItem = pickNextGroundedItem(goodsPool, usedItems, null, curItem);
      }
      usedItems.add(outItem);

      southEntities.push({
        id: `${tpl.id}_s${i}`,
        name: tpl.name,
        emoji: tpl.emoji,
        x: node.x,
        y: node.y,
        zone: 1,
        requires: [curItem],
        reqType: 'OR',
        reward: outItem,
        isGatekeeper: false,
        isGoal: false
      });
      curItem = outItem;
    }
    tollItemA = curItem;
  }

  // Second toll item for Troll: either River Fish ('fish') or forage item 1 (when safeSteps >= 4)
  const useFishForTroll = safeSteps >= 4 && (forageEntities.length < 3 || rng() < 0.65);
  let tollItemB: string | null = null;
  if (safeSteps >= 4) {
    if (useFishForTroll) {
      tollItemB = 'fish';
      consumedZeroStepSources.add('fish');
    } else if (forageEntities[1]) {
      const secondForage = forageEntities[1].reward!;
      consumedZeroStepSources.add(secondForage);
      if (southCursor < southSlots.length - 1 && safeSteps >= 6) {
        const node = southSlots[southCursor++];
        const tpl = pickTemplateAccepting(southTemplates, secondForage, usedSouthIds, rng);
        usedSouthIds.add(tpl.id);
        const outB = trollReqsPool.find(id => !usedItems.has(id) && id !== secondForage)
          || pickNextGroundedItem(goodsPool, usedItems, trollTemplate, secondForage);
        usedItems.add(outB);
        southEntities.push({
          id: `${tpl.id}_sb`,
          name: tpl.name,
          emoji: tpl.emoji,
          x: node.x,
          y: node.y,
          zone: 1,
          requires: [secondForage],
          reqType: 'OR',
          reward: outB,
          isGatekeeper: false,
          isGoal: false
        });
        tollItemB = outB;
      } else {
        tollItemB = secondForage;
      }
    }
  }

  const trollRequires = tollItemB && tollItemB !== tollItemA ? [tollItemA, tollItemB] : [tollItemA];
  const bridgeGate: PuzzleEntity = {
    id: trollTemplate.id,
    name: trollTemplate.name,
    emoji: trollTemplate.emoji,
    x: BRIDGE_GATE_NODE.x,
    y: BRIDGE_GATE_NODE.y,
    zone: 1,
    isGatekeeper: true,
    gkIdx: 0,
    unlocksZones: [2],
    requires: trollRequires,
    reqType: 'AND',
    reward: null,
    isGoal: false
  };

  // 3. Build North-Bank chains from remaining unconsumed South-Bank sources:
  //    - Branch 1 -> produces 'axe' (to chop Timber Pine for 'wood' x2)
  //    - Branch 2 -> produces 'rope' (when >= 2 unconsumed sources remain, or via safeSteps >= 5)
  const availableZeroSources = [
    ...forageEntities.map(f => f.reward!),
    'fish'
  ].filter(id => !consumedZeroStepSources.has(id));

  const seedForAxe = availableZeroSources[0] || forageEntities[1]?.reward || 'apple';
  const seedForRope = availableZeroSources[1] || null;

  usedItems.add('rope');

  // Split northChainLen between Axe chain (at least 1) and Rope chain (1 when seedForRope is available)
  const ropeSteps = seedForRope && safeSteps >= 5 && northChainLen >= 2 ? 1 : 0;
  const axeSteps = Math.max(1, northChainLen - ropeSteps);

  let curAxeInput = seedForAxe;
  for (let i = 0; i < axeSteps; i++) {
    const node = northSlots[northCursor++];
    const isLast = i === axeSteps - 1;
    const tpl = pickTemplateAccepting(northPool, curAxeInput, usedNorthIds, rng);
    usedNorthIds.add(tpl.id);
    const outItem = isLast ? 'axe' : pickNextGroundedItem(goodsPool, usedItems, null, curAxeInput);
    usedItems.add(outItem);

    northEntities.push({
      id: `${tpl.id}_na${i}`,
      name: tpl.name,
      emoji: tpl.emoji,
      x: node.x,
      y: node.y,
      zone: 2,
      requires: [curAxeInput],
      reqType: 'OR',
      reward: outItem,
      isGatekeeper: false,
      isGoal: false
    });
    curAxeInput = outItem;
  }

  let ropeProvidedViaTrade = false;
  if (ropeSteps > 0 && seedForRope && northCursor < northSlots.length) {
    const node = northSlots[northCursor++];
    const tpl = pickTemplateAccepting(northPool, seedForRope, usedNorthIds, rng);
    usedNorthIds.add(tpl.id);
    northEntities.push({
      id: `${tpl.id}_nr`,
      name: tpl.name,
      emoji: tpl.emoji,
      x: node.x,
      y: node.y,
      zone: 2,
      requires: [seedForRope],
      reqType: 'OR',
      reward: 'rope',
      isGatekeeper: false,
      isGoal: false
    });
    ropeProvidedViaTrade = true;
  } else if (seedForRope && safeSteps >= 4 && southCursor < southSlots.length) {
    // Provide Rope via one South-Bank villager (e.g. Weaver/Fisherman) if available
    const node = southSlots[southCursor++];
    const tpl = pickTemplateAccepting(southTemplates, seedForRope, usedSouthIds, rng);
    usedSouthIds.add(tpl.id);
    southEntities.push({
      id: `${tpl.id}_sr`,
      name: tpl.name,
      emoji: tpl.emoji,
      x: node.x,
      y: node.y,
      zone: 1,
      requires: [seedForRope],
      reqType: 'OR',
      reward: 'rope',
      isGatekeeper: false,
      isGoal: false
    });
    ropeProvidedViaTrade = true;
  }

  // Timber Pine (chop with Axe -> 2 Timber logs)
  const timberTree: PuzzleEntity = {
    id: treeTemplate.id,
    name: treeTemplate.name,
    emoji: treeTemplate.emoji,
    x: NORTH_TREE_NODE.x,
    y: NORTH_TREE_NODE.y,
    zone: 2,
    requires: ['axe'],
    reqType: 'AND',
    reward: 'wood',
    rewardCount: 2,
    isGatekeeper: false,
    isGoal: false
  };

  // Downstream Raft Goal
  const raftRequires = ropeProvidedViaTrade
    ? (safeSteps >= 5 ? ['wood', 'wood', 'rope'] : ['wood', 'rope'])
    : ['wood'];
  const raftGoal: PuzzleEntity = {
    id: raftTemplate.id,
    name: raftTemplate.name,
    emoji: raftTemplate.emoji,
    x: RAFT_GOAL_NODE.x,
    y: RAFT_GOAL_NODE.y,
    zone: 2,
    requires: raftRequires,
    reqType: 'AND',
    reward: null,
    isGoal: true,
    isGatekeeper: false
  };

  // 4. Populate remaining trader slots with grounded non-shortcutting decoys
  const essentialRewards = new Set<string>(['axe', 'wood', 'rope']);
  const essentialInputs = new Set<string>([
    ...consumedZeroStepSources,
    seedForAxe,
    ...(seedForRope ? [seedForRope] : [])
  ]);
  [...southEntities, ...northEntities].forEach(e => {
    if (e.reward) essentialRewards.add(e.reward);
    (e.requires || []).forEach(r => essentialInputs.add(r));
  });
  (bridgeGate.requires || []).forEach(r => essentialInputs.add(r));
  const safeDecoyRewardPool = shuffle(
    goodsPool.filter(id => !essentialRewards.has(id)),
    rng
  );
  const rawDecoyInputs = [...VILLAGE_GOODS, ...SOUTH_FORAGE_ITEM_IDS, 'fish', 'wood'];
  const decoyInputPool = shuffle(
    safeSteps <= 4
      ? rawDecoyInputs.filter(id => !essentialInputs.has(id))
      : rawDecoyInputs,
    rng
  );
  let decoyCursor = 0;

  const makeDecoy = (
    node: MapNode,
    zone: number,
    pool: readonly EntityTemplate[],
    usedIds: Set<string>,
    suffix: string
  ): PuzzleEntity => {
    const unusedTpls = shuffle(pool.filter(t => !usedIds.has(t.id)), rng);
    const tpl = unusedTpls[0] || shuffle([...pool], rng)[0];
    usedIds.add(tpl.id);
    const reward =
      safeDecoyRewardPool[decoyCursor % Math.max(1, safeDecoyRewardPool.length)] ||
      goodsPool[decoyCursor % goodsPool.length];
    decoyCursor++;
    const safeAllowed = safeSteps <= 4
      ? (tpl.allowedReqs || []).filter(r => !essentialInputs.has(r))
      : (tpl.allowedReqs || decoyInputPool);
    const req = pickValidReplacementReq(reward, safeAllowed, decoyInputPool, decoyCursor);
    return {
      id: `${tpl.id}_dec_${suffix}`,
      name: tpl.name,
      emoji: tpl.emoji,
      x: node.x,
      y: node.y,
      zone,
      requires: [req],
      reqType: 'OR',
      reward,
      isGatekeeper: false,
      isGoal: false
    };
  };

  while (southCursor < southSlots.length) {
    southEntities.push(makeDecoy(southSlots[southCursor], 1, southTemplates, usedSouthIds, `s${southCursor}`));
    southCursor++;
  }
  while (northCursor < northSlots.length) {
    northEntities.push(makeDecoy(northSlots[northCursor], 2, northPool, usedNorthIds, `n${northCursor}`));
    northCursor++;
  }

  // 5. Mark up to `clampedDiggers` non-essential/village traders as Village Hounds (`dog`)
  const diggerCandidates = shuffle([...southEntities, ...northEntities], rng);
  for (let d = 0; d < clampedDiggers && d < diggerCandidates.length; d++) {
    const target = diggerCandidates[d];
    target.id = `dog_${d}`;
    target.name = dogTemplate.name;
    target.emoji = dogTemplate.emoji;
    target.isDigger = true;
  }

  const allEntities = sanitizePuzzleEntities(
    [...forageEntities, ...southEntities, bridgeGate, ...northEntities, timberTree, raftGoal],
    level.items
  );

  const solved = solvePuzzle([], allEntities, raftGoal.id, level);
  if (!solved) return null;

  return {
    startItems: [],
    puzzleEntities: allEntities,
    goalEntityId: raftGoal.id,
    solution: solved.path,
    steps: solved.steps,
    levelId: level.id
  };
}

/**
 * Generates a deterministic, solver-verified 2-screen River Crossing puzzle:
 * start with 0 items in the South-Bank village, forage & barter to pass the Bridge Troll,
 * then obtain an Axe + Rope on the North Bank to chop Timber and build the Downstream Raft.
 */
export function generateRiverCrossingPuzzle(
  level: LevelDefinition,
  targetSteps: number | Record<string, any> = 5,
  numDiggers = 1,
  seed: SeedInput = null
): PuzzleData | null {
  const resolved =
    typeof targetSteps === 'object' && targetSteps !== null
      ? normalizeRiverSettings(targetSteps)
      : normalizeRiverSettings({ targetSteps, numDiggers });

  const resolvedSeed = seed ?? `river_${Date.now()}_${Math.floor(Math.random() * 100000)}`;
  const rng = createRNG(resolvedSeed);

  let best: PuzzleData | null = null;
  let bestDiff = Infinity;

  for (let attempt = 0; attempt < 48; attempt++) {
    const candidate = buildRiverAttempt(level, resolved.targetSteps, resolved.numDiggers, rng);
    if (!candidate) continue;

    const diff = Math.abs(candidate.steps - resolved.targetSteps);
    if (candidate.steps >= resolved.targetSteps && candidate.steps <= resolved.targetSteps + 1) {
      return { ...candidate, seed: resolvedSeed };
    }
    if (diff < bestDiff) {
      bestDiff = diff;
      best = { ...candidate, seed: resolvedSeed };
    }
  }

  if (best) return best;
  return buildRiverAttempt(level, 4, resolved.numDiggers, createRNG(`${resolvedSeed}_fallback`));
}
