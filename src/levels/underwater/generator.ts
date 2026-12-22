import { GENERATOR_MAX_ATTEMPTS } from '../../constants.ts';
import { createRNG, shuffle } from '../../logic/rng.ts';
import type { SeedInput } from '../../logic/rng.ts';
import { sanitizePuzzleEntities } from '../../logic/rules.ts';
import {
  assignTradeRolesAwayFromFreeItems,
  computeScaledEntityDistance,
  entityConsumesItem,
  findSillyFreeItemPairs,
  getMinFreeItemSeparation,
  shouldEnforceAntiSilliness
} from '../../logic/antiSilliness.ts';
import { recordAttempt, recordRepair } from '../../logic/generationDiagnostics.ts';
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

// Unmistakably shiny oceanic treasures eligible for the deepest Mermaid's Act-1 demand
const GLEAMING_SEA_TREASURES: readonly string[] = ['pearl', 'gem', 'abyssal_pearl', 'trident'];

const SAND_MOUND_CANDIDATE_SPOTS: ReadonlyArray<{ x: number; y: number }> = [
  { x: 18, y: 94 },
  { x: 28, y: 96 },
  { x: 41, y: 95 },
  { x: 22, y: 91 },
  { x: 47, y: 93 }
];

/** Clearance a sand mound keeps from deep traders and from the other mound when the seabed allows it. */
const MOUND_TRADER_CLEARANCE = 8.5;
const MOUND_MOUND_CLEARANCE = 12;
/** Closer than this (in world units) two entities overlap: the Level Checker's `entity_spacing`. */
const MIN_WORLD_SPACING = 8;

/**
 * The open seabed spot (within the sand mounds' own bounds) farthest from every placed trader and mound,
 * relative to the clearance each needs. Used when no candidate spot is clear, so a mound never ends up
 * stacked on a crab, a clam or the other mound. Deterministic: it draws nothing from the RNG.
 */
export function findOpenSeabedSpot(
  traders: ReadonlyArray<{ x: number; y: number }>,
  mounds: ReadonlyArray<{ x: number; y: number }>
): { x: number; y: number } {
  let best = { x: 24, y: 95 };
  let bestRoom = -Infinity;
  for (let y = 90; y <= 97; y++) {
    for (let x = 14; x <= 50; x++) {
      let room = Infinity;
      for (const t of traders) room = Math.min(room, Math.hypot(t.x - x, t.y - y) / MOUND_TRADER_CLEARANCE);
      for (const m of mounds) room = Math.min(room, Math.hypot(m.x - x, m.y - y) / MOUND_MOUND_CLEARANCE);
      if (room > bestRoom) {
        bestRoom = room;
        best = { x, y };
      }
    }
  }
  return best;
}

/**
 * Moves any buried sand mound that lies too close to an entity wanting its item (the Giant Octopus or a
 * doubloon trader) to the seabed spot farthest from those consumers, keeping the usual trader/mound
 * clearance. When the only good spots are blocked by the other mound, that mound is moved to one of its
 * own good spots as well. Mounds are placed before trade roles exist, so this runs once roles are known.
 * Deterministic (no RNG): puzzles whose mounds were already fine are left byte-identical.
 */
