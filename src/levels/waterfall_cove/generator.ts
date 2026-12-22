import { createRNG, shuffle } from '../../logic/rng.ts';
import { sanitizePuzzleEntities } from '../../logic/rules.ts';
import { recordAttempt } from '../../logic/generationDiagnostics.ts';
import { solvePuzzle } from '../../logic/solver.ts';
import { repairSillyFreeItemPlacements, shouldEnforceAntiSilliness } from '../../logic/antiSilliness.ts';
import {
  CAVE_DWARF_NODE,
  COVE_FORAGE_NODES,
  COVE_TRADER_NODES,
  HIDDEN_CAVERN_NODE,
  RAFT_OUTLET_NODE,
  WATERFALL_LEDGE_NODE
} from './data.ts';
import { normalizeWaterfallSettings } from './presets.ts';
import type {
  EntityTemplate,
  LevelDefinition,
  MapNode,
  PuzzleData,
  PuzzleEntity
} from '../../types/index.ts';
import type { SeedInput } from '../../logic/rng.ts';

function pickTemplateAccepting(
  candidates: readonly EntityTemplate[],
  reqItem: string,
  usedIds: Set<string>,
  rng: () => number
): EntityTemplate {
  const acceptingUnused = shuffle(
    candidates.filter((t) => !usedIds.has(t.id) && (t.allowedReqs || []).includes(reqItem)),
    rng
  );
  if (acceptingUnused.length > 0) return acceptingUnused[0];

  const unusedAny = shuffle(candidates.filter((t) => !usedIds.has(t.id)), rng);
  if (unusedAny.length > 0) return unusedAny[0];

  return shuffle([...candidates], rng)[0];
}

function getFallbackTemplate(level: LevelDefinition, id: string, fallbackName: string, fallbackEmoji: string): EntityTemplate {
  return (
    level.entities.find((e) => e.id === id) || {
      id,
      name: fallbackName,
      emoji: fallbackEmoji,
      allowedReqs: []
    }
  );
}

