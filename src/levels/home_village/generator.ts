import { createRNG, shuffle, type RNG, type SeedInput } from '../../logic/rng.ts';
import { pickValidReplacementReq, sanitizePuzzleEntities } from '../../logic/rules.ts';
import { recordAttempt } from '../../logic/generationDiagnostics.ts';
import { solvePuzzle } from '../../logic/solver.ts';
import type {
  EntityTemplate,
  LevelDefinition,
  MapNode,
  PuzzleData,
  PuzzleEntity
} from '../../types/index.ts';
import {
  buildHomeVillageLayout,
  buildHomeVillageNodes,
  NORTH_COMMON_TRADER_IDS,
  NORTH_FORAGE_ITEM_IDS,
  NORTH_RARE_TRADER_IDS,
  SOUTH_FORAGE_ITEM_IDS,
  SOUTH_TRADER_IDS
} from './data.ts';
import { normalizeRiverSettings } from './presets.ts';

const FORAGE_META: Record<string, { name: string; emoji: string }> = {
  flower: { name: 'Wildflower Patch', emoji: '🌸' },
  apple: { name: 'Orchard Apple Tree', emoji: '🍎' },
  mushroom: { name: 'Forest Mushrooms', emoji: '🍄' }
};

// Egg is strictly guarded/traded (never free on ground); Map removed until useful on its own.
const VILLAGE_GOODS = [
  'egg',
  'bread',
  'cheese',
  'honey',
  'bone',
  'gold',
  'flute'
] as const;

/** More goods for the long chains, which would otherwise use up all of the above and leave none for the decoys. */
const EXTRA_GOODS = ['meat', 'hat'] as const;

/** Free as often as the hero likes, so neither asking for one nor giving one changes anything. */
const UNLIMITED_ITEMS: readonly string[] = ['apple', 'fish'];

/** How many traders waste something the solution needs. */
function trapCountFor(steps: number): number {
  if (steps <= 8) return 0;
  if (steps <= 10) return 2;
  return steps <= 12 ? 3 : 4;
}

const RESERVED_RIVER_TOOLS = new Set<string>(['lantern', 'rope', 'axe', 'pickaxe', 'wood', 'map']);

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
  const preferred = (forTemplate?.allowedReqs || pool).filter(id => !RESERVED_RIVER_TOOLS.has(id));
  const freshPreferred = pool.find(
    id => !usedItems.has(id) && id !== excludeItem && preferred.includes(id)
  );
  if (freshPreferred) return freshPreferred;

  const freshAny = pool.find(id => !usedItems.has(id) && id !== excludeItem);
  if (freshAny) return freshAny;

  const fallbackPref = preferred.find(id => id !== excludeItem);
  return fallbackPref || pool.find(id => id !== excludeItem) || 'gold';
}

