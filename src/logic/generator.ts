import {
  GENERATOR_MAX_ATTEMPTS,
  NON_STANDARD_START_ITEMS
} from '../constants.ts';
import {
  findSillyFreeItemPairs,
  repairSillyFreeItemPlacements,
  shouldEnforceAntiSilliness
} from './antiSilliness.ts';
import { recordAttempt, recordWrapperRetry, withGenerationDiagnostics } from './generationDiagnostics.ts';
import { createRNG, shuffle } from './rng.ts';
import type { RNG, SeedInput } from './rng.ts';
import {
  getStandardItemIds,
  pickValidReplacementReq,
  sanitizePuzzleEntities
} from './rules.ts';
import { replaySolution } from '../engine/replay.ts';
import { solvePuzzle } from './solver.ts';
import type {
  EntityTemplate,
  LevelDefinition,
  MapNode,
  PuzzleData,
  PuzzleEntity,
  PuzzleEntityArray
} from '../types/index.ts';

function buildGatekeepersAndPresets(
  level: LevelDefinition,
  rng: RNG
): { activeGatekeepers: PuzzleEntity[]; presetEntities: PuzzleEntity[] } {
  let activeGatekeepers: PuzzleEntity[] = [];
  const presetEntities: PuzzleEntity[] = [];

  if (level.mechanics.gatekeeperId) {
    const gkEnt = level.entities.find(e => e.id === level.mechanics.gatekeeperId)!;
    const gkNode = level.mapNodes.find(n => n.isGatekeeper)!;
    const reqs = shuffle(gkEnt.allowedReqs || [], rng).slice(0, 2);
    activeGatekeepers = [
      { ...gkEnt, ...gkNode, requires: reqs, reqType: 'AND', reward: null, id: gkEnt.id }
    ];
  } else {
    level.mapNodes.forEach((n, idx) => {
      if (n.isGatekeeper) {
        if (level.mechanics.hasPickaxe) {
          activeGatekeepers.push({
            ...n,
            name: 'Rock',
            requires: ['pickaxe'],
            reqType: 'AND',
            id: n.id || `gk_${idx}`
          });
        } else {
          activeGatekeepers.push({
            ...n,
            name: 'Giant Clam',
            requires: shuffle(['pearl', 'shell', 'starfish'], rng).slice(0, 1),
            reqType: 'AND',
            reward: null,
            id: n.id || `gk_${idx}`
          });
        }
      } else if (n.isPreset === 'pickaxe') {
        presetEntities.push({
          id: `preset_pick_${n.x}_${n.y}`,
          emoji: '⛏️',
          requires: [],
          reqType: 'AND',
          reward: 'pickaxe',
          x: n.x,
          y: n.y,
          zone: n.zone,
          isGatekeeper: false,
          isPreset: true
        });
      } else if (n.isPreset === 'mushroom') {
        presetEntities.push({
          id: `preset_mush_${n.x}_${n.y}`,
          emoji: '🍄',
          requires: [],
          reqType: 'AND',
          reward: 'mushroom',
          x: n.x,
          y: n.y,
          zone: n.zone,
          isGatekeeper: false,
          isPreset: true
        });
      } else if (n.isPreset === 'bubble_vent') {
        presetEntities.push({
          id: `preset_vent_${n.x}_${n.y}`,
          emoji: '🫧',
          requires: [],
          reqType: 'AND',
          reward: null,
          x: n.x,
          y: n.y,
          zone: n.zone,
          isGatekeeper: false,
          isPreset: true,
          isVent: true
        });
      } else if (n.isPreset === 'treasure') {
        presetEntities.push({
          id: `preset_treas_${n.x}_${n.y}`,
          emoji: '💎',
          requires: [],
          reqType: 'AND',
          reward: null,
          x: n.x,
          y: n.y,
          zone: n.zone,
          isGatekeeper: false,
          isTreasure: true,
          isPreset: true
        });
      }
    });
  }

  if (level.mechanics.hasTransformation) {
    const witchEnt = level.entities.find(e => e.id === 'sea_witch')!;
    const witchNode = level.mapNodes.find(n => n.id === 'sea_witch')!;
    const reqs = shuffle(['pearl', 'locket', 'trident'], rng).slice(0, 2);
    activeGatekeepers.push({
      ...witchEnt,
      ...witchNode,
      requires: reqs,
      reqType: 'AND',
      reward: null,
      id: 'sea_witch'
    });
  }

  return { activeGatekeepers, presetEntities };
}

