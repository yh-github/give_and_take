import { GENERATOR_MAX_ATTEMPTS } from '../../constants.ts';
import { createRNG, shuffle } from '../../logic/rng.ts';
import type { SeedInput } from '../../logic/rng.ts';
import { sanitizePuzzleEntities } from '../../logic/rules.ts';
import { assignTradeRolesAwayFromFreeItems, shouldEnforceAntiSilliness } from '../../logic/antiSilliness.ts';
import { recordAttempt } from '../../logic/generationDiagnostics.ts';
import { solvePuzzle } from '../../logic/solver.ts';
import type {
  EntityTemplate,
  LevelDefinition,
  PresetType,
  PuzzleData,
  PuzzleEntity,
  PuzzleEntityArray
} from '../../types/index.ts';
import { pickShape, wreckClamCount } from '../sea_shared/tiers.ts';
import { shipwreckTierOf, type ShipwreckItemRole } from './tiers.ts';

const PRESET_ITEM_MAP: Record<string, { id: string; emoji: string; name: string }> = {
  kelp: { id: 'sea_kelp', emoji: '🌿', name: 'Glowing Kelp' },
  starfish: { id: 'starfish', emoji: '⭐', name: 'Starfish' },
  doubloon: { id: 'doubloon', emoji: '🪙', name: 'Gold Doubloon' },
  spyglass: { id: 'spyglass', emoji: '🔭', name: 'Brass Spyglass' }
};

/** Genuine treasures the Sea Witch values (never random sea clutter like conch shells). */
const WITCH_TREASURE_POOL = [
  'pearl',
  'chalice',
  'trident',
  'abyssal_pearl',
  'gem',
  'compass'
] as const;

/** Intermediate/barter items used inside flooded wreck & clam trade chains. */
const BARTER_RELIC_POOL = [
  'shell',
  'pearl',
  'chalice',
  'trident',
  'abyssal_pearl',
  'gem'
] as const;

const DECOY_INPUT_POOL = ['sea_kelp', 'starfish', 'doubloon', 'spyglass', 'shell'] as const;

/**
 * Procedural Puzzle Generator for Ship Wreck (`shipwreck`):
 * - Hero starts on the seabed transformed as a Merman (`startsTransformed: true`).
 * - Flooded wreck decks & reef house free salvage presets, Giant Clams (click-to-close), Crabs, and Octopuses.
 * - Merman gathers 2–3 treasures for the Sea Witch on the seabed to become Human (`16` air),
 *   plus the key/gear needed to unlock the Captain's Treasure Chest inside the dry bow Air Pocket.
 * - `targetSteps` selects a tier (`tiers.ts`), and the seed one of its puzzle shapes. `numDiggers` sets the number of
 *   Giant Clams (`wreckClamCount`), each of which adds a trader that the solution does not need.
 */
