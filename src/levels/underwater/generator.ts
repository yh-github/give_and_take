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

const SAND_MOUND_ITEMS: ReadonlyArray<{ id: string; emoji: string; name: string }> = [
  { id: 'doubloon', emoji: '🪙', name: 'Gold Doubloon' },
  { id: 'starfish', emoji: '⭐', name: 'Starfish' }
];

/**
 * Procedural 2-Act Puzzle Generator for Under the Sea (`underwater`):
 * - Act 1: Player starts with 0 items, catches depth-tiered fish to trade with
 *   surface boats for human trinkets, trades trinkets to 3 circling Mermaids
 *   for 3x Mermaid Song (`mermaid_voice`), and pays the Sea Witch (`sea_witch`)
 *   to unlock Merman form (infinite air, zero weight slowdown).
 * - Act 2: Merman form persists on surfacing (free air refill, no re-transform tax).
 *   In the Abyssal Trench (y > 72), player gathers seabed catalysts or trades directly
 *   with Giant Clams & Hermit Crabs (optional buried sand mounds hide doubloon/starfish
 *   shortcuts) to gather the 8-item offering (across 4 unique slots) demanded by the
 *   Giant Octopus (`giant_octopus`) blocking the exterior Shipwreck hull breach.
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

    // Kraken's 2x boat trinket slot & optional deep-trader trinket scale by difficulty
    const krakenBoatTrinket = isEasy
      ? t1[0]
      : (isHard || isExpert)
        ? t3[0]
        : t2[0];
    const extraEasyTrinket = isEasy ? (t1[1] || t1[0]) : null;
    const expertTraderTrinket = isExpert ? (t2[1] || t2[0]) : null;

    const boatOfferedItems = Array.from(
      new Set([
        ...shuffledMermaidReqs.flat(),
        krakenBoatTrinket,
        ...(extraEasyTrinket ? [extraEasyTrinket] : []),
        ...(expertTraderTrinket ? [expertTraderTrinket] : [])
      ])
    );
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

    // 3. Act 2: Half-buried seabed sand mounds (doubloon, starfish)
    const shuffledMoundItems = shuffle([...SAND_MOUND_ITEMS], rng);
    z3PresetNodes.forEach((node, idx) => {
      const itemMeta = shuffledMoundItems[idx % shuffledMoundItems.length];
      puzzleEntities.push({
        id: `preset_sand_mound_${idx}`,
        name: itemMeta.name,
        emoji: itemMeta.emoji,
        requires: [],
        reqType: 'AND',
        reward: itemMeta.id,
        x: node.x,
        y: node.y,
        zone: node.zone,
        isPreset: 'sand_mound',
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

    const rawDiggers = numDiggers === undefined || numDiggers === null ? 2 : Number(numDiggers);
    const clampedDiggers = Math.max(0, Math.min(4, Number.isFinite(rawDiggers) ? Math.round(rawDiggers) : 2));
    const shuffledClamNodes = shuffle(z3ClamNodes, rng);
    const clamTraders: PuzzleEntity[] = [];

    for (let i = 0; i < Math.min(clampedDiggers, shuffledClamNodes.length); i++) {
      const node = shuffledClamNodes[i];
      clamTraders.push({
        ...clamTpl,
        id: `clam_${i}`,
        emoji: '🐚',
        requires: ['doubloon'],
        reqType: 'OR',
        reward: unusedDecoyReward,
        x: node.x,
        y: node.y,
        zone: node.zone,
        isGatekeeper: false
      });
    }

    // Crabs prefer grounded seabed floor nodes (y >= 88) before rocky side ledges
    const rawFallbackNodes = [
      ...shuffledClamNodes.slice(Math.min(clampedDiggers, shuffledClamNodes.length)),
      ...z3CreatureNodes
    ];
    const fallbackCreatureNodes = [
      ...rawFallbackNodes.filter((n) => n.y >= 88),
      ...rawFallbackNodes.filter((n) => n.y < 88)
    ];
    const crabTraders: PuzzleEntity[] = [];
    fallbackCreatureNodes.slice(0, 5 - clamTraders.length).forEach((node, idx) => {
      crabTraders.push({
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

    // Reserve decoy Clams cleanly so whenever 2+ Clams exist, at least one Clam is a real path step
    // and at least one Clam is a fake memory decoy asking for an affordable real item.
    const shuffledClams = shuffle(clamTraders, rng);
    const shuffledCrabs = shuffle(crabTraders, rng);
    const decoyClam = shuffledClams.length >= 2 ? shuffledClams.pop()! : null;
    const secondDecoyClam = !isExpert && shuffledClams.length >= 3 ? shuffledClams.pop()! : null;
    const realPool = [...shuffledClams, ...shuffledCrabs];
    const deepTraders: PuzzleEntity[] = [
      ...realPool,
      ...(decoyClam ? [decoyClam] : []),
      ...(secondDecoyClam ? [secondDecoyClam] : [])
    ];
    let krakenReqs: string[];

    if (isEasy) {
      // Easy (solvable without mounds): realPool[0] takes fish OR optional doubloon -> 2x Relic A
      realPool[0].requires = ['fish', 'doubloon'];
      realPool[0].reqType = 'OR';
      realPool[0].reward = finalRelicA;
      realPool[0].rewardCount = 2;

      const affordableDecoys = ['starfish', extraDecoyReq, midRelicA, midRelicB];
      for (let i = 1; i < deepTraders.length; i++) {
        deepTraders[i].requires = [affordableDecoys[(i - 1) % affordableDecoys.length]];
        deepTraders[i].reqType = 'OR';
        deepTraders[i].reward = unusedDecoyReward;
        deepTraders[i].rewardCount = 1;
      }

      krakenReqs = [
        'fish', 'fish', 'fish',
        krakenBoatTrinket, krakenBoatTrinket,
        extraEasyTrinket || t1[0],
        finalRelicA, finalRelicA
      ];
    } else if (isHard) {
      // Hard (solvable without mounds): optional doubloon/starfish mounds skip Lanternfish/Goldfish steps
      realPool[0].requires = ['blowfish', 'doubloon'];
      realPool[0].reqType = 'OR';
      realPool[0].reward = finalRelicA;
      realPool[0].rewardCount = 2;

      realPool[1].requires = ['gold_fish', 'starfish'];
      realPool[1].reqType = 'OR';
      realPool[1].reward = midRelicB;
      realPool[1].rewardCount = 1;

      realPool[2].requires = [midRelicB];
      realPool[2].reqType = 'OR';
      realPool[2].reward = finalRelicB;
      realPool[2].rewardCount = 1;

      if (decoyClam) {
        decoyClam.requires = ['blowfish'];
        decoyClam.reqType = 'OR';
        decoyClam.reward = unusedDecoyReward;
        decoyClam.rewardCount = 1;
      }
      if (secondDecoyClam) {
        secondDecoyClam.requires = ['gold_fish'];
        secondDecoyClam.reqType = 'OR';
        secondDecoyClam.reward = unusedDecoyReward;
        secondDecoyClam.rewardCount = 1;
      }
      for (let i = 3; i < realPool.length; i++) {
        realPool[i].requires = ['starfish'];
        realPool[i].reqType = 'OR';
        realPool[i].reward = unusedDecoyReward;
        realPool[i].rewardCount = 1;
      }

      krakenReqs = [
        'blowfish', 'blowfish', 'blowfish',
        krakenBoatTrinket, krakenBoatTrinket,
        finalRelicA, finalRelicA,
        finalRelicB
      ];
    } else if (isExpert) {
      // Expert (solvable without mounds): optional doubloon/starfish mounds shortcut 2-step relic chains
      realPool[0].requires = [expertTraderTrinket || krakenBoatTrinket, 'doubloon'];
      realPool[0].reqType = 'OR';
      realPool[0].reward = midRelicA;
      realPool[0].rewardCount = 1;

      realPool[1].requires = [midRelicA];
      realPool[1].reqType = 'OR';
      realPool[1].reward = finalRelicA;
      realPool[1].rewardCount = 2;

      realPool[2].requires = ['blowfish', 'starfish'];
      realPool[2].reqType = 'OR';
      realPool[2].reward = midRelicB;
      realPool[2].rewardCount = 1;

      realPool[3].requires = [midRelicB];
      realPool[3].reqType = 'OR';
      realPool[3].reward = finalRelicB;
      realPool[3].rewardCount = 2;

      if (decoyClam) {
        decoyClam.requires = [expertTraderTrinket || krakenBoatTrinket];
        decoyClam.reqType = 'OR';
        decoyClam.reward = unusedDecoyReward;
        decoyClam.rewardCount = 1;
      }
      if (secondDecoyClam) {
        secondDecoyClam.requires = ['doubloon'];
        secondDecoyClam.reqType = 'OR';
        secondDecoyClam.reward = unusedDecoyReward;
        secondDecoyClam.rewardCount = 1;
      }
      for (let i = 4; i < realPool.length; i++) {
        realPool[i].requires = ['starfish'];
        realPool[i].reqType = 'OR';
        realPool[i].reward = extraDecoyReq;
        realPool[i].rewardCount = 1;
      }

      krakenReqs = [
        'blowfish', 'blowfish',
        krakenBoatTrinket, krakenBoatTrinket,
        finalRelicA, finalRelicA,
        finalRelicB, finalRelicB
      ];
    } else {
      // Normal (solvable without mounds): optional doubloon/starfish mounds skip Goldfish trades
      realPool[0].requires = ['gold_fish', 'doubloon'];
      realPool[0].reqType = 'OR';
      realPool[0].reward = midRelicA;
      realPool[0].rewardCount = 1;

      realPool[1].requires = [midRelicA];
      realPool[1].reqType = 'OR';
      realPool[1].reward = finalRelicA;
      realPool[1].rewardCount = 2;

      realPool[2].requires = ['gold_fish', 'starfish'];
      realPool[2].reqType = 'OR';
      realPool[2].reward = finalRelicB;
      realPool[2].rewardCount = 1;

      if (decoyClam) {
        decoyClam.requires = ['gold_fish'];
        decoyClam.reqType = 'OR';
        decoyClam.reward = unusedDecoyReward;
        decoyClam.rewardCount = 1;
      }
      if (secondDecoyClam) {
        secondDecoyClam.requires = ['starfish'];
        secondDecoyClam.reqType = 'OR';
        secondDecoyClam.reward = unusedDecoyReward;
        secondDecoyClam.rewardCount = 1;
      }
      for (let i = 3; i < realPool.length; i++) {
        realPool[i].requires = ['starfish'];
        realPool[i].reqType = 'OR';
        realPool[i].reward = unusedDecoyReward;
        realPool[i].rewardCount = 1;
      }

      krakenReqs = [
        'gold_fish', 'gold_fish', 'gold_fish',
        krakenBoatTrinket, krakenBoatTrinket,
        finalRelicA, finalRelicA,
        finalRelicB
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

    // Buried sand mounds are strictly optional shortcuts: verify solvability on non-mound entities
    const nonMoundEntities: PuzzleEntityArray = sanitizedEntities.filter(
      (e) => e.isPreset !== 'sand_mound'
    );
    nonMoundEntities.boatOfferedItem = boatOfferedItems[0];
    nonMoundEntities.boatOfferedItems = boatOfferedItems;
    nonMoundEntities.boatTradeMap = boatTradeMap;

    const solved = solvePuzzle(startItems, nonMoundEntities, 'giant_octopus', level, {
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