function buildGoalEntity(
  level: LevelDefinition,
  rng: RNG
): { goalTemplate: EntityTemplate; goalEntity: PuzzleEntity | null } {
  let goalTemplate: EntityTemplate = { id: 'vault_rock' };
  let goalEntity: PuzzleEntity | null = null;

  if (!level.mechanics.isVertical || !level.mechanics.hasPickaxe) {
    if (level.mechanics.useRiverCrossingChain) {
      const baseTroll = level.entities.find(e => e.id === 'troll');
      goalTemplate = { ...baseTroll, id: 'cave_troll_exit', name: 'Cave Boss' };
    } else {
      const candidates = level.entities.filter(
        e => e.id !== level.mechanics.gatekeeperId && e.id !== level.specialEntityTemplate
      );
      goalTemplate = shuffle(candidates, rng)[0] || level.entities[0];
    }

    const goalNode = level.mapNodes.find(n => n.isGoal);
    if (goalNode) {
      const availableReqs = (goalTemplate.allowedReqs || []).filter(req => req !== 'pickaxe');
      const numReqs = level.mechanics.useRiverCrossingChain ? 2 : 1;
      const reqs = shuffle(availableReqs, rng).slice(0, numReqs);
      goalEntity = {
        ...goalTemplate,
        requires: reqs,
        reqType: level.mechanics.hasTransformation ? 'OR' : 'AND',
        reward: null,
        x: goalNode.x,
        y: goalNode.y,
        zone: goalNode.zone,
        isGatekeeper: false,
        isGoal: true,
        id: goalTemplate.id
      };
    }
  }

  return { goalTemplate, goalEntity };
}

function buildInitialTradersAndStartItems(
  level: LevelDefinition,
  availableNodes: readonly MapNode[],
  numDiggers: number,
  rng: RNG
): { startItems: string[]; standardItemIds: string[]; traderEntities: PuzzleEntity[] } {
  const diggerTemplate = level.entities.find(e => e.id === level.specialEntityTemplate);
  const otherTemplates = level.entities.filter(
    e => e.id !== level.mechanics.gatekeeperId && e.id !== level.specialEntityTemplate
  );

  const clampedDiggers = Math.max(0, Math.min(numDiggers || 0, availableNodes.length));
  let selectedOthers: EntityTemplate[] = diggerTemplate
    ? Array.from({ length: clampedDiggers }).map((_, i) => ({
        ...diggerTemplate,
        id: `${level.specialEntityTemplate}_${i}`
      }))
    : [];

  let pool = shuffle(otherTemplates.length > 0 ? otherTemplates : level.entities, rng);
  while (selectedOthers.length + pool.length < availableNodes.length) {
    pool = [...pool, ...shuffle(otherTemplates.length > 0 ? otherTemplates : level.entities, rng)];
  }
  const filler = pool
    .slice(0, Math.max(0, availableNodes.length - selectedOthers.length))
    .map((e, idx) => ({
      ...e,
      id: `${e.id}_${idx + clampedDiggers}`
    }));
  selectedOthers = shuffle([...selectedOthers, ...filler], rng);

  const standardItemIds = getStandardItemIds(level.items, NON_STANDARD_START_ITEMS);
  const shuffledStartPool = shuffle(standardItemIds, rng);
  const startItems = shuffledStartPool.length >= 3
    ? [shuffledStartPool[0], shuffledStartPool[1], shuffledStartPool[2]]
    : [
        standardItemIds[Math.floor(rng() * standardItemIds.length)],
        standardItemIds[Math.floor(rng() * standardItemIds.length)],
        standardItemIds[Math.floor(rng() * standardItemIds.length)]
      ];

  const traderEntities: PuzzleEntity[] = selectedOthers.map((e, idx) => {
    const pos = availableNodes[idx];
    const reward = standardItemIds[Math.floor(rng() * standardItemIds.length)];
    const availableReqs = (e.allowedReqs || []).filter(
      req => req !== reward && req !== 'pickaxe' && req !== 'key'
    );
    const fallbackReqs = standardItemIds.filter(
      id => id !== reward && id !== 'pickaxe' && id !== 'key'
    );
    const reqs = availableReqs.length > 0
      ? shuffle(availableReqs, rng).slice(0, 1)
      : [fallbackReqs[0] || (reward === 'bone' ? 'rope' : 'bone')];

    let color = e.color || '#2dd4bf';
    if (e.id.startsWith('mermaid') && !e.color) {
      const colors = ['#2dd4bf', '#f43f5e', '#f59e0b', '#a855f7'];
      color = colors[Math.floor(rng() * colors.length)];
    }

    return {
      ...e,
      requires: reqs,
      reqType: 'OR',
      reward,
      x: pos.x,
      y: pos.y,
      zone: pos.zone,
      isGatekeeper: false,
      color
    };
  });

  return { startItems, standardItemIds, traderEntities };
}