function buildWaterfallAttempt(
  level: LevelDefinition,
  targetSteps: number,
  numDiggers: number,
  rng: () => number
): PuzzleData | null {
  const safeSteps = Math.max(3, Math.min(10, Math.round(targetSteps)));
  const clampedDiggers = Math.max(0, Math.min(3, Math.round(numDiggers)));

  const traderTemplates = level.entities.filter(
    (e) => !['waterfall_ledge', 'cave_dwarf', 'hidden_cavern', 'raft_outlet'].includes(e.id)
  );
  const ledgeTemplate = getFallbackTemplate(level, 'waterfall_ledge', 'Waterfall Curtain', '🌊');
  const dwarfTemplate = getFallbackTemplate(level, 'cave_dwarf', 'Cave Dwarf', '👷');
  const caveTemplate = getFallbackTemplate(level, 'hidden_cavern', 'Hidden Cavern', '🕳️');
  const raftTemplate = getFallbackTemplate(level, 'raft_outlet', 'Damaged Raft', '⛵');
  const beaverTemplate = getFallbackTemplate(level, 'beaver', 'Cliff Beaver', '🦫');

  // 1. Fixed Cove wash-ups (always safe & accessible along Plunge Pool shores)
  const forageSpecs: ReadonlyArray<{ node: MapNode; itemId: string }> = [
    { node: COVE_FORAGE_NODES[0], itemId: 'driftwood' },
    { node: COVE_FORAGE_NODES[1], itemId: 'shell' },
    { node: COVE_FORAGE_NODES[2], itemId: 'berry' }
  ];

  const forageEntities: PuzzleEntity[] = forageSpecs.map(({ node, itemId }, idx) => {
    const meta = level.items.find((i) => i.id === itemId) || { id: itemId, name: itemId, emoji: '✨' };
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

  // Sort trader slots to keep free pickups cleanly separated from their direct consumers
  const slots = shuffle([...COVE_TRADER_NODES], rng);
  let slotCursor = 0;
  const usedTplIds = new Set<string>();
  const entitiesList: PuzzleEntity[] = [];

  const placeTrader = (
    reqItem: string,
    rewardItem: string,
    suffix: string
  ): void => {
    if (slotCursor >= slots.length) return;
    // Prefer a slot >= 26 units away from any forage spot giving `reqItem`
    const matchingForage = forageEntities.find((f) => f.reward === reqItem);
    let chosenIdx = slotCursor;
    if (matchingForage) {
      const farIdx = slots.findIndex(
        (s, i) => i >= slotCursor && Math.hypot(s.x - matchingForage.x, s.y - matchingForage.y) >= 26
      );
      if (farIdx > slotCursor) {
        const tmp = slots[slotCursor];
        slots[slotCursor] = slots[farIdx];
        slots[farIdx] = tmp;
        chosenIdx = slotCursor;
      }
    }
    const node = slots[chosenIdx];
    slotCursor++;
    const tpl = pickTemplateAccepting(traderTemplates, reqItem, usedTplIds, rng);
    usedTplIds.add(tpl.id);
    entitiesList.push({
      id: `${tpl.id}_${suffix}`,
      name: tpl.name,
      emoji: tpl.emoji,
      x: node.x,
      y: node.y,
      zone: 1,
      requires: [reqItem],
      reqType: 'OR',
      reward: rewardItem,
      isGatekeeper: false,
      isGoal: false
    });
  };

  // === Route A: Repair Damaged Raft to Sail Out to Sea ===
  // Uses `'fish'` / `'shell'` + `'driftwood'` (disjoint from Cave consumables)
  const ropeSource = rng() < 0.5 ? 'fish' : 'shell';
  const seaAltSource = ropeSource === 'fish' ? 'shell' : 'fish';

  if (safeSteps <= 4) {
    placeTrader(ropeSource, 'rope', 'sea_rope');
  } else if (safeSteps <= 6) {
    placeTrader(ropeSource, 'rope', 'sea_rope');
    placeTrader(seaAltSource, 'resin', 'sea_resin');
  } else {
    placeTrader(ropeSource, 'rope', 'sea_rope');
    placeTrader(seaAltSource, 'resin', 'sea_resin');
    placeTrader('resin', 'oar', 'sea_oar');
  }

  const raftRequires =
    safeSteps <= 4
      ? ['driftwood', 'rope']
      : safeSteps <= 6
        ? ['driftwood', 'resin', 'rope']
        : ['driftwood', 'oar', 'rope'];

  const raftOutlet: PuzzleEntity = {
    id: raftTemplate.id,
    name: raftTemplate.name,
    emoji: raftTemplate.emoji,
    x: RAFT_OUTLET_NODE.x,
    y: RAFT_OUTLET_NODE.y,
    zone: 1,
    requires: raftRequires,
    reqType: 'AND',
    reward: null,
    isGatekeeper: false,
    isGoal: false
  };

  // === Route B: Hidden Cavern Behind the Waterfall ===
  // 1) Click waterfall (`waterfall_ledge`, 0 reqs) -> enter small cave alcove (Zone 2)
  // 2) Inside alcove: Cave Dwarf (`cave_dwarf`) wants Axe (`axe`) -> gives Old-Fashioned Lantern (`lantern`)
  // 3) Lantern unblocks `hidden_cavern` entrance -> hero steps inside
  const waterfallLedge: PuzzleEntity = {
    id: ledgeTemplate.id,
    name: ledgeTemplate.name,
    emoji: ledgeTemplate.emoji,
    x: WATERFALL_LEDGE_NODE.x,
    y: WATERFALL_LEDGE_NODE.y,
    zone: 1,
    requires: [],
    reqType: 'AND',
    reward: null,
    isGatekeeper: true,
    gkIdx: 0,
    unlocksZones: [2],
    isGoal: false
  };

  const caveDwarf: PuzzleEntity = {
    id: dwarfTemplate.id,
    name: dwarfTemplate.name,
    emoji: dwarfTemplate.emoji,
    spriteId: dwarfTemplate.spriteId || 'miner',
    x: CAVE_DWARF_NODE.x,
    y: CAVE_DWARF_NODE.y,
    zone: 2,
    requires: ['axe'],
    reqType: 'AND',
    reward: 'lantern',
    isGatekeeper: false,
    isGoal: false
  };

  const hiddenCavern: PuzzleEntity = {
    id: caveTemplate.id,
    name: caveTemplate.name,
    emoji: caveTemplate.emoji,
    x: HIDDEN_CAVERN_NODE.x,
    y: HIDDEN_CAVERN_NODE.y,
    zone: 2,
    requires: ['lantern'],
    keepRequires: ['lantern'],
    reqType: 'AND',
    reward: null,
    isGatekeeper: false,
    isGoal: true
  };

  // Optional cove curiosity trades filling remaining Zone 1 slots so shores feel lively
  const fillerSpecs: ReadonlyArray<{ req: string; reward: string }> = [
    { req: 'berry', reward: 'glowcap' },
    { req: 'glowcap', reward: 'crystal' },
    { req: 'crystal', reward: 'gold' }
  ];
  let fillerIdx = 0;
  while (slotCursor < slots.length && fillerIdx < fillerSpecs.length) {
    const spec = fillerSpecs[fillerIdx++];
    placeTrader(spec.req, spec.reward, `cove_extra_${fillerIdx}`);
  }

  // Mark up to `clampedDiggers` Zone 1 cove traders as burrower critters (`beaver`)
  const diggerCandidates = shuffle([...entitiesList], rng);
  for (let d = 0; d < clampedDiggers && d < diggerCandidates.length; d++) {
    const target = diggerCandidates[d];
    target.id = `beaver_${d}`;
    target.name = beaverTemplate.name;
    target.emoji = beaverTemplate.emoji;
    target.isDigger = true;
  }

  const allEntities = sanitizePuzzleEntities(
    [...forageEntities, ...entitiesList, raftOutlet, waterfallLedge, caveDwarf, hiddenCavern],
    level.items
  );

  if (shouldEnforceAntiSilliness(level, safeSteps)) {
    repairSillyFreeItemPlacements(allEntities, level);
  }

  // Verify BOTH exits are independently solvable starting with the kept Axe (`['axe']`)
  const startItems = ['axe'];
  const solvedSea = solvePuzzle(startItems, allEntities, raftOutlet.id, level);
  const solvedCave = solvePuzzle(startItems, allEntities, hiddenCavern.id, level);
  if (!solvedSea || !solvedCave) return null;

  return {
    startItems,
    puzzleEntities: allEntities,
    goalEntityId: hiddenCavern.id,
    solution: solvedCave.path,
    steps: solvedCave.steps,
    levelId: level.id
  };
}

/**
 * Generates a deterministic, solver-verified Waterfall Plunge Cove puzzle
 * where both downstream Sea Raft escape and behind-the-falls Hidden Cavern discovery remain solvable.
 */
export function generateWaterfallCovePuzzle(
  level: LevelDefinition,
  targetSteps: number | Record<string, any> = 5,
  numDiggers = 1,
  seed: SeedInput = null
): PuzzleData | null {
  const resolved =
    typeof targetSteps === 'object' && targetSteps !== null
      ? normalizeWaterfallSettings(targetSteps)
      : normalizeWaterfallSettings({ targetSteps, numDiggers });

  const resolvedSeed = seed ?? `waterfall_${Date.now()}_${Math.floor(Math.random() * 100000)}`;
  const rng = createRNG(resolvedSeed);

  let best: PuzzleData | null = null;
  let bestDiff = Infinity;

  for (let attempt = 0; attempt < 24; attempt++) {
    recordAttempt();
    const candidate = buildWaterfallAttempt(level, resolved.targetSteps, resolved.numDiggers, rng);
    if (!candidate) continue;
    const diff = Math.abs((candidate.steps ?? 0) - resolved.targetSteps);
    if (diff === 0) return { ...candidate, seed: resolvedSeed };
    if (diff < bestDiff) {
      bestDiff = diff;
      best = { ...candidate, seed: resolvedSeed };
    }
  }

  if (best) return best;
  recordAttempt();
  return buildWaterfallAttempt(level, 4, resolved.numDiggers, createRNG(`${resolvedSeed}_fallback`));
}
