import { GENERATOR_MAX_ATTEMPTS, SOLVER_TIME_LIMIT_MS } from '../../constants.ts';
import { createRNG, shuffle } from '../../logic/rng.ts';
import type { SeedInput } from '../../logic/rng.ts';
import { sanitizePuzzleEntities } from '../../logic/rules.ts';
import { solvePuzzle } from '../../logic/solver.ts';
import { HUMAN_TRINKET_BOAT_TIERS, HUMAN_TRINKET_IDS } from '../../logic/underwater.ts';
import type {
  EntityTemplate,
  LevelDefinition,
  PresetType,
  PuzzleData,
  PuzzleEntity,
  PuzzleEntityArray
} from '../../types/index.ts';

const PRESET_ITEM_MAP: Record<string, { id: string; emoji: string; name: string }> = {
  kelp: { id: 'sea_kelp', emoji: '🌿', name: 'Glowing Kelp' },
  starfish: { id: 'starfish', emoji: '⭐', name: 'Starfish' },
  doubloon: { id: 'doubloon', emoji: '🪙', name: 'Gold Doubloon' }
};

/**
 * Procedural 2-Act Puzzle Generator for Under the Sea (`underwater`):
 * - Act 1: Player starts with 0 items, catches depth-tiered fish to trade with
 *   surface boats for human trinkets, trades trinkets to 3 circling Mermaids
 *   for 3x Mermaid Song (`mermaid_voice`), and pays the Sea Witch (`sea_witch`)
 *   to unlock Merman form (infinite air, zero weight slowdown).
 * - Act 2: Surfacing reverts Merman -> Human (free re-transform at Sea Witch).
 *   In the Abyssal Trench (y > 72), player gathers seabed catalysts (`sea_kelp`,
 *   `starfish`, `doubloon`) and trades with Giant Clams & Hermit Crabs to gather
 *   the 8-item offering (across 4 unique slots) demanded by the Giant Octopus
 *   (`giant_octopus`) blocking the exterior Shipwreck hull breach.
 */