function applyRiverCrossingChain(
  level: LevelDefinition,
  traderEntities: PuzzleEntity[],
  bridgeGate: PuzzleEntity,
  goalEntity: PuzzleEntity,
  startItems: readonly string[],
  standardItemIds: readonly string[],
  targetSteps: number,
  rng: RNG
): void {
  const z1Traders = shuffle(traderEntities.filter(t => t.zone === 1), rng);
  const z2Traders = shuffle(traderEntities.filter(t => t.zone === 2), rng);

  const neededTraders = Math.max(1, Math.min(6, (targetSteps || 5) - 2));
  const k2 = Math.min(z2Traders.length, neededTraders >= 5 ? 2 : (neededTraders >= 3 ? 1 : 0));
  const k1 = Math.min(z1Traders.length, Math.max(1, neededTraders - k2));

  const nonStartItems = shuffle(
    standardItemIds.filter(id => !startItems.includes(id)),
    rng
  );

  let itemCursor = 0;
  const nextChainItem = () => nonStartItems[itemCursor++ % nonStartItems.length];

  const lenA = Math.ceil(k1 / 2);
  const lenB = k1 - lenA;

  let prevA = startItems[0];
  for (let i = 0; i < lenA; i++) {
    const reward = nextChainItem();
    z1Traders[i].requires = [prevA];
    z1Traders[i].reqType = 'OR';
    z1Traders[i].reward = reward;
    prevA = reward;
  }

  let prevB = startItems[1];
  for (let i = 0; i < lenB; i++) {
    const trader = z1Traders[lenA + i];
    const reward = nextChainItem();
    trader.requires = [prevB];
    trader.reqType = 'OR';
    trader.reward = reward;
    prevB = reward;
  }

  bridgeGate.requires = [prevA, prevB];
  bridgeGate.reqType = 'AND';

  let prevZ2 = startItems[2];
  for (let i = 0; i < k2; i++) {
    const reward = nextChainItem();
    z2Traders[i].requires = [prevZ2];
    z2Traders[i].reqType = 'OR';
    z2Traders[i].reward = reward;
    prevZ2 = reward;
  }

  const secondGoalReq = level.mechanics.hasFish ? 'fish' : startItems[1];
  goalEntity.requires = [prevZ2, secondGoalReq];
  goalEntity.reqType = 'AND';

  // Configure remaining traders as non-shortcutting red herrings
  const chainRewardsUsed = new Set(nonStartItems.slice(0, itemCursor));
  const safeRedHerringPool = standardItemIds.filter(id => !chainRewardsUsed.has(id));
  const unusedTraders = [...z1Traders.slice(k1), ...z2Traders.slice(k2)];
  unusedTraders.forEach((t, i) => {
    const rhReward = safeRedHerringPool[i % safeRedHerringPool.length] || startItems[0];
    let rhReq = nonStartItems[(itemCursor + i) % nonStartItems.length] || startItems[2];
    if (rhReq === rhReward) {
      const alt = nonStartItems.find(id => id !== rhReward) || startItems.find(id => id !== rhReward) || 'fish';
      rhReq = alt;
    }
    t.requires = [rhReq];
    t.reqType = 'OR';
    t.reward = rhReward;
  });
}