export function generateShipwreckPuzzle(
  level: LevelDefinition,
  targetSteps = 5,
  numDiggers = 1,
  seed: SeedInput = null
): PuzzleData | null {
  const rng = createRNG(seed);

  const witchTpl = level.entities.find((e) => e.id === 'sea_witch');
  const clamTpl = level.entities.find((e) => e.id === 'clam') || { id: 'clam', name: 'Giant Clam', emoji: '🐚' };
  const crabTpl = level.entities.find((e) => e.id === 'crab') || { id: 'crab', name: 'Hermit Crab', emoji: '🦀' };
  const octopusTpl = level.entities.find((e) => e.id === 'octopus') || { id: 'octopus', name: 'Octopus', emoji: '🐙' };
  const chestTpl = level.entities.find((e) => e.id === 'captains_chest') || {
    id: 'captains_chest',
    name: "Captain's Treasure",
    emoji: '🧰'
  };

  const witchNode = level.mapNodes.find((n) => n.id === 'sea_witch') || { x: 11, y: 69, zone: 1 };
  const presetNodes = level.mapNodes.filter((n) => Boolean(n.isPreset));
  const clamNodes = level.mapNodes.filter((n) => Boolean(n.isClamNode));
  const creatureNodes = level.mapNodes.filter(
    (n) => !n.isPreset && !n.isClamNode && !n.isGoalNode && !n.isGatekeeper && n.id !== 'sea_witch'
  );
  const goalNode = level.mapNodes.find((n) => n.isGoalNode) || { x: 81, y: 23, zone: 5, requiresHuman: true };

  const difficultySteps = Math.max(3, Number(targetSteps) || 5);
  const clamCount = wreckClamCount(numDiggers);
  const tier = shipwreckTierOf(difficultySteps);
  const shape = pickShape(tier.shapes, seed);
  const enforceFreeItemSeparation = shouldEnforceAntiSilliness(level, targetSteps);

  const maxAttempts = Math.min(GENERATOR_MAX_ATTEMPTS, 200);
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    recordAttempt();

    const puzzleEntities: PuzzleEntityArray = [];
    const startItems: string[] = tier.startsWithShell ? ['shell'] : [];

    // 1. Free salvage presets inside seabed & flooded holds
    presetNodes.forEach((node, idx) => {
      const presetKey = typeof node.isPreset === 'string' ? node.isPreset : 'kelp';
      const itemMeta = PRESET_ITEM_MAP[presetKey] || PRESET_ITEM_MAP.kelp;
      puzzleEntities.push({
        id: `preset_${presetKey}_${idx}`,
        name: itemMeta.name,
        emoji: itemMeta.emoji,
        requires: [],
        reqType: 'AND',
        reward: itemMeta.id,
        x: node.x,
        y: node.y,
        zone: node.zone,
        isPreset: presetKey as PresetType,
        isGatekeeper: false
      });
    });

    // 2. Build candidate Giant Clams & Crab/Octopus traders
    const shuffledClamNodes = shuffle(clamNodes, rng);
    const shuffledCreatureNodes = shuffle(creatureNodes, rng);
    const creatureRoster: EntityTemplate[] = shuffle([crabTpl, octopusTpl, crabTpl, octopusTpl], rng);

    const activeClamNodes = shuffledClamNodes.slice(0, clamCount);
    const remainingNodesForCreatures = [
      ...shuffledCreatureNodes,
      ...shuffledClamNodes.slice(clamCount)
    ];

    const clamTraders: PuzzleEntity[] = activeClamNodes.map((node, idx) => ({
      ...clamTpl,
      id: `clam_${idx}`,
      emoji: '🐚',
      requires: ['sea_kelp'],
      reqType: 'OR',
      reward: 'pearl',
      x: node.x,
      y: node.y,
      zone: node.zone,
      isGatekeeper: false
    }));

    const creatureTraders: PuzzleEntity[] = remainingNodesForCreatures.map((node, idx) => {
      const tpl = creatureRoster[idx % creatureRoster.length];
      return {
        ...tpl,
        id: `${tpl.id}_deck_${idx}`,
        emoji: tpl.emoji,
        requires: ['starfish'],
        reqType: 'OR',
        reward: 'trident',
        x: node.x,
        y: node.y,
        zone: node.zone,
        isGatekeeper: false
      };
    });

    const chestReqs: string[] = tier.chestWants.map((role) => (role === 'key' ? 'anchor_key' : role));
    const availableWitchTreasures = shuffle(
      WITCH_TREASURE_POOL.filter((id) => !chestReqs.includes(id)),
      rng
    );
    const t1 = availableWitchTreasures[0];
    const t2 = availableWitchTreasures[1];
    const t3 = availableWitchTreasures[2];

    const usedInCore = new Set<string>([t1, t2, t3, ...chestReqs]);
    const availableIntermediates = shuffle(
      BARTER_RELIC_POOL.filter((id) => !usedInCore.has(id)),
      rng
    );
    const mid1 = availableIntermediates[0] || 'shell';
    const mid2 = availableIntermediates[1] || 'gem';
    const decoyReward = availableIntermediates[2] || 'shell';

    const coreTraders = shuffle(
      [...clamTraders, ...creatureTraders.slice(0, Math.max(0, 7 - clamTraders.length))],
      rng
    );
    const coreIds = new Set(coreTraders.map((t) => t.id));
    const allTraders = [
      ...coreTraders,
      ...clamTraders.filter((t) => !coreIds.has(t.id)),
      ...creatureTraders.filter((t) => !coreIds.has(t.id))
    ];

    const itemOf: Record<ShipwreckItemRole, string> = {
      kelp: 'sea_kelp',
      starfish: 'starfish',
      doubloon: 'doubloon',
      spyglass: 'spyglass',
      shell: 'shell',
      relic1: mid1,
      relic2: mid2,
      firstRelic: mid2 === 'shell' ? mid2 : mid1,
      lastRelic: mid2 === 'shell' ? mid1 : mid2,
      treasure1: t1,
      treasure2: t2,
      treasure3: t3,
      key: 'anchor_key',
      compass: 'compass'
    };
    const activeTraders: PuzzleEntity[] = shape.trades.map((trade, i) => {
      const trader = allTraders[i];
      trader.requires = trade.wants.map((role) => itemOf[role]);
      trader.reqType = trade.wants.length > 1 ? 'AND' : 'OR';
      trader.reward = itemOf[trade.gives];
      if (trade.count) trader.rewardCount = trade.count;
      return trader;
    });
    const witchReqs = shape.witchWants.map((role) => itemOf[role]);

    // Extra traders lead nowhere. Giant Clams come first, so that every clam takes part in the puzzle.
    const spareTraders = allTraders.slice(shape.trades.length);
    const isClam = (t: PuzzleEntity) => t.id.startsWith('clam');
    const orderedDecoys = [...spareTraders.filter(isClam), ...spareTraders.filter((t) => !isClam(t))];
    const targetExtraDecoys = Math.min(
      orderedDecoys.length,
      clamCount >= 3 ? Infinity : tier.decoys + clamCount
    );

    const decoyInputs = shuffle([...DECOY_INPUT_POOL], rng);
    for (let i = 0; i < targetExtraDecoys; i++) {
      const decoy = orderedDecoys[i];
      const req = decoyInputs[i % decoyInputs.length];
      const altReward = i % 2 === 0 ? decoyReward : 'shell';
      decoy.requires = [req];
      decoy.reqType = 'OR';
      decoy.reward = altReward === req ? decoyReward : altReward;
      activeTraders.push(decoy);
    }

    const seaWitch: PuzzleEntity = {
      ...(witchTpl || { id: 'sea_witch', name: 'Sea Witch', emoji: '😈' }),
      id: 'sea_witch',
      emoji: '😈',
      requires: witchReqs,
      reqType: 'AND',
      reward: null,
      x: witchNode.x,
      y: witchNode.y,
      zone: witchNode.zone,
      isGatekeeper: false
    };

    const captainsChest: PuzzleEntity = {
      ...chestTpl,
      id: 'captains_chest',
      name: chestTpl.name || "Captain's Treasure",
      emoji: '🧰',
      requires: chestReqs,
      reqType: 'AND',
      reward: null,
      x: goalNode.x,
      y: goalNode.y,
      zone: goalNode.zone,
      isGatekeeper: false,
      isGoal: true,
      requiresHuman: true
    };

    puzzleEntities.push(seaWitch, ...activeTraders, captainsChest);

    // Salvage presets sit on fixed map nodes, and some trader nodes are within the free-item
    // separation of them (e.g. the doubloon at (47,73) vs the deck creatures at (46,56)/(37,69)).
    // Swap trade roles between traders so nobody asks for salvage lying next to it, instead of
    // relying on whole-puzzle regeneration (which could not always resolve it).
    if (enforceFreeItemSeparation) {
      const traderIds = new Set(activeTraders.map((t) => t.id));
      assignTradeRolesAwayFromFreeItems(puzzleEntities, level, (e) => traderIds.has(e.id));
    }

    const sanitizedEntities = sanitizePuzzleEntities(puzzleEntities, level.items);
    const solved = solvePuzzle(startItems, sanitizedEntities, 'captains_chest', level);
    if (solved) {
      return {
        startItems,
        puzzleEntities: sanitizedEntities,
        goalEntityId: 'captains_chest',
        solution: solved.path,
        steps: solved.steps
      };
    }
  }

  return null;
}