export function generateUnderwaterPuzzle(
  level: LevelDefinition,
  targetSteps = 5,
  numDiggers = 1,
  seed: SeedInput = null
): PuzzleData | null {
  const rng = createRNG(seed);
  const startTime = Date.now();
  let bestPuzzle: PuzzleData | null = null;

  const dolphinTpl = level.entities.find((e) => e.id === 'dolphin');
  const witchEnt = level.entities.find((e) => e.id === 'sea_witch');
  const clamTpl = level.entities.find((e) => e.id === 'clam') || { id: 'clam', name: 'Giant Clam', emoji: '🐚' };
  const crabTpl = level.entities.find((e) => e.id === 'crab') || { id: 'crab', name: 'Hermit Crab', emoji: '🦀' };
  const krakenTpl = level.entities.find((e) => e.id === 'giant_octopus') || {
    id: 'giant_octopus',
    name: 'Giant Octopus',
    emoji: '🐙'
  };

  const mermaidTemplates = level.entities.filter((e) => e.id.startsWith('mermaid'));
  const mermaidEmojis = ['🧜‍♀️', '🧜🏻‍♀️', '🧜🏼‍♀️', '🧜🏽‍♀️', '🧜🏾‍♀️'];

  const z1Nodes = level.mapNodes.filter((n) => n.zone === 1 && !n.isGatekeeper && !n.isPreset);
  const z2MermaidNodes = level.mapNodes.filter(
    (n) => n.zone === 2 && !n.isGatekeeper && !n.isPreset && n.id !== 'sea_witch'
  );
  const witchNode = level.mapNodes.find((n) => n.id === 'sea_witch');
  const z3PresetNodes = level.mapNodes.filter((n) => n.zone === 3 && Boolean(n.isPreset));
  const z3ClamNodes = level.mapNodes.filter((n) => n.zone === 3 && Boolean(n.isClamNode));
  const z3CreatureNodes = level.mapNodes.filter(
    (n) => n.zone === 3 && !n.isPreset && !n.isClamNode && !n.isGoalNode && !n.isGatekeeper
  );
  const goalPos = level.mapNodes.find((n) => n.isGoalNode) || { x: 50, y: 94, zone: 3 };

  const difficultySteps = Number(targetSteps) || 5;
  const isEasy = difficultySteps <= 4;
  const isHard = difficultySteps === 7;
  const isExpert = difficultySteps >= 8;

  const tier1Trinkets = HUMAN_TRINKET_IDS.filter((id) => HUMAN_TRINKET_BOAT_TIERS[id] === 'fish');
  const tier2Trinkets = HUMAN_TRINKET_IDS.filter((id) => HUMAN_TRINKET_BOAT_TIERS[id] === 'gold_fish');
  const tier3Trinkets = HUMAN_TRINKET_IDS.filter((id) => HUMAN_TRINKET_BOAT_TIERS[id] === 'blowfish');

  const seabedRelicPool = ['pearl', 'anchor_key', 'shell', 'trident', 'gem', 'abyssal_pearl'];

  for (let attempt = 0; attempt < GENERATOR_MAX_ATTEMPTS; attempt++) {
    if (Date.now() - startTime > SOLVER_TIME_LIMIT_MS && bestPuzzle) break;

    const puzzleEntities: PuzzleEntityArray = [];
    const startItems: string[] = [];

    // 1. Dolphin shuttle elevator in Zone 1 (repeatable, requires any fish per ride)
    const dolphinPos = z1Nodes.find((n) => !n.orbit) || z1Nodes[0];
    if (dolphinTpl && dolphinPos) {
      puzzleEntities.push({
        ...dolphinTpl,
        id: 'dolphin_1',
        emoji: '🐬',
        requires: ['fish', 'gold_fish', 'blowfish'],
        reqType: 'OR',
        reward: null,
        isRepeatable: true,
        x: dolphinPos.x,
        y: dolphinPos.y,
        zone: dolphinPos.zone,
        isGatekeeper: false
      });
    }

    // 2. Act 1: Human trinkets (from Surface Boats) -> 3 Circling Mermaids -> 3x mermaid_voice
    const t1 = shuffle(tier1Trinkets, rng);
    const t2 = shuffle(tier2Trinkets, rng);
    const t3 = shuffle(tier3Trinkets, rng);

    const mermaidReqsList: string[][] = isEasy
      ? [[t1[0]], [t1[1]], [t2[0]]]
      : (isHard || isExpert)
        ? [[t1[0]], [t2[0]], [t3[0], t1[1]]]
        : [[t1[0]], [t2[0]], [t3[0]]];

    const shuffledMermaidReqs = shuffle(mermaidReqsList, rng);

    // Kraken's 2x boat trinket slot scales by difficulty
    const krakenBoatTrinket = isEasy
      ? t1[0]
      : (isHard || isExpert)
        ? t3[0]
        : t2[0];

    const boatOfferedItems = Array.from(new Set([...shuffledMermaidReqs.flat(), krakenBoatTrinket]));
    const boatTradeMap: Record<string, string> = {};
    HUMAN_TRINKET_IDS.forEach((trinketId) => {
      boatTradeMap[trinketId] = HUMAN_TRINKET_BOAT_TIERS[trinketId];
    });
    const safeBoatItems = HUMAN_TRINKET_IDS.filter((id) => !boatOfferedItems.includes(id));

    const mermaidPositions = [
      z1Nodes.find((n) => Boolean(n.orbit)) || { x: 30, y: 31, zone: 1, orbit: { rx: 22, ry: 9, duration: 7.5 } },
      ...z2MermaidNodes
    ].slice(0, 3);

    const shuffledMermaidEmojis = shuffle(mermaidEmojis, rng);
    const shuffledMermaidTpls = shuffle(mermaidTemplates, rng);

    mermaidPositions.forEach((node, idx) => {
      const mTpl = shuffledMermaidTpls[idx % shuffledMermaidTpls.length] || mermaidTemplates[0];
      const reqs = shuffledMermaidReqs[idx] || [boatOfferedItems[0]];
      puzzleEntities.push({
        ...mTpl,
        id: `mermaid_${idx + 1}`,
        emoji: shuffledMermaidEmojis[idx % shuffledMermaidEmojis.length],
        requires: reqs,
        reqType: reqs.length > 1 ? 'AND' : 'OR',
        reward: 'mermaid_voice',
        x: node.x,
        y: node.y,
        zone: node.zone,
        orbit: node.orbit,
        isGatekeeper: false
      });
    });

    // 3. Act 2: All 4 Zone 3 Seabed Pickups (2x sea_kelp, 1x starfish, 1x doubloon)
    z3PresetNodes.forEach((node, idx) => {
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

    const relics = shuffle(seabedRelicPool, rng);
    const midRelicA = relics[0];
    const midRelicB = relics[1];
    const finalRelicA = relics[2];
    const finalRelicB = relics[3];
    const unusedDecoyReward = relics[4];
    const extraDecoyReq = relics[5];

    if (witchEnt && witchNode) {
      puzzleEntities.push({
        ...witchEnt,
        ...witchNode,
        emoji: '😈',
        requires: ['mermaid_voice', 'mermaid_voice', 'mermaid_voice'],
        reqType: 'AND',
        reward: null,
        id: 'sea_witch',
        isGatekeeper: false
      });
    }

    const rawDiggers = numDiggers === undefined || numDiggers === null ? 1 : Number(numDiggers);
    const clampedDiggers = Math.max(0, Math.min(3, Number.isFinite(rawDiggers) ? Math.round(rawDiggers) : 1));
    const shuffledClamNodes = shuffle(z3ClamNodes, rng);
    const deepTraders: PuzzleEntity[] = [];

    for (let i = 0; i < Math.min(clampedDiggers, shuffledClamNodes.length); i++) {
      const node = shuffledClamNodes[i];
      deepTraders.push({
        ...clamTpl,
        id: `clam_${i}`,
        emoji: '🐚',
        requires: ['sea_kelp'],
        reqType: 'OR',
        reward: unusedDecoyReward,
        x: node.x,
        y: node.y,
        zone: node.zone,
        isGatekeeper: false
      });
    }

    const fallbackCreatureNodes = [
      ...shuffledClamNodes.slice(Math.min(clampedDiggers, shuffledClamNodes.length)),
      ...z3CreatureNodes
    ];
    fallbackCreatureNodes.slice(0, 5 - deepTraders.length).forEach((node, idx) => {
      deepTraders.push({
        ...crabTpl,
        id: `${crabTpl.id}_z3_${idx}`,
        emoji: crabTpl.emoji || '🦀',
        requires: ['doubloon'],
        reqType: 'OR',
        reward: unusedDecoyReward,
        x: node.x,
        y: node.y,
        zone: node.zone,
        isGatekeeper: false
      });
    });

    const orderedDeepTraders = shuffle(deepTraders, rng);
    let krakenReqs: string[];

    if (isEasy) {
      // Easy: 3x Fish + 2x T1 Boat Trinket + 2x Glowing Kelp + 1x 1-step Relic (starfish -> finalRelicA) = 8 items
      orderedDeepTraders[0].requires = ['starfish'];
      orderedDeepTraders[0].reqType = 'OR';
      orderedDeepTraders[0].reward = finalRelicA;
      orderedDeepTraders[0].rewardCount = 1;

      const safeDecoys = [midRelicA, midRelicB, finalRelicB, extraDecoyReq];
      for (let i = 1; i < orderedDeepTraders.length; i++) {
        orderedDeepTraders[i].requires = [safeDecoys[(i - 1) % safeDecoys.length]];
        orderedDeepTraders[i].reqType = 'OR';
        orderedDeepTraders[i].reward = unusedDecoyReward;
        orderedDeepTraders[i].rewardCount = 1;
      }

      krakenReqs = [
        'fish', 'fish', 'fish',
        krakenBoatTrinket, krakenBoatTrinket,
        'sea_kelp', 'sea_kelp',
        finalRelicA
      ];
    } else if (isHard) {
      // Hard: 3x Lanternfish + 2x T3 Boat Trinket + 2x 1-step Relic A + 1x 2-step Relic B = 8 items
      orderedDeepTraders[0].requires = ['doubloon'];
      orderedDeepTraders[0].reqType = 'OR';
      orderedDeepTraders[0].reward = finalRelicA;
      orderedDeepTraders[0].rewardCount = 2;

      orderedDeepTraders[1].requires = ['sea_kelp'];
      orderedDeepTraders[1].reqType = 'OR';
      orderedDeepTraders[1].reward = midRelicB;
      orderedDeepTraders[1].rewardCount = 1;

      orderedDeepTraders[2].requires = [midRelicB];
      orderedDeepTraders[2].reqType = 'OR';
      orderedDeepTraders[2].reward = finalRelicB;
      orderedDeepTraders[2].rewardCount = 1;

      const safeDecoys = [midRelicA, extraDecoyReq];
      for (let i = 3; i < orderedDeepTraders.length; i++) {
        orderedDeepTraders[i].requires = [safeDecoys[(i - 3) % safeDecoys.length]];
        orderedDeepTraders[i].reqType = 'OR';
        orderedDeepTraders[i].reward = unusedDecoyReward;
        orderedDeepTraders[i].rewardCount = 1;
      }

      krakenReqs = [
        'blowfish', 'blowfish', 'blowfish',
        krakenBoatTrinket, krakenBoatTrinket,
        finalRelicA, finalRelicA,
        finalRelicB
      ];
    } else if (isExpert) {
      // Expert: 2x Lanternfish + 2x T3 Boat Trinket + 2x Forged Relic A (2-step) + 2x Forged Relic B (2-step) = 8 items
      orderedDeepTraders[0].requires = ['sea_kelp'];
      orderedDeepTraders[0].reqType = 'OR';
      orderedDeepTraders[0].reward = midRelicA;
      orderedDeepTraders[0].rewardCount = 1;

      orderedDeepTraders[1].requires = [midRelicA];
      orderedDeepTraders[1].reqType = 'OR';
      orderedDeepTraders[1].reward = finalRelicA;
      orderedDeepTraders[1].rewardCount = 2;

      orderedDeepTraders[2].requires = ['starfish'];
      orderedDeepTraders[2].reqType = 'OR';
      orderedDeepTraders[2].reward = midRelicB;
      orderedDeepTraders[2].rewardCount = 1;

      orderedDeepTraders[3].requires = [midRelicB];
      orderedDeepTraders[3].reqType = 'OR';
      orderedDeepTraders[3].reward = finalRelicB;
      orderedDeepTraders[3].rewardCount = 2;

      orderedDeepTraders[4].requires = [extraDecoyReq];
      orderedDeepTraders[4].reqType = 'OR';
      orderedDeepTraders[4].reward = unusedDecoyReward;
      orderedDeepTraders[4].rewardCount = 1;

      krakenReqs = [
        'blowfish', 'blowfish',
        krakenBoatTrinket, krakenBoatTrinket,
        finalRelicA, finalRelicA,
        finalRelicB, finalRelicB
      ];
    } else {
      // Normal: 3x Goldfish + 2x T2 Boat Trinket + 2x Glowing Kelp + 1x 2-step Relic (starfish -> mid -> finalRelicA) = 8 items
      orderedDeepTraders[0].requires = ['starfish'];
      orderedDeepTraders[0].reqType = 'OR';
      orderedDeepTraders[0].reward = midRelicA;
      orderedDeepTraders[0].rewardCount = 1;

      orderedDeepTraders[1].requires = [midRelicA];
      orderedDeepTraders[1].reqType = 'OR';
      orderedDeepTraders[1].reward = finalRelicA;
      orderedDeepTraders[1].rewardCount = 1;

      const safeDecoys = [midRelicB, finalRelicB, extraDecoyReq];
      for (let i = 2; i < orderedDeepTraders.length; i++) {
        orderedDeepTraders[i].requires = [safeDecoys[(i - 2) % safeDecoys.length]];
        orderedDeepTraders[i].reqType = 'OR';
        orderedDeepTraders[i].reward = unusedDecoyReward;
        orderedDeepTraders[i].rewardCount = 1;
      }

      krakenReqs = [
        'gold_fish', 'gold_fish', 'gold_fish',
        krakenBoatTrinket, krakenBoatTrinket,
        'sea_kelp', 'sea_kelp',
        finalRelicA
      ];
    }

    const giantOctopus: PuzzleEntity = {
      ...krakenTpl,
      id: 'giant_octopus',
      name: krakenTpl.name || 'Giant Octopus',
      emoji: '🐙',
      requires: krakenReqs,
      reqType: 'AND',
      reward: null,
      x: goalPos.x,
      y: goalPos.y,
      zone: 3,
      isGatekeeper: false,
      isGoal: true
    };

    puzzleEntities.push(...deepTraders, giantOctopus);

    const sanitizedEntities: PuzzleEntityArray = sanitizePuzzleEntities(puzzleEntities, level.items);
    sanitizedEntities.boatOfferedItem = boatOfferedItems[0];
    sanitizedEntities.boatOfferedItems = boatOfferedItems;
    sanitizedEntities.boatTradeMap = boatTradeMap;

    const solved = solvePuzzle(startItems, sanitizedEntities, 'giant_octopus', level, {
      boatOfferedItems,
      boatTradeMap
    });

    if (solved) {
      const candidate: PuzzleData = {
        startItems,
        boatOfferedItem: boatOfferedItems[0],
        boatOfferedItems,
        boatTradeMap,
        safeBoatItems: safeBoatItems.length > 0 ? safeBoatItems : [boatOfferedItems[0]],
        puzzleEntities: sanitizedEntities,
        goalEntityId: 'giant_octopus',
        solution: solved.path,
        steps: solved.steps
      };
      return candidate;
    }
  }

  return bestPuzzle;
}