function applyVerticalPickaxeChain(
  traderEntities: PuzzleEntity[],
  startItems: string[],
  standardItemIds: readonly string[],
  targetSteps: number,
  rng: RNG
): void {
  const nonMushroomStartPool = shuffle(
    standardItemIds.filter(id => id !== 'mushroom'),
    rng
  );
  startItems[0] = nonMushroomStartPool[0];
  startItems[1] = nonMushroomStartPool[1];
  startItems[2] = nonMushroomStartPool[2];

  const chainPool = nonMushroomStartPool.slice(3);
  const itemChainLen = Math.max(0, Math.min(4, (targetSteps || 5) - 4));

  const byZone = (zones: readonly number[]) =>
    shuffle(traderEntities.filter(t => zones.includes(t.zone)), rng);
  const z1 = byZone([1]);
  const z3 = byZone([3]);
  const z5 = byZone([5]);
  const z6 = byZone([6]);
  const z7 = byZone([7]);
  const z8 = byZone([8]);
  const z2 = byZone([2]);
  const z4 = byZone([4]);

  const assigned = new Set<string>();
  const takeFrom = (list: readonly PuzzleEntity[]): PuzzleEntity | undefined => {
    const found = list.find(t => !assigned.has(t.id));
    if (found) assigned.add(found.id);
    return found;
  };

  const p1 = takeFrom([...z5, ...z3, ...z1]);
  const p2 = takeFrom([...z7, ...z6]);
  const p3 = takeFrom([...z8, ...z7, ...z6]);

  const chainCandidates = [...z1, ...z3, ...z5, ...z6, ...z7].filter(t => !assigned.has(t.id));
  const chainTraders = chainCandidates.slice(0, itemChainLen);
  chainTraders.forEach(t => assigned.add(t.id));
  chainTraders.sort((a, b) => a.zone - b.zone);

  let prevItem = startItems[0];
  const usedChainRewards = new Set<string>();
  chainTraders.forEach((t, idx) => {
    const reward = chainPool[idx % chainPool.length];
    usedChainRewards.add(reward);
    t.requires = [prevItem];
    t.reqType = 'OR';
    t.reward = reward;
    prevItem = reward;
  });

  if (p1) {
    p1.requires = [startItems[1]];
    p1.reqType = 'OR';
    p1.reward = 'pickaxe';
  }
  if (p2) {
    p2.requires = [startItems[2]];
    p2.reqType = 'OR';
    p2.reward = 'pickaxe';
  }
  if (p3) {
    p3.requires = [itemChainLen > 0 ? prevItem : startItems[0]];
    p3.reqType = 'OR';
    p3.reward = 'pickaxe';
  }

  // Left-branch pickaxe reimbursement traders (Z1/Z2 -> Z2 -> Z4)
  const leftPick1 = takeFrom([...z1, ...z2]);
  const leftPick2 = takeFrom([...z2]);
  const leftPick3 = takeFrom([...z4, ...z2]);
  const leftItemTrader = takeFrom([...z2, ...z4]);
  const leftBridgeItem = chainPool[(itemChainLen + 1) % chainPool.length];

  if (leftItemTrader) {
    leftItemTrader.requires = ['mushroom'];
    leftItemTrader.reqType = 'OR';
    leftItemTrader.reward = leftBridgeItem;
  }
  [leftPick1, leftPick2, leftPick3].filter((t): t is PuzzleEntity => Boolean(t)).forEach(t => {
    t.requires = [leftItemTrader ? leftBridgeItem : 'mushroom'];
    t.reqType = 'OR';
    t.reward = 'pickaxe';
  });

  // Remaining traders act as red herrings
  const forbiddenRewards = new Set([
    ...usedChainRewards,
    startItems[0],
    startItems[1],
    startItems[2],
    prevItem,
    'mushroom',
    'pickaxe',
    'key'
  ]);
  const safeRewards = standardItemIds.filter(id => !forbiddenRewards.has(id));
  const fallbackRewards = standardItemIds.filter(
    id => id !== 'mushroom' && id !== 'pickaxe' && id !== 'key'
  );
  const redHerringRewards = safeRewards.length > 0 ? safeRewards : fallbackRewards;

  traderEntities.forEach((t, i) => {
    if (!assigned.has(t.id)) {
      const reward = redHerringRewards[i % redHerringRewards.length] || 'emerald';
      const chosenReq = pickValidReplacementReq(reward, t.allowedReqs || [], standardItemIds, i);
      t.reward = reward;
      t.requires = [chosenReq];
      t.reqType = 'OR';
    }
  });
}