export function relocateMoundsAwayFromConsumers(
  entities: PuzzleEntity[],
  level: Pick<LevelDefinition, 'mechanics'>,
  traderSlots: ReadonlyArray<{ x: number; y: number }>
): void {
  type Spot = { x: number; y: number; separation: number };
  const minSeparation = getMinFreeItemSeparation(level);
  const mounds = entities.filter((e) => e.isPreset === 'sand_mound');
  const apart = (a: { x: number; y: number }, b: { x: number; y: number }) =>
    Math.hypot(a.x - b.x, a.y - b.y) >= MOUND_MOUND_CLEARANCE;

  const separationFor = (mound: PuzzleEntity, pt: { x: number; y: number }): number => {
    const consumers = entities.filter((e) => e !== mound && mound.reward && entityConsumesItem(e, mound.reward));
    return consumers.length === 0
      ? Infinity
      : Math.min(...consumers.map((c) => computeScaledEntityDistance(pt, c, level)));
  };

  // Every spot in the mound band (x 14-50, y 90-97, as the jitter and findOpenSeabedSpot use) that clears
  // the traders, best separation first; `onlyGood` keeps those far enough from the mound's consumers.
  // Spots depend only on traders and consumers (never on mound positions), so cache them per mound.
  const spotCache = new Map<string, Spot[]>();
  const spotsFor = (mound: PuzzleEntity, onlyGood: boolean): Spot[] => {
    const key = `${mound.id}|${onlyGood}`;
    const cached = spotCache.get(key);
    if (cached) return cached;
    const spots: Spot[] = [];
    for (let y = 90; y <= 97; y++) {
      for (let x = 14; x <= 50; x++) {
        if (!traderSlots.every((t) => Math.hypot(t.x - x, t.y - y) >= MOUND_TRADER_CLEARANCE)) continue;
        const separation = separationFor(mound, { x, y });
        if (!onlyGood || separation >= minSeparation) spots.push({ x, y, separation });
      }
    }
    spots.sort((a, b) => b.separation - a.separation);
    spotCache.set(key, spots);
    return spots;
  };

  for (const mound of mounds) {
    const sillyIds = new Set(findSillyFreeItemPairs(entities, level).map((p) => p.pickupId));
    if (!sillyIds.has(mound.id) || !mound.reward) continue;
    const others = mounds.filter((m) => m !== mound);

    let placed = false;
    for (const spot of spotsFor(mound, true)) {
      const blockers = others.filter((o) => !apart(o, spot));
      const moves = new Map<PuzzleEntity, Spot>();
      for (const blocker of blockers) {
        const settled = others.filter((o) => o !== blocker && !blockers.includes(o));
        const target = spotsFor(blocker, true).find(
          (b) => apart(b, spot) && settled.every((o) => apart(o, b)) && [...moves.values()].every((m) => apart(m, b))
        );
        if (!target) break;
        moves.set(blocker, target);
      }
      if (moves.size !== blockers.length) continue;
      recordRepair('mound_relocation');
      mound.x = spot.x;
      mound.y = spot.y;
      moves.forEach((target, blocker) => {
        blocker.x = target.x;
        blocker.y = target.y;
      });
      placed = true;
      break;
    }
    if (placed) continue;

    // No fully clear arrangement: at least take the clearest spot that keeps the mounds apart.
    const fallback = spotsFor(mound, false).find((s) => others.every((o) => apart(o, s)));
    if (fallback && fallback.separation > separationFor(mound, mound)) {
      recordRepair('mound_relocation');
      mound.x = fallback.x;
      mound.y = fallback.y;
    }
  }
}

/**
 * Finds the roomiest pair of seabed spots that clears every trader and lies far enough from everyone who wants a
 * doubloon, and moves both buried mounds there. Distances are in world units (the map is over four screens tall), so
 * spots right above or below a trader count as clear, unlike in the map-percent checks. Returns
 * false, moving nothing, when the seabed has no such pair.
 */
function placeMoundPair(entities: PuzzleEntity[], level: Pick<LevelDefinition, 'mechanics'>): boolean {
  const mounds = entities.filter((e) => e.isPreset === 'sand_mound');
  if (mounds.length !== 2) return false;
  const others = entities.filter((e) => !mounds.includes(e));
  const buyers = others.filter((e) => entityConsumesItem(e, 'doubloon'));
  const minSeparation = getMinFreeItemSeparation(level);

  const spots: Array<{ x: number; y: number; room: number }> = [];
  for (let y = 90; y <= 97; y++) {
    for (let x = 14; x <= 50; x++) {
      const spot = { x, y };
      if (buyers.some((b) => computeScaledEntityDistance(spot, b, level) < minSeparation)) continue;
      const room = Math.min(...others.map((o) => computeScaledEntityDistance(spot, o, level)));
      if (room >= MOUND_TRADER_CLEARANCE) spots.push({ x, y, room });
    }
  }

  let best: { a: (typeof spots)[number]; b: (typeof spots)[number]; room: number } | null = null;
  spots.forEach((a, i) => {
    for (const b of spots.slice(i + 1)) {
      const apart = computeScaledEntityDistance(a, b, level);
      const room = Math.min(a.room, b.room, apart);
      if (apart >= MOUND_MOUND_CLEARANCE && (!best || room > best.room)) best = { a, b, room };
    }
  });
  const chosen = best as { a: { x: number; y: number }; b: { x: number; y: number } } | null;
  if (!chosen) return false;
  recordRepair('mound_relocation');
  Object.assign(mounds[0], { x: chosen.a.x, y: chosen.a.y });
  Object.assign(mounds[1], { x: chosen.b.x, y: chosen.b.y });
  return true;
}