function buildHomeVillageAttempt(
  level: LevelDefinition,
  targetSteps: number,
  numDiggers: number,
  rng: RNG
): PuzzleData | null {
  const safeSteps = Math.max(3, Math.min(16, Math.round(targetSteps || 10)));
  const clampedDiggers = Math.max(0, Math.min(3, Math.round(numDiggers || 0)));

  const layout = buildHomeVillageLayout(safeSteps);
  const nodes = buildHomeVillageNodes(layout);

  const isBeginner = safeSteps <= 8;
  const goods: readonly string[] = isBeginner ? VILLAGE_GOODS : [...VILLAGE_GOODS, ...EXTRA_GOODS];
  const traderTemplate = (id: string): EntityTemplate => {
    const template = getTemplate(level, id);
    const isAround = (item: string) => goods.includes(item) || !EXTRA_GOODS.some(extra => extra === item);
    return { ...template, allowedReqs: template.allowedReqs?.filter(isAround) };
  };

  const southTemplates = SOUTH_TRADER_IDS.map(traderTemplate);
  const dogTemplate = getTemplate(level, 'dog');
  const trollTemplate = traderTemplate('troll');
  const northCommonTemplates = NORTH_COMMON_TRADER_IDS.map(traderTemplate);
  const northRareTemplates = NORTH_RARE_TRADER_IDS.map(traderTemplate);
  const treeTemplate = getTemplate(level, 'timber_tree');
  const raftTemplate = getTemplate(level, 'raft_dock');

  const southSlots = shuffle([...nodes.southTraderNodes], rng);
  const northSlots = shuffle([...nodes.northTraderNodes], rng);

  // Include rare folklore visitors more often on taller North Forests
  const rareCount = safeSteps >= 12 ? 2 : safeSteps >= 9 ? 1 : rng() < 0.45 ? 1 : 0;
  const rarePicks = shuffle(northRareTemplates, rng).slice(0, rareCount);
  const northPool: EntityTemplate[] = [...northCommonTemplates, ...rarePicks];

  const usedItems = new Set<string>(['axe', 'wood', 'rope']);
  const usedSouthIds = new Set<string>();
  const usedNorthIds = new Set<string>();
  const goodsPool = shuffle([...goods], rng);

  // 1. Free natural forage spots (0-item start: fixed Apple Tree in Orchard, Wildflower Patch in Meadow, Mushrooms in North Woods)
  const southForageItemByNodeId: Record<string, string> = {
    forage_apple: 'apple',
    forage_flower: 'flower'
  };
  const southForageEntities: PuzzleEntity[] = nodes.southForageNodes.map((node, idx) => {
    const itemId = southForageItemByNodeId[node.id || ''] || SOUTH_FORAGE_ITEM_IDS[idx % SOUTH_FORAGE_ITEM_IDS.length];
    usedItems.add(itemId);
    const meta = FORAGE_META[itemId] || { name: itemId, emoji: '🌿' };
    return {
      id: itemId === 'apple' ? 'forage_apple' : itemId === 'flower' ? 'forage_flower' : (node.id || `forage_${idx}`),
      name: meta.name,
      emoji: meta.emoji,
      x: node.x,
      y: node.y,
      zone: 1,
      requires: [],
      reqType: 'AND',
      reward: itemId,
      isPreset: true,
      isRepeatable: itemId === 'apple',
      isGatekeeper: false,
      isGoal: false
    };
  });
  const southSeedOrder = shuffle(southForageEntities.map(e => e.reward!), rng);

  const northForageEntities: PuzzleEntity[] = nodes.northForageNodes.map((node, idx) => {
    const itemId = NORTH_FORAGE_ITEM_IDS[idx % NORTH_FORAGE_ITEM_IDS.length];
    usedItems.add(itemId);
    const meta = FORAGE_META[itemId] || { name: itemId, emoji: '🍄' };
    return {
      id: node.id || `forage_north_${idx}`,
      name: meta.name,
      emoji: meta.emoji,
      x: node.x,
      y: node.y,
      zone: 2,
      requires: [],
      reqType: 'AND',
      reward: itemId,
      isPreset: true,
      isGatekeeper: false,
      isGoal: false
    };
  });

  // 2. Step budget:
  //    Base mandatory steps = 1 (Troll) + 1 (Axe) + 1 (Rope) + 4 (Timber Pines) + 1 (Raft Dock) = 8 steps.
  const extraSteps = safeSteps <= 7 ? 0 : (safeSteps - 7);
  const southChainLen = Math.min(3, Math.max(0, extraSteps <= 1 ? extraSteps : Math.ceil(extraSteps * 0.48)));
  const remainingExtraNorth = Math.max(0, extraSteps - southChainLen);
  const extraRopeSteps = remainingExtraNorth >= 2 ? 1 + (remainingExtraNorth >= 4 ? 1 : 0) : 0;
  const extraAxeSteps = Math.max(0, remainingExtraNorth - extraRopeSteps);
  const axeChainLen = 1 + extraAxeSteps;
  const ropeChainLen = 1 + extraRopeSteps;

  const southEntities: PuzzleEntity[] = [];
  const northEntities: PuzzleEntity[] = [];
  let southCursor = 0;
  let northCursor = 0;
  const consumedZeroStepSources = new Set<string>([southSeedOrder[0]]);

  // South-Bank barter chain feeding into Bridge Troll
  let tollItemA = southSeedOrder[0];
  const trollReqsPool = shuffle(trollTemplate.allowedReqs || ['bread', 'fish', 'cheese', 'egg'], rng);

  if (southChainLen > 0) {
    let curItem = southSeedOrder[0];
    for (let i = 0; i < southChainLen && southCursor < southSlots.length; i++) {
      const node = southSlots[southCursor++];
      const isLast = i === southChainLen - 1;
      const tpl = pickTemplateAccepting(southTemplates, curItem, usedSouthIds, rng);
      usedSouthIds.add(tpl.id);

      let outItem: string;
      if (isLast) {
        // Not a fish: the hero can catch one, and skip the whole chain
        const tollCandidate = trollReqsPool.find(
          id => !usedItems.has(id) && id !== curItem && !UNLIMITED_ITEMS.includes(id)
        );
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

  // Second toll item for Bridge Troll: River Fish ('fish') or 2nd South forage item
  const useFishForTroll = safeSteps >= 8 ? rng() < 0.65 : true;
  let tollItemB: string | null = null;
  if (useFishForTroll) {
    tollItemB = 'fish';
    consumedZeroStepSources.add('fish');
  } else {
    const secondForage = southSeedOrder[1] || southSeedOrder[0];
    consumedZeroStepSources.add(secondForage);
    tollItemB = secondForage;
  }

  const trollRequires = tollItemB && tollItemB !== tollItemA ? [tollItemA, tollItemB] : [tollItemA];
  const bridgeGate: PuzzleEntity = {
    id: trollTemplate.id,
    name: trollTemplate.name,
    emoji: trollTemplate.emoji,
    x: nodes.bridgeGateNode.x,
    y: nodes.bridgeGateNode.y,
    zone: 1,
    isGatekeeper: true,
    gkIdx: 0,
    unlocksZones: [2],
    requires: trollRequires,
    reqType: 'AND',
    reward: null,
    isGoal: false
  };

  // 3. North-Bank forest chains -> 'axe' and 'rope'
  //    Available free inputs: unconsumed South forage/fish PLUS North Forest Mushroom ('mushroom')
  const availableZeroSources = [
    ...northForageEntities.map(f => f.reward!),
    ...southForageEntities.map(f => f.reward!),
    'fish'
  ].filter(id => !consumedZeroStepSources.has(id));

  const seedForAxe = availableZeroSources[0] || 'mushroom';
  const seedForRope = availableZeroSources[1] || availableZeroSources[0] || 'apple';

  let curAxeInput = seedForAxe;
  for (let i = 0; i < axeChainLen && northCursor < northSlots.length; i++) {
    const node = northSlots[northCursor++];
    const isLast = i === axeChainLen - 1;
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

  let curRopeInput = seedForRope;
  const ropeStepsNorth = northCursor < northSlots.length ? Math.min(ropeChainLen, northSlots.length - northCursor) : 0;
  if (ropeStepsNorth > 0 && (safeSteps >= 9 || rng() < 0.7)) {
    for (let i = 0; i < ropeStepsNorth && northCursor < northSlots.length; i++) {
      const node = northSlots[northCursor++];
      const isLast = i === ropeStepsNorth - 1;
      const tpl = pickTemplateAccepting(northPool, curRopeInput, usedNorthIds, rng);
      usedNorthIds.add(tpl.id);
      const outItem = isLast ? 'rope' : pickNextGroundedItem(goodsPool, usedItems, null, curRopeInput);
      usedItems.add(outItem);
      northEntities.push({
        id: `${tpl.id}_nr${i}`,
        name: tpl.name,
        emoji: tpl.emoji,
        x: node.x,
        y: node.y,
        zone: 2,
        requires: [curRopeInput],
        reqType: 'OR',
        reward: outItem,
        isGatekeeper: false,
        isGoal: false
      });
      curRopeInput = outItem;
    }
  } else if (southCursor < southSlots.length) {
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
  }

  // Forest of choppable Timber Pines (8..16 trees scaling by difficulty; raft only needs 4 logs)
  const timberTrees: PuzzleEntity[] = nodes.northTreeNodes.map((node, idx) => ({
    id: node.id || `timber_tree_${idx}`,
    name: treeTemplate.name,
    emoji: treeTemplate.emoji,
    x: node.x,
    y: node.y,
    zone: 2,
    requires: ['axe'],
    keepRequires: ['axe'],
    reqType: 'AND',
    reward: 'wood',
    rewardCount: 1,
    isGatekeeper: false,
    isGoal: false
  }));

  // Downstream Raft Dock Goal: requires 4 Timber logs + Rope
  const raftGoal: PuzzleEntity = {
    id: raftTemplate.id,
    name: raftTemplate.name,
    emoji: raftTemplate.emoji,
    x: nodes.raftGoalNode.x,
    y: nodes.raftGoalNode.y,
    zone: 2,
    requires: ['wood', 'wood', 'wood', 'wood', 'rope'],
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
    seedForRope,
    'axe',
    'wood',
    'rope'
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
  // Nothing the solution needs is given away or, except by the traps below, asked for
  const isHarmlessInput = (id: string) =>
    !essentialInputs.has(id) || (!isBeginner && UNLIMITED_ITEMS.includes(id));
  const decoyRewards = safeDecoyRewardPool.length > 0 ? safeDecoyRewardPool : UNLIMITED_ITEMS;
  const decoyInputPool = shuffle(
    [...goods, ...SOUTH_FORAGE_ITEM_IDS, ...NORTH_FORAGE_ITEM_IDS, 'fish'].filter(isHarmlessInput),
    rng
  );
  let decoyCursor = 0;

  // Traps: decoys that ask for a good of the main chains, of which there is only one. The southern goods are spent
  // before the bridge opens, so a northern trap asks for a northern good.
  const goodsGivenBy = (entities: readonly PuzzleEntity[]) =>
    entities.map(e => e.reward!).filter(id => goods.includes(id));
  const northGoods = goodsGivenBy(northEntities);
  const baitByZone: Record<number, string[]> = { 1: [...goodsGivenBy(southEntities), ...northGoods], 2: northGoods };
  const decoyZones = [
    ...southSlots.slice(southCursor).map(() => 1),
    ...northSlots.slice(northCursor).map(() => 2)
  ];
  const trapDecoys = new Set(
    trapCountFor(safeSteps) > 0
      ? shuffle(decoyZones.map((_, i) => i).filter(i => baitByZone[decoyZones[i]].length > 0), rng)
        .slice(0, trapCountFor(safeSteps))
      : []
  );

  const makeDecoy = (
    node: MapNode,
    zone: number,
    pool: readonly EntityTemplate[],
    usedIds: Set<string>,
    suffix: string
  ): PuzzleEntity => {
    const bait = trapDecoys.has(decoyCursor) ? shuffle(baitByZone[zone], rng) : [];
    const wantedBait = bait.find(id => pool.some(t => !usedIds.has(t.id) && t.allowedReqs?.includes(id))) || bait[0];
    const unusedTpls = shuffle(pool.filter(t => !usedIds.has(t.id)), rng);
    const tpl = wantedBait
      ? pickTemplateAccepting(pool, wantedBait, usedIds, rng)
      : unusedTpls[0] || shuffle([...pool], rng)[0];
    usedIds.add(tpl.id);
    const reward = decoyRewards[decoyCursor % decoyRewards.length];
    decoyCursor++;
    const safeAllowed = (tpl.allowedReqs || decoyInputPool).filter(
      r => !RESERVED_RIVER_TOOLS.has(r) && isHarmlessInput(r)
    );
    const req = wantedBait || pickValidReplacementReq(reward, safeAllowed, decoyInputPool, decoyCursor);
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

  // 5. Mark up to `clampedDiggers` non-tree traders as Village Hounds (`dog`)
  const diggerCandidates = shuffle([...southEntities, ...northEntities], rng);
  for (let d = 0; d < clampedDiggers && d < diggerCandidates.length; d++) {
    const target = diggerCandidates[d];
    target.id = `dog_${d}`;
    target.name = dogTemplate.name;
    target.emoji = dogTemplate.emoji;
    target.isDigger = true;
  }

  const allEntities = sanitizePuzzleEntities(
    [...southForageEntities, ...northForageEntities, ...southEntities, bridgeGate, ...northEntities, ...timberTrees, raftGoal],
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
    levelId: level.id,
    geometry: {
      screens: layout.screens,
      zoneSplitY: layout.zoneSplitY,
      campPos: nodes.campPos,
      homeVillageLayout: layout,
      sceneryNodes: nodes.sceneryNodes
    }
  };
}

/**
 * Generates a deterministic, solver-verified, difficulty-scaled Home Village puzzle:
 * start with 0 items in the village, pick fruit/flowers (plus mushrooms in North Woods),
 * trade across the Troll's bridge into a sprawling North Forest, chop 4 pines + get Rope, and sail the raft.
 */
export function generateRiverCrossingPuzzle(
  level: LevelDefinition,
  targetSteps: number | Record<string, any> = 10,
  numDiggers = 1,
  seed: SeedInput = null
): PuzzleData | null {
  const resolved =
    typeof targetSteps === 'object' && targetSteps !== null
      ? normalizeRiverSettings(targetSteps)
      : normalizeRiverSettings({ targetSteps, numDiggers });

  const resolvedSeed = seed ?? `home_${Date.now()}_${Math.floor(Math.random() * 100000)}`;
  const rng = createRNG(resolvedSeed);

  let best: PuzzleData | null = null;
  let bestDiff = Infinity;

  for (let attempt = 0; attempt < 36; attempt++) {
    recordAttempt();
    const candidate = buildHomeVillageAttempt(level, resolved.targetSteps, resolved.numDiggers, rng);
    if (!candidate) continue;

    const diff = Math.abs((candidate.steps || 0) - resolved.targetSteps);
    if ((candidate.steps || 0) >= resolved.targetSteps && (candidate.steps || 0) <= resolved.targetSteps + 1) {
      return { ...candidate, seed: resolvedSeed };
    }
    if (diff < bestDiff) {
      bestDiff = diff;
      best = { ...candidate, seed: resolvedSeed };
    }
  }

  if (best) return best;
  recordAttempt();
  return buildHomeVillageAttempt(level, 8, resolved.numDiggers, createRNG(`${resolvedSeed}_fallback`));
}