function applyDefaultFirstStep(
  level: LevelDefinition,
  traderEntities: PuzzleEntity[],
  startItems: readonly string[],
  standardItemIds: readonly string[],
  goalTemplate: EntityTemplate
): void {
  const firstStepEnt = traderEntities.find(e => e.zone === 1 && !e.isGatekeeper && !e.isPreset);
  if (firstStepEnt) {
    firstStepEnt.requires = [startItems[0]];
    firstStepEnt.reqType = 'OR';
    if (level.mechanics.hasPickaxe) {
      firstStepEnt.reward = 'pickaxe';
    } else if (firstStepEnt.reward === startItems[0]) {
      const altReward = standardItemIds.find(id => id !== startItems[0]) || 'bone';
      firstStepEnt.reward = altReward;
    }
  }
  if (level.mechanics.hasPickaxe) {
    const z1NonGoal = traderEntities.find(
      e => e.zone === 1 && !e.isGatekeeper && e.id !== goalTemplate.id && e.id !== firstStepEnt?.id
    );
    if (z1NonGoal) {
      z1NonGoal.reward = 'pickaxe';
      if (z1NonGoal.requires && z1NonGoal.requires.includes('pickaxe')) {
        z1NonGoal.requires = [startItems[0]];
      }
    }
  }
}

/**
 * Replays a generated puzzle's solution through the live engine (`replaySolution`) to guarantee it is
 * genuinely winnable under real game rules, including air on sea levels.
 *
 * Phase 4/6 air-surfacing decision (Option 2): we pass `allowSurfacing: true` rather than requiring a
 * single-breath win or making the BFS solver air-aware.
 * - Why: Under the Sea Expert is play-tested and well-balanced, and Easy/Normal/Hard plus both Ship Wrecks
 *   already win literally in one breath. Raising max air so Expert finishes without surfacing would trivialize
 *   air management across all sea levels; making the solver air-aware would multiply the search state space
 *   with no gameplay benefit for Expert.
 * - Trade-off: `puzzle.solution` on Under the Sea Expert encodes the trade/zone quest order rather than an
 *   unbroken single-breath path, so live replay/certification inserts `swimToSurface` refills when air would
 *   hit 0 (verified as 1 refill, min air 3 across 100/100 seeds).
 */
function certifyPuzzle(level: LevelDefinition, puzzle: PuzzleData | null): PuzzleData | null {
  if (!puzzle || !puzzle.solution || puzzle.solution.length === 0 || !puzzle.puzzleEntities?.length) {
    return puzzle;
  }
  const check = replaySolution(level, puzzle, { allowSurfacing: true });
  if (!check.won) {
    throw new Error(`Generated puzzle on "${level.id}" failed engine replay certification: ${check.failure}`);
  }
  return puzzle;
}

export function generateLevelPuzzle(
  level: LevelDefinition,
  targetSteps: any = 5,
  numDiggers: any = 1,
  seed: SeedInput = null,
  explicitSettings: Record<string, any> | null = null
): PuzzleData | null {
  return withGenerationDiagnostics(() =>
    generateCertifiedPuzzle(level, targetSteps, numDiggers, seed, explicitSettings)
  );
}