/**
 * Last step for crowded seabeds, where moving roles and mounds one at a time is not enough: places both mounds
 * together, letting as few doubloon buyers as possible trade places with other traders to make room for them.
 * Creatures keep their roles, so clam lures stay on clams. Deterministic (no RNG); fine puzzles are left alone.
 */
export function settleMoundsAndBuyers(
  entities: PuzzleEntity[],
  level: Pick<LevelDefinition, 'mechanics'>,
  traders: readonly PuzzleEntity[]
): void {
  const mounds = entities.filter((e) => e.isPreset === 'sand_mound');
  const touchesMound = entities.some((e) =>
    mounds.some((m) => m !== e && computeScaledEntityDistance(m, e, level) < MIN_WORLD_SPACING)
  );
  if (!touchesMound && findSillyFreeItemPairs(entities, level).length === 0) return;
  const wantsCoin = (e: PuzzleEntity) => entityConsumesItem(e, 'doubloon');
  const buyers = traders.filter(wantsCoin);
  const others = traders.filter((t) => !wantsCoin(t));
  const tradePlaces = (a: PuzzleEntity, b: PuzzleEntity) => {
    [a.x, a.y, b.x, b.y] = [b.x, b.y, a.x, a.y];
  };
  // Tries every way for exactly `swaps` of the buyers from index `from` on to trade places.
  const settle = (swaps: number, from: number): boolean => {
    if (swaps === 0) return placeMoundPair(entities, level);
    for (let i = from; i < buyers.length; i++) {
      for (const other of others) {
        tradePlaces(buyers[i], other);
        if (settle(swaps - 1, i + 1)) {
          recordRepair('trader_place_swap');
          return true;
        }
        tradePlaces(buyers[i], other);
      }
    }
    return false;
  };
  for (let swaps = 0; swaps <= buyers.length; swaps++) {
    if (settle(swaps, 0)) return;
  }
}

function jitterZone3Point(
  base: { x: number; y: number },
  rng: () => number,
  options: { dx: number; dy: number; minY: number; maxY: number; maxX?: number }
): { x: number; y: number } {
  const maxX = options.maxX ?? 84;
  for (let tries = 0; tries < 6; tries++) {
    const x = Math.round(Math.max(14, Math.min(maxX, base.x + (rng() - 0.5) * 2 * options.dx)));
    const y = Math.round(Math.max(options.minY, Math.min(options.maxY, base.y + (rng() - 0.5) * 2 * options.dy)));
    const tooCloseOctopus = x > 50 && y > 81;
    const tooCloseKelp = Math.hypot(x - 10, y - 74) < 9;
    if (!tooCloseOctopus && !tooCloseKelp) {
      return { x, y };
    }
  }
  return base;
}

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
  const allZone3TraderNodes = level.mapNodes.filter(
    (n) => n.zone === 3 && !n.isPreset && !n.isGoalNode && !n.isGatekeeper
  );
  const goalPos = level.mapNodes.find((n) => n.isGoalNode) || { x: 72, y: 90, zone: 3 };

  const difficultySteps = Number(targetSteps) || 5;
  const isEasy = difficultySteps <= 4;
  const isHard = difficultySteps === 7;
  const isExpert = difficultySteps >= 8;

  const tier1Trinkets = HUMAN_TRINKET_IDS.filter((id) => HUMAN_TRINKET_BOAT_TIERS[id] === 'fish');
  const tier2Trinkets = HUMAN_TRINKET_IDS.filter((id) => HUMAN_TRINKET_BOAT_TIERS[id] === 'gold_fish');
  const tier3Trinkets = HUMAN_TRINKET_IDS.filter((id) => HUMAN_TRINKET_BOAT_TIERS[id] === 'blowfish');

  const seabedRelicPool = ['pearl', 'anchor_key', 'shell', 'trident', 'gem', 'abyssal_pearl', 'starfish', 'sea_kelp'];

  const enforceFreeItemSeparation = shouldEnforceAntiSilliness(level, targetSteps);

  const maxAttempts = Math.min(GENERATOR_MAX_ATTEMPTS, 200);
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    recordAttempt();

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

    // Deepest Mermaid relic is strictly chosen from unmistakable shiny ocean treasures
    const mermaidRelic = shuffle(GLEAMING_SEA_TREASURES, rng)[0];
    const remainingRelics = shuffle(seabedRelicPool.filter((id) => id !== mermaidRelic), rng);
    const relicA = remainingRelics[0];
    const relicB = remainingRelics[1];
    const relicC = remainingRelics[2];
    const junkRelic = remainingRelics[3];
    const extraDecoyReq = remainingRelics[4];

    const shallowPair = shuffle([[t1[0]], [t2[0]]], rng);
    const mermaidReqsBySlot: string[][] = isEasy
      ? shuffle([[t1[0]], [t1[1]], [t2[0]]], rng)
      : isHard
        ? [shallowPair[0], shallowPair[1], [mermaidRelic]]
        : isExpert
          ? [shallowPair[0], shallowPair[1], [t3[0], mermaidRelic]]
          : shuffle([[t1[0]], [t2[0]], [t3[0]]], rng);

    // Optional surface-boat trinkets used by seabed traders scale by difficulty
    const normalSeabedTrinket = t2[0];
    const easySeabedTrinket = t1[0];
    const expertSeabedTrinket = t2[1] || t2[0];

    const boatOfferedItems = Array.from(
      new Set([
        ...mermaidReqsBySlot.flat().filter((id) => HUMAN_TRINKET_IDS.includes(id)),
        ...(isEasy ? [easySeabedTrinket] : []),
        ...(!isEasy && !isHard && !isExpert ? [normalSeabedTrinket] : []),
        ...(isExpert ? [expertSeabedTrinket] : [])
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
      const reqs = mermaidReqsBySlot[idx] || [boatOfferedItems[0]];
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
    const clampedDiggers = Math.max(0, Math.min(6, Number.isFinite(rawDiggers) ? Math.round(rawDiggers) : 2));
    const totalZone3Traders = Math.min(
      allZone3TraderNodes.length,
      Math.max(clampedDiggers + 1, isExpert ? 9 : isHard ? 7 : 5)
    );

    // Shuffle across rocky canyon cliff-wall ledges and seafloor slots with spacing guard & per-seed jitter
    const candidateSlotPool = shuffle(allZone3TraderNodes, rng);
    const placedSlots: { x: number; y: number }[] = [];
    candidateSlotPool.forEach((rawSlot) => {
      if (placedSlots.length >= totalZone3Traders) return;
      const jittered = jitterZone3Point(rawSlot, rng, {
        dx: 2.5,
        dy: 1.4,
        minY: 64,
        maxY: 96
      });
      const overlapsPlaced = placedSlots.some((p) => Math.hypot(p.x - jittered.x, p.y - jittered.y) < 10.5);
      placedSlots.push(overlapsPlaced ? { x: rawSlot.x, y: rawSlot.y } : jittered);
    });

    const clamCount = Math.min(clampedDiggers, placedSlots.length);
    const clamTraders: PuzzleEntity[] = [];
    for (let i = 0; i < clamCount; i++) {
      const slot = placedSlots[i];
      clamTraders.push({
        ...clamTpl,
        id: `clam_${i}`,
        emoji: '🐚',
        requires: ['doubloon'],
        reqType: 'OR',
        reward: junkRelic,
        x: slot.x,
        y: slot.y,
        zone: 3,
        isGatekeeper: false
      });
    }

    const crabSlots = placedSlots.slice(clamCount);
    const crabTraders: PuzzleEntity[] = [];
    crabSlots.forEach((slot, idx) => {
      crabTraders.push({
        ...crabTpl,
        id: `${crabTpl.id}_z3_${idx}`,
        emoji: crabTpl.emoji || '🦀',
        requires: ['doubloon'],
        reqType: 'OR',
        reward: junkRelic,
        x: slot.x,
        y: slot.y,
        zone: 3,
        isGatekeeper: false
      });
    });

    // 3. Act 2: Half-buried seabed sand mounds (varied seafloor locations avoiding deep traders)
    const shuffledMounds = shuffle(SAND_MOUND_CANDIDATE_SPOTS, rng);
    const placedMounds: { x: number; y: number }[] = [];
    shuffledMounds.forEach((spot) => {
      if (placedMounds.length >= 2) return;
      const jittered = jitterZone3Point(spot, rng, {
        dx: 2.2,
        dy: 0.7,
        minY: 90,
        maxY: 97,
        maxX: 51
      });
      const nearTrader = placedSlots.some((p) => Math.hypot(p.x - jittered.x, p.y - jittered.y) < MOUND_TRADER_CLEARANCE);
      const nearMound = placedMounds.some((m) => Math.hypot(m.x - jittered.x, m.y - jittered.y) < MOUND_MOUND_CLEARANCE);
      if (!nearTrader && !nearMound) {
        placedMounds.push(jittered);
      }
    });
    while (placedMounds.length < 2) {
      placedMounds.push(findOpenSeabedSpot(placedSlots, placedMounds));
    }
    placedMounds.forEach((node, idx) => {
      const itemMeta = SAND_MOUND_ITEMS[0];
      puzzleEntities.push({
        id: `preset_sand_mound_${idx}`,
        name: itemMeta.name,
        emoji: itemMeta.emoji,
        requires: [],
        reqType: 'AND',
        reward: itemMeta.id,
        x: node.x,
        y: node.y,
        zone: 3,
        isPreset: 'sand_mound',
        isGatekeeper: false
      });
    });

    const shuffledClams = shuffle(clamTraders, rng);
    const shuffledCrabs = shuffle(crabTraders, rng);
    const trapCount = isExpert || isHard ? 2 : 1;
    const visibleAct1Crab = (isHard || isExpert) && shuffledCrabs.length > 0 ? shuffledCrabs.shift()! : null;

    // Reserve trap slots from Clams first (closed mystery lures), falling back to Crabs if few Clams exist
    const trapPool: PuzzleEntity[] = [];
    for (let t = 0; t < trapCount; t++) {
      if (shuffledClams.length >= 2 || (shuffledClams.length >= 1 && !visibleAct1Crab)) {
        trapPool.push(shuffledClams.pop()!);
      } else if (shuffledClams.length >= 1) {
        trapPool.push(shuffledClams.pop()!);
      } else if (shuffledCrabs.length > 0) {
        trapPool.push(shuffledCrabs.pop()!);
      }
    }

    const realPool = [
      ...(visibleAct1Crab ? [visibleAct1Crab] : []),
      ...shuffle([...shuffledClams, ...shuffledCrabs], rng)
    ];
    const deepTraders: PuzzleEntity[] = [...realPool, ...trapPool];
    const krakenReqs: string[] = Array(8).fill('doubloon');

    if (isEasy) {
      // Easy: generous 13 visible coins across direct trades + 2 hidden sand coins (7 core steps)
      realPool[0].requires = ['fish'];
      realPool[0].reqType = 'OR';
      realPool[0].reward = 'doubloon';
      realPool[0].rewardCount = 4;

      realPool[1].requires = [easySeabedTrinket];
      realPool[1].reqType = 'OR';
      realPool[1].reward = 'doubloon';
      realPool[1].rewardCount = 4;

      realPool[2].requires = ['gold_fish'];
      realPool[2].reqType = 'OR';
      realPool[2].reward = 'doubloon';
      realPool[2].rewardCount = 3;

      realPool[3].requires = ['fish'];
      realPool[3].reqType = 'OR';
      realPool[3].reward = 'doubloon';
      realPool[3].rewardCount = 2;

      const tail = trapPool[0] || realPool[4];
      if (tail) {
        tail.requires = ['gold_fish'];
        tail.reqType = 'OR';
        tail.reward = junkRelic;
        tail.rewardCount = 1;
      }
      for (let i = 4; i < realPool.length; i++) {
        realPool[i].requires = [extraDecoyReq];
        realPool[i].reqType = 'OR';
        realPool[i].reward = junkRelic;
        realPool[i].rewardCount = 1;
      }
    } else if (isHard) {
      // Hard (7 Act-2 traders): coin-investment chain (3 -> relicA -> 6 = 8x) + competing relic trap + coin-burn trap
      realPool[0].requires = ['gold_fish'];
      realPool[0].reqType = 'OR';
      realPool[0].reward = mermaidRelic;
      realPool[0].rewardCount = 1;

      realPool[1].requires = ['blowfish'];
      realPool[1].reqType = 'OR';
      realPool[1].reward = 'doubloon';
      realPool[1].rewardCount = 3;

      realPool[2].requires = ['doubloon'];
      realPool[2].reqType = 'OR';
      realPool[2].reward = relicA;
      realPool[2].rewardCount = 1;

      realPool[3].requires = [relicA];
      realPool[3].reqType = 'OR';
      realPool[3].reward = 'doubloon';
      realPool[3].rewardCount = 6;

      realPool[4].requires = ['gold_fish'];
      realPool[4].reqType = 'OR';
      realPool[4].reward = relicB;
      realPool[4].rewardCount = 1;

      if (trapPool[0]) {
        trapPool[0].requires = [relicA];
        trapPool[0].reqType = 'OR';
        trapPool[0].reward = junkRelic;
        trapPool[0].rewardCount = 1;
      }
      if (trapPool[1]) {
        trapPool[1].requires = [relicB, 'doubloon'];
        trapPool[1].reqType = 'AND';
        trapPool[1].reward = 'doubloon';
        trapPool[1].rewardCount = 1;
        trapPool[1].isFalseProfit = true;
      }
    } else if (isExpert) {
      // Expert (9 Act-2 traders across cliff walls & seafloor):
      // - Optimal 8-coin route: blowfish -> 3x; (blowfish+coin) -> relicA -> 4x; (goldfish+coin) -> relicB -> 3x => 3-1-1+4+3 = 8x!
      // - Greedy-bundle trap (trapPool[0]): [relicA, relicB] -> 6x coins (leaves 1+6 = 7x, one short!)
      // - False-profit side trap (realPool[6] + trapPool[1]): (goldfish+fish) -> relicC, (relicC+coin) -> 1x coin (net 0)
      realPool[0].requires = [expertSeabedTrinket];
      realPool[0].reqType = 'OR';
      realPool[0].reward = mermaidRelic;
      realPool[0].rewardCount = 1;

      realPool[1].requires = ['blowfish'];
      realPool[1].reqType = 'OR';
      realPool[1].reward = 'doubloon';
      realPool[1].rewardCount = 3;

      realPool[2].requires = ['blowfish', 'doubloon'];
      realPool[2].reqType = 'AND';
      realPool[2].reward = relicA;
      realPool[2].rewardCount = 1;

      realPool[3].requires = ['gold_fish', 'doubloon'];
      realPool[3].reqType = 'AND';
      realPool[3].reward = relicB;
      realPool[3].rewardCount = 1;

      realPool[4].requires = [relicA];
      realPool[4].reqType = 'OR';
      realPool[4].reward = 'doubloon';
      realPool[4].rewardCount = 4;

      realPool[5].requires = [relicB];
      realPool[5].reqType = 'OR';
      realPool[5].reward = 'doubloon';
      realPool[5].rewardCount = 3;

      if (realPool[6]) {
        realPool[6].requires = ['gold_fish', 'fish'];
        realPool[6].reqType = 'AND';
        realPool[6].reward = relicC;
        realPool[6].rewardCount = 1;
      }
      if (trapPool[0]) {
        trapPool[0].requires = [relicA, relicB];
        trapPool[0].reqType = 'AND';
        trapPool[0].reward = 'doubloon';
        trapPool[0].rewardCount = 6;
      }
      if (trapPool[1]) {
        trapPool[1].requires = [relicC, 'doubloon'];
        trapPool[1].reqType = 'AND';
        trapPool[1].reward = 'doubloon';
        trapPool[1].rewardCount = 1;
        trapPool[1].isFalseProfit = true;
      }
      for (let i = 7; i < realPool.length; i++) {
        realPool[i].requires = [extraDecoyReq];
        realPool[i].reqType = 'OR';
        realPool[i].reward = junkRelic;
        realPool[i].rewardCount = 1;
      }
    } else {
      // Normal: 8 visible coins via 2-step relic chain + competing-offer decoy Clam
      realPool[0].requires = [relicA];
      realPool[0].reqType = 'OR';
      realPool[0].reward = 'doubloon';
      realPool[0].rewardCount = 4;

      realPool[1].requires = ['gold_fish'];
      realPool[1].reqType = 'OR';
      realPool[1].reward = relicA;
      realPool[1].rewardCount = 1;

      realPool[2].requires = [normalSeabedTrinket];
      realPool[2].reqType = 'OR';
      realPool[2].reward = 'doubloon';
      realPool[2].rewardCount = 2;

      realPool[3].requires = ['gold_fish'];
      realPool[3].reqType = 'OR';
      realPool[3].reward = 'doubloon';
      realPool[3].rewardCount = 2;

      const competeTrader = trapPool[0] || realPool[4];
      if (competeTrader) {
        competeTrader.requires = [relicA];
        competeTrader.reqType = 'OR';
        competeTrader.reward = junkRelic;
        competeTrader.rewardCount = 1;
      }
      for (let i = 4; i < realPool.length; i++) {
        if (realPool[i] === competeTrader) continue;
        realPool[i].requires = ['starfish'];
        realPool[i].reqType = 'OR';
        realPool[i].reward = extraDecoyReq;
        realPool[i].rewardCount = 1;
      }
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
    if (enforceFreeItemSeparation) {
      // 1) Move doubloon-buying roles away from the buried mounds. Real trades are dealt to a shuffled
      //    mix of clams and crabs, so they may move between kinds; trap roles must stay on the same
      //    kind they were dealt to (closed-clam lures), and the visible Act-1 crab is never touched.
      //    A role's `requires` array travels with it in a swap, so it identifies trap roles.
      // 2) If a mound is still too close, slide it (and the other mound if needed) to clear seabed.
      // 3) On a crowded seabed, place both mounds and the buyers together.
      const swappableIds = new Set(deepTraders.filter((t) => t !== visibleAct1Crab).map((t) => t.id));
      const trapRoles = new Set(trapPool.map((t) => t.requires));
      const kindOf = (e: PuzzleEntity) => (e.id.startsWith('clam_') ? 'clam' : 'crab');
      assignTradeRolesAwayFromFreeItems(puzzleEntities, level, (e) => swappableIds.has(e.id), {
        compatible: (a, b) =>
          kindOf(a) === kindOf(b) || (!trapRoles.has(a.requires) && !trapRoles.has(b.requires))
      });
      relocateMoundsAwayFromConsumers(puzzleEntities, level, placedSlots);
      settleMoundsAndBuyers(puzzleEntities, level, deepTraders);
    }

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

  return null;
}