function generateCertifiedPuzzle(
  level: LevelDefinition,
  targetSteps: any,
  numDiggers: any,
  seed: SeedInput,
  explicitSettings: Record<string, any> | null
): PuzzleData | null {
  const enforceAntiSilliness = shouldEnforceAntiSilliness(level, targetSteps, explicitSettings);

  if (level.generatePuzzle) {
    const sanitizeCustom = (p: PuzzleData | null): PuzzleData | null => {
      if (p && p.puzzleEntities) {
        const sanitized: PuzzleEntityArray = sanitizePuzzleEntities(p.puzzleEntities, level.items);
        if (p.boatOfferedItem) sanitized.boatOfferedItem = p.boatOfferedItem;
        if (p.boatOfferedItems) sanitized.boatOfferedItems = p.boatOfferedItems;
        if (p.boatTradeMap) sanitized.boatTradeMap = p.boatTradeMap;
        p.puzzleEntities = sanitized;
      }
      return p;
    };

    let bestCustom = sanitizeCustom(level.generatePuzzle(level, targetSteps, numDiggers, seed, explicitSettings));
    if (!enforceAntiSilliness || !bestCustom?.puzzleEntities) {
      return certifyPuzzle(level, bestCustom);
    }

    const getSillyCount = (p: PuzzleData | null): number => {
      if (!p?.puzzleEntities) return 0;
      const pairs = findSillyFreeItemPairs(p.puzzleEntities, level);
      if (pairs.length > 0) {
        repairSillyFreeItemPlacements(p.puzzleEntities, level);
        return findSillyFreeItemPairs(p.puzzleEntities, level).length;
      }
      return 0;
    };

    let bestSilly = getSillyCount(bestCustom);
    if (bestSilly === 0) return certifyPuzzle(level, bestCustom);

    // Cave levels (underground, deep_cave) structurally place pickaxe crates near rock gatekeepers
    // and are expensive to regenerate, so rely on the in-place swap repair without full retries.
    const maxRetries = level.mechanics?.isCaveType ? 0 : 12;
    for (let retry = 1; retry <= maxRetries; retry++) {
      recordWrapperRetry();
      const retrySeed = `${String(seed ?? 'auto')}_ns_${retry}`;
      const candidate = sanitizeCustom(
        level.generatePuzzle(level, targetSteps, numDiggers, retrySeed, explicitSettings)
      );
      if (!candidate?.puzzleEntities) continue;
      const candidateSilly = getSillyCount(candidate);
      if (candidateSilly < bestSilly) {
        bestSilly = candidateSilly;
        bestCustom = candidate;
      }
      if (bestSilly === 0) break;
    }
    return certifyPuzzle(level, bestCustom);
  }

  const rng = createRNG(seed);
  let bestPuzzle: PuzzleData | null = null;
  let bestScore = Infinity;
  const maxAttempts = Math.min(GENERATOR_MAX_ATTEMPTS, 250);

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    recordAttempt();
    const { activeGatekeepers, presetEntities } = buildGatekeepersAndPresets(level, rng);
    const hardcodedLayout = [...activeGatekeepers, ...presetEntities].map(e => ({ ...e }));

    const availableNodes = level.mapNodes.filter(
      n => !n.isGatekeeper && !n.isGoal && !n.isPreset && n.id !== 'sea_witch'
    );
    const { goalTemplate, goalEntity } = buildGoalEntity(level, rng);
    if (goalEntity) {
      activeGatekeepers.push(goalEntity);
    }

    const { startItems, standardItemIds, traderEntities } = buildInitialTradersAndStartItems(
      level,
      availableNodes,
      numDiggers,
      rng
    );

    if (level.mechanics.useRiverCrossingChain && traderEntities.length >= 6 && goalEntity && activeGatekeepers[0]) {
      applyRiverCrossingChain(
        level,
        traderEntities,
        activeGatekeepers[0],
        goalEntity,
        startItems,
        standardItemIds,
        targetSteps,
        rng
      );
    } else if (level.mechanics.isVertical && level.mechanics.hasPickaxe) {
      applyVerticalPickaxeChain(traderEntities, startItems, standardItemIds, targetSteps, rng);
    } else {
      applyDefaultFirstStep(level, traderEntities, startItems, standardItemIds, goalTemplate);
    }

    const puzzleEntities = sanitizePuzzleEntities(
      [...activeGatekeepers, ...presetEntities, ...traderEntities],
      level.items
    );
    const targetGoalId = (level.mechanics.isVertical && level.mechanics.hasPickaxe)
      ? 'vault_rock'
      : goalTemplate.id;

    const currentState = solvePuzzle(startItems, puzzleEntities, targetGoalId, level);

    if (currentState) {
      const solutionPath = currentState.path;
      const solutionSteps = currentState.steps;

      hardcodedLayout.forEach(originalEntity => {
        if (!puzzleEntities.find(p => p.id === originalEntity.id)) {
          puzzleEntities.push(originalEntity);
        }
      });

      const sanitizedPuzzle = sanitizePuzzleEntities(puzzleEntities, level.items);
      const sillyCount = enforceAntiSilliness
        ? findSillyFreeItemPairs(sanitizedPuzzle, level).length
        : 0;
      const candidate: PuzzleData = {
        startItems,
        puzzleEntities: sanitizedPuzzle,
        goalEntityId: targetGoalId,
        solution: solutionPath,
        steps: solutionSteps
      };

      if (solutionSteps >= targetSteps && solutionSteps <= targetSteps + 1 && sillyCount === 0) {
        return certifyPuzzle(level, candidate);
      }

      const score =
        (solutionSteps >= targetSteps
          ? (solutionSteps - targetSteps)
          : (targetSteps - solutionSteps) * 10) +
        sillyCount * 100;

      if (score < bestScore) {
        bestScore = score;
        bestPuzzle = candidate;
      }
    }
  }

  if (bestPuzzle && bestPuzzle.puzzleEntities) {
    bestPuzzle.puzzleEntities = sanitizePuzzleEntities(bestPuzzle.puzzleEntities, level.items);
  }
  return certifyPuzzle(level, bestPuzzle);
}
