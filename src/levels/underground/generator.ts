import { getMinFreeItemSeparation, couldTakeFreeItem } from '../../logic/antiSilliness.ts';
import { getCorridorBounds, minDistToPolyline } from '../../logic/geometry.ts';
import { isPointInPolygon } from '../../logic/pathfinding.ts';
import { createRNG, shuffle, type RNG, type SeedInput } from '../../logic/rng.ts';
import { pickValidReplacementReq, sanitizePuzzleEntities } from '../../logic/rules.ts';
import { recordAttempt } from '../../logic/generationDiagnostics.ts';
import { assessPuzzleDifficulty, solvePuzzle } from '../../logic/solver.ts';
import {
  CAVE_ENTITIES,
  CAVE_ITEMS,
  createRockSegments,
  getContainerForFreeItem,
  ORE_REWARD_CANDIDATES,
  UNDERGROUND_SURFACE_ITEMS
} from '../cave_shared/data.ts';
import {
  deriveUndergroundSettingsFromSteps,
  normalizeUndergroundSettings,
  type UndergroundSettings
} from '../cave_shared/presets.ts';
import {
  buildUndergroundLandmarks,
  CAVE_WALL_VERTICES,
  getUndergroundObstaclePolygons,
  UNDERGROUND_BRAZIERS
} from './geometry.ts';
import { mapNodes as DEFAULT_MAP_NODES } from './data.ts';
import type {
  ContainerType,
  EntityTemplate,
  LevelDefinition,
  MapNode,
  Point2D,
  PuzzleData,
  PuzzleDifficultyReport,
  PuzzleEntity
} from '../../types/index.ts';

const SURFACE_SET = new Set<string>(UNDERGROUND_SURFACE_ITEMS);
const SURFACE_START_ITEMS: readonly string[] = [...UNDERGROUND_SURFACE_ITEMS];

// Pure pickaxe mine: exclude surface foods, rope, pickaxe, mushroom, and crystal ball from subterranean pools
const BARTER_ITEMS = CAVE_ITEMS
  .map(i => i.id)
  .filter(id => !SURFACE_SET.has(id) && id !== 'pickaxe' && id !== 'rope' && id !== 'mushroom' && id !== 'crystal');

const ITEM_META = Object.fromEntries(CAVE_ITEMS.map(i => [i.id, i]));

const MINER_TEMPLATE: EntityTemplate = CAVE_ENTITIES.find(e => e.id === 'miner') || {
  id: 'miner',
  name: 'Miner',
  emoji: '👷'
};
const MOLE_TEMPLATE: EntityTemplate = CAVE_ENTITIES.find(e => e.id === 'mole') || {
  id: 'mole',
  name: 'Giant Mole',
  emoji: '🐭'
};
// Keep traders varied upper-mine denizens; exclude mole (special digger) and troll (reserved for deep_cave / home_village)
const TRADER_TEMPLATES: EntityTemplate[] = CAVE_ENTITIES.filter(
  e => e.id !== 'mole' && e.id !== 'troll' && e.id !== 'slime'
);

interface ActionSpec {
  kind: 'trade' | 'ore_vein';
  zone: number;
  fallbackZones: number[];
  req: string | string[];
  reqType?: 'AND' | 'OR';
  reward: string;
  rewardCount: number;
  preferMiner?: boolean;
  isOnePickaxeTrapCandidate?: boolean;
}

function makeEntityFromSlot(
  slot: MapNode,
  tpl: EntityTemplate,
  id: string,
  requires: string[],
  reqType: 'AND' | 'OR',
  reward: string | null,
  rewardCount = 1,
  isDigger = false
): PuzzleEntity {
  return {
    ...tpl,
    id,
    name: tpl.name,
    emoji: tpl.emoji,
    requires,
    reqType,
    reward,
    ...(rewardCount > 1 ? { rewardCount } : {}),
    x: slot.x,
    y: slot.y,
    zone: slot.zone,
    isGatekeeper: false,
    isPreset: false,
    ...(isDigger ? { isDigger: true } : {})
  };
}

function buildOreVeinEntity(slot: MapNode, rewardItem: string, seq: number): PuzzleEntity {
  const meta = ITEM_META[rewardItem];
  return {
    id: `ore_vein_${seq}`,
    name: meta ? `${meta.name} Vein` : 'Ore Vein',
    emoji: meta?.emoji || '💎',
    requires: ['pickaxe'],
    reqType: 'AND',
    reward: rewardItem,
    x: slot.x,
    y: slot.y,
    zone: slot.zone,
    isGatekeeper: false,
    isPreset: false,
    containerType: 'ore_vein'
  };
}

function buildPresetEntity(node: MapNode & { rewardCount?: number }): PuzzleEntity | null {
  if (node.isPreset === 'pickaxe') {
    const rCount = Math.max(1, Number(node.rewardCount) || 1);
    return {
      id: `preset_pick_${node.x}_${node.y}`,
      name: 'Pickaxe Crate',
      emoji: '⛏️',
      requires: [],
      reqType: 'AND',
      reward: 'pickaxe',
      ...(rCount > 1 ? { rewardCount: rCount } : {}),
      x: node.x,
      y: node.y,
      zone: node.zone,
      isGatekeeper: false,
      isPreset: 'pickaxe',
      containerType: node.containerType || 'crate'
    };
  }
  if (node.isPreset === 'mushroom') {
    return {
      id: `preset_mush_${node.x}_${node.y}`,
      name: 'Mushroom',
      emoji: '🍄',
      requires: [],
      reqType: 'AND',
      reward: 'mushroom',
      x: node.x,
      y: node.y,
      zone: node.zone,
      isGatekeeper: false,
      isPreset: 'mushroom'
    };
  }
  if (node.isPreset === 'cave_exit' || node.isExit) {
    return {
      id: node.id || 'deep_cave_exit',
      name: 'Deeper Cave',
      emoji: '🕳️',
      requires: [],
      reqType: 'AND',
      reward: null,
      x: node.x,
      y: node.y,
      zone: node.zone,
      isGatekeeper: false,
      isPreset: 'cave_exit',
      isExit: true,
      isGoal: true
    };
  }
  if (node.isPreset === 'treasure') {
    return {
      id: `preset_treas_${node.x}_${node.y}`,
      emoji: '💎',
      requires: [],
      reqType: 'AND',
      reward: null,
      x: node.x,
      y: node.y,
      zone: node.zone,
      isGatekeeper: false,
      isTreasure: true,
      isPreset: 'treasure'
    };
  }
  return null;
}

function buildEmptyCrateEntity(slot: MapNode, seq: number): PuzzleEntity {
  return {
    id: `empty_crate_${seq}`,
    name: 'Supply Crate',
    emoji: '📦',
    requires: [],
    reqType: 'AND',
    reward: null,
    x: slot.x,
    y: slot.y,
    zone: slot.zone,
    isGatekeeper: false,
    isPreset: 'empty_crate',
    containerType: 'crate'
  };
}

function buildContainerLootPreset(slot: MapNode, itemId: string, seq: number): PuzzleEntity {
  const meta = ITEM_META[itemId];
  const containerType = getContainerForFreeItem(itemId);
  return {
    id: `preset_${containerType}_${itemId}_${seq}`,
    name: meta?.name || itemId,
    emoji: meta?.emoji || '💎',
    requires: [],
    reqType: 'AND',
    reward: itemId,
    x: slot.x,
    y: slot.y,
    zone: slot.zone,
    isGatekeeper: false,
    isPreset: itemId,
    containerType
  };
}

function pathVisitsBothWings(
  path: PuzzleData['solution'],
  entitiesById: Map<string, PuzzleEntity>
): boolean {
  let leftTouched = false;
  let rightTouched = false;
  for (const step of path) {
    if (!step.entityId) continue;
    const ent = entitiesById.get(step.entityId);
    if (!ent) continue;
    if (ent.zone === 2 || ent.zone === 4) leftTouched = true;
    if (ent.zone === 3 || ent.zone === 5) rightTouched = true;
  }
  return leftTouched && rightTouched;
}

function meetsUndergroundDifficulty(
  diff: PuzzleDifficultyReport,
  settings: UndergroundSettings,
  visitsBothWings: boolean
): boolean {
  if (settings.targetSteps <= 5) return true;
  if (!visitsBothWings) return false;
  if (diff.multiReqGateCount < 1) return false;
  if (settings.decoyCount >= 1 && diff.fatalTrapCount < 1 && diff.greedyTrapCount < 1) {
    return false;
  }
  if (settings.targetSteps >= 8) {
    if (diff.backtrackCount < 1 && diff.remoteDepCount < 2) return false;
    if (diff.score < 40) return false;
  }
  return true;
}

/** Map rows of each zone, between its gates. */
const ZONE_ROWS: Record<number, readonly [number, number]> = {
  1: [4.5, 23],
  2: [22, 46],
  3: [23, 46],
  4: [46, 68],
  5: [46, 68],
  6: [68, 83],
  7: [83, 88]
};
const LEFT_WING_ZONES: ReadonlySet<number> = new Set([2, 4]);
const RIGHT_WING_ZONES: ReadonlySet<number> = new Set([3, 5]);
/** The zones the hero crosses before each zone, nearest first. An item moved there is found earlier, never later. */
const EARLIER_ZONES: Record<number, readonly number[]> = { 2: [1], 3: [1], 4: [2, 1], 5: [3, 1] };

const Y_SCALE = 2.5;
const MIN_WALL_DISTANCE = 4.4;
const MIN_ITEM_SPACING = 8.5;

const toWorld = (p: Point2D): Point2D => ({ x: p.x, y: p.y * Y_SCALE });

const WORLD_WALLS: ReadonlyArray<{ points: Point2D[]; closed: boolean }> = [
  { points: (CAVE_WALL_VERTICES.leftWall ?? []).map(toWorld), closed: false },
  { points: (CAVE_WALL_VERTICES.rightWall ?? []).map(toWorld), closed: false },
  { points: (CAVE_WALL_VERTICES.centralPillar ?? []).map(toWorld), closed: true }
];

const worldDistance = (a: Point2D, b: Point2D): number => Math.hypot(a.x - b.x, (a.y - b.y) * Y_SCALE);

interface CaveSpotContext {
  occupied: readonly Point2D[];
  gatekeepers: readonly PuzzleEntity[];
  obstaclePolygons: ReadonlyArray<readonly Point2D[]>;
}

/** Whether an item fits here: inside the corridor, clear of the walls, the camp, the gates and everything else. */
function isOpenCaveSpot(spot: Point2D, isRight: boolean, ctx: CaveSpotContext): boolean {
  const { x, y } = spot;
  if (y < 4.5 || y > 89.5) return false;
  const bounds = getCorridorBounds(y, CAVE_WALL_VERTICES, isRight);
  if (x < bounds.xLeft + MIN_WALL_DISTANCE || x > bounds.xRight - MIN_WALL_DISTANCE) return false;
  if (worldDistance(spot, { x: 50, y: 2 }) < 9.5) return false;
  if (ctx.gatekeepers.some(gk => Math.abs(y - gk.y) < 3.1 && ((x < 50) === (gk.x < 50) || gk.y >= 70))) return false;
  if (ctx.occupied.some(o => worldDistance(spot, o) < MIN_ITEM_SPACING)) return false;
  const world = toWorld(spot);
  if (ctx.obstaclePolygons.some(poly => isPointInPolygon(world, poly))) return false;
  return WORLD_WALLS.every(w => minDistToPolyline(world, w.points, w.closed) >= MIN_WALL_DISTANCE);
}

/** Every open spot of a zone, on a grid. */
function listOpenZoneSpots(zone: number, ctx: CaveSpotContext): Point2D[] {
  const rows = ZONE_ROWS[zone];
  if (!rows) return [];
  const spots: Point2D[] = [];
  for (let y = rows[0]; y <= rows[1]; y += 0.8) {
    for (let x = 16; x <= 84; x += 2) {
      const isRight = x >= 50;
      if (isRight ? LEFT_WING_ZONES.has(zone) : RIGHT_WING_ZONES.has(zone)) continue;
      const spot = { x, y: Math.round(y * 10) / 10 };
      if (isOpenCaveSpot(spot, isRight, ctx)) spots.push(spot);
    }
  }
  return spots;
}

/**
 * Finds a place for a crate or mushroom: near its map node if possible, else anywhere open in its zone, else in
 * a zone the hero crosses earlier. `keepAwayFrom(zone)` lists the creatures in a zone that want the item.
 * Returns null when nothing fits.
 */
function placeCaveItem(
  node: Point2D & { zone: number },
  rng: RNG,
  keepAwayFrom: (zone: number) => readonly Point2D[],
  ctx: CaveSpotContext
): (Point2D & { zone: number }) | null {
  const minSeparation = getMinFreeItemSeparation({ mechanics: {} });
  const isUnwatched = (spot: Point2D, zone: number) =>
    keepAwayFrom(zone).every(c => worldDistance(spot, c) >= minSeparation);

  for (let tries = 0; tries < 10; tries++) {
    const spot = {
      x: Math.round((node.x + (rng() - 0.5) * 11) * 10) / 10,
      y: Math.round((node.y + (rng() - 0.5) * 4.2) * 10) / 10
    };
    if (isOpenCaveSpot(spot, node.x >= 50, ctx) && isUnwatched(spot, node.zone)) return { ...spot, zone: node.zone };
  }
  for (const zone of [node.zone, ...(EARLIER_ZONES[node.zone] ?? [])]) {
    const spots = listOpenZoneSpots(zone, ctx).filter(spot => isUnwatched(spot, zone));
    if (spots.length > 0) return { ...spots[Math.floor(rng() * spots.length)], zone };
  }
  return null;
}

function buildPostExitBottomRocks(): PuzzleEntity[] {
  const rowYs = [102.0, 105.0, 108.0, 111.0, 114.0];
  return rowYs.map((y, idx) => ({
    id: `bottom_rock_${idx}`,
    name: 'Rock',
    emoji: '🪨',
    x: 68,
    y,
    zone: 9,
    isGatekeeper: false,
    isExtraRock: true,
    gateType: 'rock',
    requires: ['pickaxe'],
    reqType: 'AND',
    reward: null,
    maxPhases: 1,
    requiredAdjacent: 2,
    rockSegments: [{ index: 0 }, { index: 1 }, { index: 2 }, { index: 3 }]
  }));
}

/**
 * Generates an upper-mine, pure-pickaxe puzzle for `underground` ("The Cave").
 * Features multi-phase Giant Vault Boulders, peekable/cracked sight barricades,
 * pickaxe-minable Ore Veins, `⛏️ x2` Master Miner trades + 1-pickaxe temptation
 * traps, grounded crates/mounds, and randomized loop-vs-shortcut side passages.
 */
export function generateUndergroundPuzzle(
  level: LevelDefinition | null,
  targetStepsOrSettings: number | Record<string, any> | null = 7,
  numDiggers: number | null = null,
  seedInput: SeedInput = null,
  explicitSettings: Record<string, any> | null = null
): PuzzleData | null {
  const settings: UndergroundSettings = explicitSettings
    ? normalizeUndergroundSettings(explicitSettings)
    : (targetStepsOrSettings && typeof targetStepsOrSettings === 'object')
      ? normalizeUndergroundSettings(targetStepsOrSettings)
      : deriveUndergroundSettingsFromSteps(
          typeof targetStepsOrSettings === 'number' ? targetStepsOrSettings : 7,
          numDiggers
        );

  const resolvedDiggers = Math.max(0, Math.min(3, Number(settings.numDiggers) || 0));
  const targetSteps = settings.targetSteps;
  const seed = seedInput != null ? String(seedInput) : `ug-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
  const rng = createRNG(seed);

  const mapNodes = level?.mapNodes && level.mapNodes.length > 0 ? level.mapNodes : DEFAULT_MAP_NODES;
  const items = level?.items && level.items.length > 0 ? level.items : CAVE_ITEMS;
  const campPos = level?.campPos || { x: 50, y: 2 };
  const levelStub: Pick<LevelDefinition, 'mechanics' | 'items'> = {
    mechanics: {
      isCaveType: true,
      hasPickaxe: true,
      hasDarkness: true,
      darknessType: 'radial',
      hasFog: false,
      isVertical: true,
      screens: 2.5,
      ...(level?.mechanics || {})
    },
    items
  };

  let bestFallback: { puzzle: PuzzleData; rankScore: number } | null = null;

  const obstaclePolygons = getUndergroundObstaclePolygons(2.5);

  for (let attempt = 0; attempt < 40; attempt++) {
    recordAttempt();
    const shuffledSurface = shuffle(SURFACE_START_ITEMS, rng);
    const startRoll = rng();
    const startItems =
      startRoll < 0.08
        ? [shuffledSurface[0], shuffledSurface[0], shuffledSurface[0]]
        : startRoll < 0.48
          ? [shuffledSurface[0], shuffledSurface[0], shuffledSurface[1]]
          : shuffledSurface.slice(0, 3);
    const chainItems = shuffle(BARTER_ITEMS, rng); // 10 distinct subterranean barter items

    // Randomize primary wing (Left vs Right) and Loop-vs-Shortcut asymmetry per seed/attempt
    const wingA: 'left' | 'right' = (attempt % 2 === 0 ? rng() < 0.5 : rng() >= 0.5) ? 'left' : 'right';
    const wingB: 'left' | 'right' = wingA === 'left' ? 'right' : 'left';
    const routeMode: 'loop_wins' | 'shortcut_wins' =
      ((attempt >> 1) % 2 === 0 ? rng() < 0.5 : rng() >= 0.5) ? 'loop_wins' : 'shortcut_wins';

    const zA1 = wingA === 'left' ? 2 : 3;
    const zA2 = wingA === 'left' ? 4 : 5;
    const zB1 = wingB === 'left' ? 2 : 3;
    const zB2 = wingB === 'left' ? 4 : 5;

    const gA1Id = wingA === 'left' ? 'rock_left_1' : 'rock_right_1';
    const gA2Id = wingA === 'left' ? 'rock_left_2' : 'rock_right_2';
    const gA3Id = wingA === 'left' ? 'rock_left_3' : 'rock_right_3';
    const gB1Id = wingB === 'left' ? 'rock_left_1' : 'rock_right_1';
    const gB2Id = wingB === 'left' ? 'rock_left_2' : 'rock_right_2';
    const gB3Id = wingB === 'left' ? 'rock_left_3' : 'rock_right_3';

    const visitB2 = targetSteps >= 7;
    const vaultRows = targetSteps <= 5 ? 1 : 2;
    const rockGemCount = targetSteps <= 4 ? 0 : targetSteps >= 9 ? 2 : 1;
    const oreVeinCount = 0;

    // Free pickaxe crates calibrated so Wing B & embedded rock gems remain strictly mandatory
    const keepZ3Crate = targetSteps <= 5 && settings.pickaxeSurplus >= 2;
    const keepZ6Crate = targetSteps <= 7 && (targetSteps <= 6 || settings.pickaxeSurplus >= 1);

    const gateNodes = mapNodes.filter(n => n.isGatekeeper);
    const presetNodes: Array<MapNode & { rewardCount?: number }> = [];
    const freeTraderSlotsByZone = new Map<number, MapNode[]>();
    const emptyCrateSpotsByZone = new Map<number, MapNode[]>();
    const z1CrateSpots: MapNode[] = [];
    const z3CrateSpots: MapNode[] = [];
    const z6CrateSpots: MapNode[] = [];

    const addSlot = (n: MapNode) => {
      const list = freeTraderSlotsByZone.get(n.zone) || [];
      list.push(n);
      freeTraderSlotsByZone.set(n.zone, list);
    };
    const addCrateSpot = (n: MapNode) => {
      const list = emptyCrateSpotsByZone.get(n.zone) || [];
      list.push(n);
      emptyCrateSpotsByZone.set(n.zone, list);
    };

    for (const node of mapNodes) {
      if (node.isGatekeeper) continue;
      if (node.isExit || node.isPreset === 'cave_exit' || node.isPreset === 'treasure') {
        presetNodes.push(node);
        continue;
      }
      if (node.isPreset === 'mushroom') {
        presetNodes.push(node);
        continue;
      }
      if (node.isCrateSpot) {
        if (node.zone === 1) z1CrateSpots.push(node);
        else if (node.zone === 3) z3CrateSpots.push(node);
        else if (node.zone === 6) z6CrateSpots.push(node);
        else addCrateSpot(node);
        continue;
      }
      if (node.isPreset === 'pickaxe') {
        if (node.zone === 1) {
          z1CrateSpots.push(node);
        } else if (node.zone === 3 && keepZ3Crate) {
          z3CrateSpots.push(node);
        } else if (node.zone === 6 && keepZ6Crate) {
          z6CrateSpots.push(node);
        } else {
          addSlot(node);
        }
        continue;
      }
      if (vaultRows === 2 && node.zone === 8 && Math.abs(node.y - 93) < 1) {
        continue;
      }
      addSlot(node);
    }

    for (const [z, list] of freeTraderSlotsByZone.entries()) {
      freeTraderSlotsByZone.set(z, shuffle(list, rng));
    }
    for (const [z, list] of emptyCrateSpotsByZone.entries()) {
      emptyCrateSpotsByZone.set(z, shuffle(list, rng));
    }

    // Mix 1 random Zone 1 floor slot into z1CrateSpots (giving 4 varied Zone 1 crate locations while keeping 2 Zone 1 trader slots)
    const z1FloorPool = freeTraderSlotsByZone.get(1);
    if (z1FloorPool && z1FloorPool.length >= 3) {
      z1CrateSpots.push(z1FloorPool.shift()!);
    }

    // Starting area always yields 3 pickaxes across randomized crates (either [2, 1] or [1, 1, 1]) so the player can peek both wings and commit to breaking through
    const shuffledZ1Crates = shuffle(z1CrateSpots, rng);
    const z1Distribution = rng() < 0.5 ? [2, 1] : [1, 1, 1];
    let z1Assigned = 0;
    for (const spot of shuffledZ1Crates) {
      if (z1Assigned < z1Distribution.length) {
        presetNodes.push({
          ...spot,
          isPreset: 'pickaxe',
          containerType: 'crate',
          rewardCount: z1Distribution[z1Assigned++]
        });
      } else {
        addCrateSpot(spot);
      }
    }

    // Shuffle crate spots in Wing B / Zone 6
    const assignCratePool = (pool: MapNode[], hasPickaxeCrate: boolean) => {
      const shuffled = shuffle(pool, rng);
      if (hasPickaxeCrate && shuffled.length > 0) {
        const chosen = shuffled.shift()!;
        presetNodes.push({ ...chosen, isPreset: 'pickaxe', containerType: 'crate', rewardCount: 2 });
      }
      shuffled.forEach(addCrateSpot);
    };
    assignCratePool(z3CrateSpots, keepZ3Crate);
    assignCratePool(z6CrateSpots, keepZ6Crate);

    const popSlot = (zones: readonly number[]): MapNode | null => {
      for (const z of zones) {
        const list = freeTraderSlotsByZone.get(z);
        if (list && list.length > 0) {
          return list.shift()!;
        }
      }
      return null;
    };
    const popCrateSpot = (zones: readonly number[]): MapNode | null => {
      for (const z of zones) {
        const list = emptyCrateSpotsByZone.get(z);
        if (list && list.length > 0) {
          return list.shift()!;
        }
      }
      return null;
    };

    const gateById = new Map<string, PuzzleEntity>();
    for (const gn of gateNodes) {
      const id = gn.id || `gk_${gn.x}_${gn.y}`;
      gateById.set(id, {
        ...gn,
        id,
        name: 'Rock',
        emoji: '🪨',
        requires: ['pickaxe'],
        reqType: 'AND',
        reward: null,
        gateType: 'rock',
        maxPhases: 1,
        requiredAdjacent: 2,
        rockSegments: createRockSegments(4)
      });
    }

    // Normal+: Stack 2 consecutive rows of rocks at the Vault Exit instead of 3-dot hints
    if (vaultRows === 2) {
      const innerVault = gateById.get('vault_rock');
      if (innerVault) {
        innerVault.y = 95.3;
        innerVault.zone = 85;
        innerVault.unlocksZones = [9];
      }
      gateById.set('vault_rock_outer', {
        id: 'vault_rock_outer',
        name: 'Rock',
        emoji: '🪨',
        requires: ['pickaxe'],
        reqType: 'AND',
        reward: null,
        gateType: 'rock',
        maxPhases: 1,
        requiredAdjacent: 2,
        x: 68,
        y: 92.8,
        zone: 8,
        isGatekeeper: true,
        unlocksZones: [85],
        rockSegments: createRockSegments(4)
      });
    }

    // Configure Loop-vs-Shortcut asymmetry on Wing B using 2 consecutive rock rows on the heavy branch
    if (visitB2) {
      const gB2 = gateById.get(gB2Id);
      const gB3 = gateById.get(gB3Id);
      if (routeMode === 'loop_wins' && gB2) {
        gB2.unlocksZones = [92];
        gateById.set('rock_b_dense', {
          id: 'rock_b_dense',
          name: 'Rock',
          emoji: '🪨',
          requires: ['pickaxe'],
          reqType: 'AND',
          reward: null,
          gateType: 'rock',
          maxPhases: 1,
          requiredAdjacent: 2,
          x: gB2.x,
          y: 48.2,
          zone: 92,
          isGatekeeper: true,
          unlocksZones: [zB2],
          rockSegments: createRockSegments(4)
        });
      } else if (routeMode === 'shortcut_wins' && gB3) {
        gB3.y = 66.8;
        gB3.unlocksZones = [93];
        gateById.set('rock_b_dense', {
          id: 'rock_b_dense',
          name: 'Rock',
          emoji: '🪨',
          requires: ['pickaxe'],
          reqType: 'AND',
          reward: null,
          gateType: 'rock',
          maxPhases: 1,
          requiredAdjacent: 2,
          x: gB3.x,
          y: 69.0,
          zone: 93,
          isGatekeeper: true,
          unlocksZones: [6],
          rockSegments: createRockSegments(4)
        });
      }
    }

    let itemCursor = 0;
    const allocChainItem = (preferredPool?: readonly string[]): string | null => {
      if (preferredPool) {
        const idx = chainItems.findIndex((it, i) => i >= itemCursor && preferredPool.includes(it));
        if (idx >= 0) {
          const picked = chainItems[idx];
          chainItems.splice(idx, 1);
          chainItems.splice(itemCursor, 0, picked);
          itemCursor++;
          return picked;
        }
      }
      if (itemCursor >= chainItems.length) return null;
      return chainItems[itemCursor++];
    };

    const actionSpecs: ActionSpec[] = [];
    const extraLootRequests: Array<{ zone: number; fallbackZones: number[]; itemId: string }> = [];

    // Exact segmented-rock pickaxe sinks along the optimal path (Zone 1 always provides 3 pickaxes; Easy & 2-row Wing B get +1 peek reserve)
    const z3CountedAsFree = keepZ3Crate && wingA === 'right';
    const freePickaxes = 3 + (z3CountedAsFree ? 2 : 0) + (keepZ6Crate ? 2 : 0);
    const wingBRockHits = targetSteps <= 5 ? 0 : visitB2 ? 4 : 2;
    const optimalRockHits = 6 + wingBRockHits + (4 + vaultRows * 2);
    const peekReserve = targetSteps <= 5 || visitB2 ? 1 : 0;
    const totalPickaxeSinks = optimalRockHits + peekReserve + oreVeinCount;
    const neededPickaxes = Math.max(2, totalPickaxeSinks - freePickaxes);
    const nActions = targetSteps - 1;
    // A deep trader also needs an upper-mine trader to feed it, so 4 steps only leave room for two pickaxe trades
    const tAvail = targetSteps === 4 ? 2 : Math.max(2, nActions - rockGemCount - oreVeinCount);

    // Every mandatory Wing/Gem must net enough pickaxes so BFS cannot skip it (4 for wings when peekReserve=1, 3 otherwise):
    const mandatoryZones: Array<{ zone: number; fb: number[]; needsOre: boolean; needsWing: boolean }> = [
      { zone: zA1, fb: [zA1, 1], needsOre: false, needsWing: false }
    ];
    if (targetSteps >= 6) {
      mandatoryZones.push({ zone: zB1, fb: [zB1, zA1], needsOre: false, needsWing: true });
    }
    if (visitB2) {
      mandatoryZones.push({ zone: zB2, fb: [zB2, 6], needsOre: false, needsWing: true });
    }

    const gemHostPlans = [
      // On short puzzles a gem in the second rock would fill the backpack before the mushrooms can be picked up
      { gateId: targetSteps <= 5 ? gA3Id : gA2Id, consumerZ: 6, consumerFb: [6, zA2, 7] },
      { gateId: gB1Id, consumerZ: 7, consumerFb: [7, 8, 6] }
    ];
    const oreOutputs: Array<{ item: string; consumerZ: number; consumerFb: number[] }> = [];
    for (let rg = 0; rg < rockGemCount; rg++) {
      const oreItem = allocChainItem(ORE_REWARD_CANDIDATES) || allocChainItem()!;
      const hostPlan = gemHostPlans[rg % gemHostPlans.length];
      const hostGate = gateById.get(hostPlan.gateId);
      if (hostGate && hostGate.rockSegments && hostGate.rockSegments.length >= 4) {
        const segIdx = rng() < 0.5 ? 1 : 2;
        hostGate.rockSegments[segIdx].reward = oreItem;
      }
      oreOutputs.push({ item: oreItem, consumerZ: hostPlan.consumerZ, consumerFb: hostPlan.consumerFb });
      mandatoryZones.push({ zone: hostPlan.consumerZ, fb: hostPlan.consumerFb, needsOre: true, needsWing: false });
    }

    const toolZonePlan: Array<{ zone: number; fb: number[]; count: number; needsOre: boolean; needsWing: boolean }> =
      mandatoryZones.map(m => ({
        zone: m.zone,
        fb: m.fb,
        count: m.needsWing && peekReserve >= 1 ? 4 : 3,
        needsOre: m.needsOre,
        needsWing: m.needsWing
      }));

    const extraToolSlots =
      targetSteps <= 5
        ? [
            { z: zA2, fb: [zA2, zA1] },
            { z: 6, fb: [6, zA2] },
            { z: 7, fb: [7, 6] }
          ]
        : [
            { z: zA2, fb: [zA2, 6, zB1] },
            { z: 7, fb: [7, 6, 8] },
            { z: 6, fb: [6, zA2, 7] }
          ];

    let plannedSum = toolZonePlan.reduce((sum, t) => sum + t.count, 0);
    // Trim excess if free crates lowered neededPickaxes below mandatory sum
    while (plannedSum > neededPickaxes) {
      const shrinkTarget =
        toolZonePlan.find(t => !t.needsWing && t.count > 2) ||
        toolZonePlan.find(t => !t.needsWing && t.count > 1) ||
        toolZonePlan.find(t => t.count > 2);
      if (!shrinkTarget) break;
      shrinkTarget.count -= 1;
      plannedSum -= 1;
    }

    let exIdx = 0;
    while (plannedSum < neededPickaxes) {
      const rem = neededPickaxes - plannedSum;
      const spareSlots = Math.max(0, tAvail - toolZonePlan.length);
      if (spareSlots > 0 && (rem >= 2 || spareSlots === 1)) {
        const s = extraToolSlots[exIdx++ % extraToolSlots.length];
        const addCount = Math.min(3, rem);
        toolZonePlan.push({ zone: s.z, fb: s.fb, count: addCount, needsOre: false, needsWing: false });
        plannedSum += addCount;
      } else {
        const bumpCandidates = toolZonePlan
          .filter(t => t.count < 5)
          .sort((a, b) => (a.needsWing === b.needsWing ? a.count - b.count : a.needsWing ? 1 : -1));
        if (bumpCandidates.length === 0) {
          if (spareSlots > 0) {
            const s = extraToolSlots[exIdx++ % extraToolSlots.length];
            const addCount = Math.min(3, rem);
            toolZonePlan.push({ zone: s.z, fb: s.fb, count: addCount, needsOre: false, needsWing: false });
            plannedSum += addCount;
          } else {
            break;
          }
        } else {
          bumpCandidates[0].count += 1;
          plannedSum += 1;
        }
      }
    }
    let chainBudget = Math.max(0, tAvail - toolZonePlan.length);

    // Assign inputs: ore traders get oreOutputs; non-ore traders get grouped startItems (2x/3x stacks when starters repeat) + upper-mine crates
    let oreIdx = 0;
    const starterGroups: Array<{ item: string; count: number }> = [];
    for (const st of startItems) {
      const existing = starterGroups.find(g => g.item === st);
      if (existing) existing.count += 1;
      else starterGroups.push({ item: st, count: 1 });
    }
    const nonOreInputs: Array<string | string[]> = [];
    const totalNonOreNeeded = toolZonePlan.filter(t => !t.needsOre).length;
    if (starterGroups.length === 1) {
      const only = starterGroups[0];
      if (totalNonOreNeeded === 1) {
        nonOreInputs.push(Array(only.count).fill(only.item));
      } else {
        nonOreInputs.push([only.item, only.item]);
        nonOreInputs.push(only.item);
      }
    } else {
      for (const grp of starterGroups) {
        nonOreInputs.push(grp.count > 1 ? Array(grp.count).fill(grp.item) : grp.item);
      }
    }
    let extraSurfaceCursor = 0;
    const unusedSurfacePool = shuffledSurface.filter(s => !startItems.includes(s));
    while (nonOreInputs.length < totalNonOreNeeded) {
      const lootItem =
        unusedSurfacePool[extraSurfaceCursor % Math.max(1, unusedSurfacePool.length)] ||
        shuffledSurface[extraSurfaceCursor % shuffledSurface.length];
      extraSurfaceCursor++;
      const crateZone = nonOreInputs.length % 2 === 0 ? zA1 : zB1;
      extraLootRequests.push({
        zone: crateZone,
        fallbackZones: [zA1, zB1, 1],
        itemId: lootItem
      });
      nonOreInputs.push(lootItem);
    }

    let nonOreIdx = 0;
    const mushStackReq = targetSteps >= 6 ? 3 : targetSteps === 5 ? 2 : 0;
    let mushTargetTi = -1;
    if (mushStackReq >= 2) {
      for (let ti = toolZonePlan.length - 1; ti >= 0; ti--) {
        if (!toolZonePlan[ti].needsOre) {
          mushTargetTi = ti;
          break;
        }
      }
    }

    // Prioritize upper-mine (Zones 1-3) chain conversion for any deeper non-ore trader (`tp.zone > 3`)
    const hopsByTi = new Array<number>(toolZonePlan.length).fill(0);
    let remChainBudget = chainBudget;
    for (let ti = 0; ti < toolZonePlan.length; ti++) {
      const tp = toolZonePlan[ti];
      if (!tp.needsOre && tp.zone > 3) {
        hopsByTi[ti] = 1;
        if (remChainBudget > 0) remChainBudget--;
      }
    }
    for (let ti = 1; ti < toolZonePlan.length && remChainBudget > 0; ti++) {
      const remTrades = toolZonePlan.length - ti;
      const extraHops = ti === toolZonePlan.length - 1 ? remChainBudget : Math.ceil(remChainBudget / remTrades);
      hopsByTi[ti] += extraHops;
      remChainBudget -= extraHops;
    }

    let coreFoodCrateAdded = false;
    const wantCoreFoodCrate = rng() < 0.45;

    for (let ti = 0; ti < toolZonePlan.length; ti++) {
      const tp = toolZonePlan[ti];
      let curReq: string | string[] = tp.needsOre ? oreOutputs[oreIdx++].item : nonOreInputs[nonOreIdx++];
      let curReqType: 'AND' | 'OR' = Array.isArray(curReq) && curReq.length > 1 ? 'AND' : 'OR';

      // Occasionally turn an upper-mine surface-food request into a 2x stack completed via a Zone 1-3 Explorer Crate
      const canPlaceUpperCrate =
        (emptyCrateSpotsByZone.get(1)?.length || 0) +
        (freeTraderSlotsByZone.get(1)?.length || 0) +
        (freeTraderSlotsByZone.get(zA1)?.length || 0) >= 2;
      if (
        wantCoreFoodCrate &&
        !coreFoodCrateAdded &&
        extraLootRequests.length === 0 &&
        !tp.needsOre &&
        ti !== mushTargetTi &&
        typeof curReq === 'string' &&
        SURFACE_SET.has(curReq) &&
        canPlaceUpperCrate
      ) {
        coreFoodCrateAdded = true;
        extraLootRequests.push({
          zone: 1,
          fallbackZones: [1, zA1],
          itemId: curReq
        });
        curReq = [curReq, curReq];
        curReqType = 'AND';
      }

      // Distribute upper-mine conversion hops so deep traders never directly ask for raw surface food
      const hopsHere = hopsByTi[ti];
      const spreadHopZones = tp.needsOre
        ? [{ z: zA2, fb: [zA2, 6, zB1, zA1] }, { z: 6, fb: [6, zA2, 7, zB1] }, { z: 7, fb: [7, 6, zA2] }]
        : targetSteps <= 5
          ? [{ z: zA1, fb: [zA1, 1] }] // short puzzles have no pickaxes to spare for opening wing B
          : [{ z: zA1, fb: [zA1, zB1, 1] }, { z: zB1, fb: [zB1, zA1, 1] }];
      for (let h = 0; h < hopsHere; h++) {
        const mid = allocChainItem();
        if (!mid) break;
        const pickedHop = spreadHopZones[(ti + h) % spreadHopZones.length];
        actionSpecs.push({
          kind: 'trade',
          zone: pickedHop.z,
          fallbackZones: pickedHop.fb,
          req: curReq,
          reqType: curReqType,
          reward: mid,
          rewardCount: 1
        });
        curReq = mid;
        curReqType = 'OR';
      }

      if (ti === mushTargetTi && mushStackReq >= 2) {
        const baseReqs = Array.isArray(curReq) ? curReq : [curReq];
        curReq = [...baseReqs, ...Array(mushStackReq).fill('mushroom')];
        curReqType = 'AND';
      }

      actionSpecs.push({
        kind: 'trade',
        zone: tp.zone,
        fallbackZones: tp.fb,
        req: curReq,
        reqType: curReqType,
        reward: 'pickaxe',
        rewardCount: tp.count,
        preferMiner: tp.count >= 2,
        isOnePickaxeTrapCandidate: tp.count >= 2 && ti > 0
      });
    }

    // Optionally embed 1 glinting chain bonus gem in a 1-phase blocking rock? Keep clean and predictable via Ore Veins + actions
    const totalNeededSlots = actionSpecs.length + extraLootRequests.length;
    const totalAvailableSlots = Array.from(freeTraderSlotsByZone.values()).reduce((sum, arr) => sum + arr.length, 0);
    if (totalNeededSlots > totalAvailableSlots) {
      continue;
    }

    // Materialize core Ore Veins & Traders FIRST
    const coreActors: PuzzleEntity[] = [];
    let placementFailed = false;
    let entitySeq = 1;
    let veinSeq = 1;
    const shuffledTemplates = shuffle(TRADER_TEMPLATES, rng);

    for (let i = 0; i < actionSpecs.length; i++) {
      const spec = actionSpecs[i];
      const slot = popSlot(spec.fallbackZones);
      if (!slot) {
        placementFailed = true;
        break;
      }

      if (spec.kind === 'ore_vein') {
        coreActors.push(buildOreVeinEntity(slot, spec.reward, veinSeq++));
        continue;
      }

      let reqArr = Array.isArray(spec.req) ? [...spec.req] : [spec.req];
      let reqType: 'AND' | 'OR' = spec.reqType || (reqArr.length > 1 ? 'AND' : 'OR');
      if (reqArr.length === 1 && reqArr[0] === 'mushroom' && (slot.zone === 4 || slot.zone === 6)) {
        reqArr = [startItems.find(s => s !== 'mushroom') || startItems[0]];
      }
      const tpl = spec.preferMiner
        ? MINER_TEMPLATE
        : shuffledTemplates[(i + attempt) % shuffledTemplates.length];
      coreActors.push(
        makeEntityFromSlot(
          slot,
          tpl,
          `${tpl.id}_core_${entitySeq++}`,
          reqArr,
          reqType,
          spec.reward,
          spec.rewardCount
        )
      );
    }
    if (placementFailed) continue;

    // Materialize extra grounded crates / dirt mounds (prefer existing crate spots for crate items)
    const extraContainerEntities: PuzzleEntity[] = [];
    let containerFailed = false;
    for (let i = 0; i < extraLootRequests.length; i++) {
      const req = extraLootRequests[i];
      const preferCrate = getContainerForFreeItem(req.itemId) === 'crate';
      const slot = (preferCrate ? popCrateSpot(req.fallbackZones) : null) || popSlot(req.fallbackZones);
      if (!slot) {
        containerFailed = true;
        break;
      }
      extraContainerEntities.push(buildContainerLootPreset(slot, req.itemId, i + 1));
    }
    if (containerFailed) continue;

    // Assign exact number of Giant Moles (diggers) — never on ore veins or Master Miners
    let diggersAssigned = 0;
    const prioritizedForMole = coreActors
      .filter(e => !e.containerType)
      .sort((a, b) => {
        const aScore = (a.rewardCount && a.rewardCount > 1 ? 2 : 0) + (a.zone >= 2 && a.zone <= 7 ? 0 : 1);
        const bScore = (b.rewardCount && b.rewardCount > 1 ? 2 : 0) + (b.zone >= 2 && b.zone <= 7 ? 0 : 1);
        return aScore - bScore;
      });
    for (const tr of prioritizedForMole) {
      if (diggersAssigned >= resolvedDiggers) break;
      tr.isDigger = true;
      tr.name = MOLE_TEMPLATE.name;
      tr.emoji = MOLE_TEMPLATE.emoji;
      tr.id = `mole_${diggersAssigned}`;
      diggersAssigned++;
    }

    const extraMushroomNodes: MapNode[] = [];
    if (mushStackReq >= 2) {
      // Short puzzles have no pickaxes to spare for wing B, so both mushrooms must lie on the way through wing A
      // (the left wing already has one in zone 4)
      const side = targetSteps <= 5 ? wingA : wingB;
      extraMushroomNodes.push({ x: side === 'left' ? 28 : 74, y: 34, zone: side === 'left' ? 2 : 3, isPreset: 'mushroom' });
      if (targetSteps <= 5 && wingA === 'right') {
        extraMushroomNodes.push({ x: 75, y: 54, zone: 5, isPreset: 'mushroom' });
      }
    }
    if (mushStackReq >= 3) {
      extraMushroomNodes.push({ x: wingA === 'left' ? 30 : 72, y: 31, zone: zA1, isPreset: 'mushroom' });
      if (visitB2 && zB2 === 5) {
        extraMushroomNodes.push({ x: 75, y: 54, zone: 5, isPreset: 'mushroom' });
      }
    }

    const presets = [
      ...[...presetNodes, ...extraMushroomNodes].map(buildPresetEntity).filter((e): e is PuzzleEntity => Boolean(e)),
      ...extraContainerEntities
    ];
    const gatekeepers = Array.from(gateById.values());

    const coreEntities = sanitizePuzzleEntities([...gatekeepers, ...presets, ...coreActors], items);
    const coreSol = solvePuzzle(startItems, coreEntities, 'vault_rock', levelStub, { maxStates: 25000 });
    if (!coreSol || coreSol.steps < targetSteps || coreSol.steps > targetSteps + 1) {
      continue;
    }

    // Place Temptation Decoys: first decoy is a 1-Pickaxe Trap competing against a ⛏️ x2 Master Miner!
    const decoyTraders: PuzzleEntity[] = [];
    if (settings.decoyCount > 0) {
      const doublePickTraders = coreActors.filter(
        e => !e.containerType && e.reward === 'pickaxe' && (e.rewardCount || 1) >= 2 && e.zone !== 1
      );
      let remainingDecoys = settings.decoyCount;

      if (doublePickTraders.length > 0 && remainingDecoys > 0) {
        const victim = doublePickTraders.find(e => (e.requires?.length || 0) === 1) || doublePickTraders[0];
        const reqItem = victim.requires?.[0];
        const trapZonesBase = reqItem && SURFACE_SET.has(reqItem)
          ? (victim.zone === zB1 ? [zB1, zA1] : [zA1, zB1])
          : [zB1, zA2, 6, zA1];
        const trapZoneOrder = trapZonesBase.filter(z => z !== victim.zone || (freeTraderSlotsByZone.get(z)?.length || 0) > 0);
        const trapSlot = reqItem ? popSlot(trapZoneOrder) : null;
        if (trapSlot && reqItem) {
          const needMole = diggersAssigned < resolvedDiggers;
          const tpl = needMole ? MOLE_TEMPLATE : shuffledTemplates[(entitySeq + 1) % shuffledTemplates.length];
          const id = needMole ? `mole_${diggersAssigned++}` : `${tpl.id}_trap_1px_${entitySeq++}`;
          decoyTraders.push(
            makeEntityFromSlot(trapSlot, tpl, id, [reqItem], 'AND', 'pickaxe', 1, needMole)
          );
          remainingDecoys--;
        }
      }

      if (remainingDecoys > 0) {
        const coreById = new Map(coreEntities.map(e => [e.id, e]));
        const simUnlocked = new Set<number>([1]);
        const simInv = [...startItems];
        const candidates: Array<{ zone: number; item: string }> = [];

        for (const step of coreSol.path) {
          const ent = step.entityId ? coreById.get(step.entityId) : undefined;
          if (!ent) continue;
          if (!ent.isPreset && ent.id !== 'vault_rock') {
            for (const held of Array.from(new Set(simInv))) {
              if (held === 'pickaxe' || held === 'rope' || held === 'mushroom') continue;
              const maxZoneForHeld = SURFACE_SET.has(held) ? 3 : 7;
              for (const uz of simUnlocked) {
                if (uz <= maxZoneForHeld && (freeTraderSlotsByZone.get(uz)?.length || 0) > 0) {
                  candidates.push({ zone: uz, item: held });
                }
              }
            }
          }
          if (ent.isGatekeeper && ent.unlocksZones) {
            ent.unlocksZones.forEach(z => simUnlocked.add(z));
          }
          for (const r of ent.requires || []) {
            const idx = simInv.indexOf(r);
            if (idx > -1) simInv.splice(idx, 1);
          }
          if (ent.reward) {
            const rCount = Math.max(1, ent.rewardCount || 1);
            for (let rc = 0; rc < rCount; rc++) simInv.push(ent.reward);
          }
        }

        const allNeeded = new Set(coreEntities.flatMap(e => e.requires || []));
        const safeSinkItems = BARTER_ITEMS.filter(id => !allNeeded.has(id));
        const sinkReward = safeSinkItems[0] || chainItems[chainItems.length - 1] || 'chalice';
        const usedKeys = new Set<string>();

        for (let d = 0; d < remainingDecoys; d++) {
          // On puzzles with a mushroom stack requirement, make one decoy a 1-mushroom temptation trap
          if (d === 0 && mushStackReq >= 2) {
            const mushTrapSlot = popSlot([zB1, zA1, 1]);
            if (mushTrapSlot) {
              const needMole = diggersAssigned < resolvedDiggers;
              const tpl = needMole ? MOLE_TEMPLATE : shuffledTemplates[(entitySeq + d + 2) % shuffledTemplates.length];
              const id = needMole ? `mole_${diggersAssigned++}` : `${tpl.id}_decoy_mush_${entitySeq++}`;
              decoyTraders.push(
                makeEntityFromSlot(mushTrapSlot, tpl, id, ['mushroom'], 'AND', sinkReward, 1, needMole)
              );
              continue;
            }
          }
          const shuffledCands = shuffle(
            candidates.filter(c => !usedKeys.has(`${c.zone}:${c.item}`)),
            rng
          );
          const picked = shuffledCands[0];
          if (!picked) break;
          const slot = popSlot([picked.zone]);
          if (!slot) continue;

          usedKeys.add(`${picked.zone}:${picked.item}`);
          const needMole = diggersAssigned < resolvedDiggers;
          const tpl = needMole ? MOLE_TEMPLATE : shuffledTemplates[(entitySeq + d + 2) % shuffledTemplates.length];
          const id = needMole ? `mole_${diggersAssigned++}` : `${tpl.id}_decoy_${entitySeq++}`;
          const rew = sinkReward === picked.item
            ? (safeSinkItems.find(s => s !== picked.item) || chainItems.find(s => s !== picked.item) || 'chalice')
            : sinkReward;

          decoyTraders.push(
            makeEntityFromSlot(slot, tpl, id, [picked.item], 'AND', rew, 1, needMole)
          );
        }
      }
    }

    // Fill remaining unused slots: satisfy remaining diggers, keep a few atmospheric red-herring
    // traders, and scatter plenty of empty searchable crates so most crates are empty
    const allChainUsed = new Set([
      ...startItems,
      ...coreEntities.flatMap(e => [
        ...(e.requires || []),
        ...(e.reward ? [e.reward] : []),
        ...(e.rockSegments?.flatMap(s => (s.reward ? [s.reward] : [])) || [])
      ]),
      ...decoyTraders.flatMap(e => [...(e.requires || []), ...(e.reward ? [e.reward] : [])])
    ]);
    const safeRedHerringRewards = BARTER_ITEMS.filter(id => !allChainUsed.has(id));
    const fallbackRedRewards = BARTER_ITEMS.filter(id => id !== 'mushroom');
    const rawRedPool = safeRedHerringRewards.length > 0 ? safeRedHerringRewards : fallbackRedRewards;
    // Split reward vs request pools so red herrings never form self-feeding loops in solver `allRequiredItems`
    const redPool = rawRedPool.length >= 2 ? rawRedPool.slice(0, Math.ceil(rawRedPool.length / 2)) : rawRedPool;
    const redRewardSet = new Set(redPool);

    const leftoverSlots: MapNode[] = [];
    for (const [, list] of freeTraderSlotsByZone.entries()) {
      for (const slot of list) leftoverSlots.push(slot);
    }
    const shuffledLeftovers = shuffle(leftoverSlots, rng);
    const diggersRemaining = Math.max(0, resolvedDiggers - diggersAssigned);
    const minTradersToKeep = Math.max(diggersRemaining, Math.min(3, shuffledLeftovers.length));

    const redHerrings: PuzzleEntity[] = [];
    const emptyCrates: PuzzleEntity[] = [];
    let emptySeq = 1;

    shuffledLeftovers.forEach((slot, idx) => {
      const needMole = diggersAssigned < resolvedDiggers;
      if (!needMole && idx >= minTradersToKeep && idx % 2 === 1) {
        emptyCrates.push(buildEmptyCrateEntity(slot, emptySeq++));
        return;
      }
      const tpl = needMole ? MOLE_TEMPLATE : shuffledTemplates[(entitySeq + redHerrings.length) % shuffledTemplates.length];
      const id = needMole ? `mole_${diggersAssigned++}` : `${tpl.id}_rh_${entitySeq++}`;
      const reward = redPool[redHerrings.length % redPool.length];
      const safeReqPool = BARTER_ITEMS.filter(
        item => item !== reward && !redRewardSet.has(item) && !allChainUsed.has(item)
      );
      const fallbackReqPool = BARTER_ITEMS.filter(
        item => item !== reward && !redRewardSet.has(item) && !(slot.zone === 4 || slot.zone === 6 ? item === 'mushroom' : false)
      );
      const ultimateReqPool = BARTER_ITEMS.filter(item => item !== reward);
      const activeReqPool = safeReqPool.length > 0 ? safeReqPool : (fallbackReqPool.length > 0 ? fallbackReqPool : ultimateReqPool);
      const safeAllowed = (tpl.allowedReqs || []).filter(r => r !== reward && activeReqPool.includes(r));
      const req = pickValidReplacementReq(reward, safeAllowed.length > 0 ? safeAllowed : activeReqPool, activeReqPool, redHerrings.length);
      redHerrings.push(
        makeEntityFromSlot(slot, tpl, id, [req], 'OR', reward, 1, needMole)
      );
    });

    for (const [, list] of emptyCrateSpotsByZone.entries()) {
      for (const slot of list) {
        emptyCrates.push(buildEmptyCrateEntity(slot, emptySeq++));
      }
    }

    // Embed 1-2 visible decoy gems/nuggets on outer flank segments (0 or 3) that no entity requires
    const finalUsedItems = new Set([
      ...startItems,
      ...coreActors.flatMap(e => [...(e.requires || []), ...(e.reward ? [e.reward] : [])]),
      ...decoyTraders.flatMap(e => [...(e.requires || []), ...(e.reward ? [e.reward] : [])]),
      ...redHerrings.flatMap(e => [...(e.requires || []), ...(e.reward ? [e.reward] : [])]),
      ...oreOutputs.map(o => o.item)
    ]);
    const unusedGemCandidates = ORE_REWARD_CANDIDATES.filter(id => !finalUsedItems.has(id));
    if (targetSteps >= 6 && unusedGemCandidates.length > 0) {
      const decoyHostIds = [gA2Id, gA1Id, 'rock_final_1'];
      let decoyIdx = 0;
      for (const hostId of decoyHostIds) {
        if (decoyIdx >= unusedGemCandidates.length || decoyIdx >= 2) break;
        const hg = gateById.get(hostId);
        if (!hg?.rockSegments) continue;
        const neededSeg = hg.rockSegments.find(s => s.reward && finalUsedItems.has(s.reward));
        const decoySlotIdx = neededSeg?.index === 2 ? 0 : neededSeg?.index === 1 ? 3 : (rng() < 0.5 ? 0 : 3);
        if (!hg.rockSegments[decoySlotIdx].reward) {
          hg.rockSegments[decoySlotIdx].reward = unusedGemCandidates[decoyIdx++];
        }
      }
    }

    // Convert 1 upper-mine empty crate into an Explorer Ration Crate when plenty of empty crates remain,
    // breaking the "only surface-start foods exist" tell without touching core solver complexity.
    const extraExplorerCrates: PuzzleEntity[] = [];
    const currentFilledCrateCount = presets.filter(e => e.containerType === 'crate' && Boolean(e.reward)).length;
    if (!coreFoodCrateAdded && emptyCrates.length >= currentFilledCrateCount + 3) {
      const upperEmptyIdx = emptyCrates.findIndex(c => c.zone <= 3);
      if (upperEmptyIdx >= 0) {
        const [crateSlot] = emptyCrates.splice(upperEmptyIdx, 1);
        const explorerFood = shuffledSurface.find(s => !finalUsedItems.has(s)) || shuffledSurface[0];
        extraExplorerCrates.push(
          buildContainerLootPreset({ x: crateSlot.x, y: crateSlot.y, zone: crateSlot.zone }, explorerFood, 99)
        );
      }
    }

    // Place crates and mushrooms, those somebody wants first: they have the fewest spots to choose from
    const creatures = [...coreActors, ...decoyTraders, ...redHerrings];
    const looseItems = [...presets, ...extraExplorerCrates, ...emptyCrates];
    const isMovable = (e: PuzzleEntity) => Boolean(e.reward) || e.isPreset === 'empty_crate';
    const occupied: Point2D[] = [...creatures, ...looseItems.filter(e => !isMovable(e))].map(({ x, y }) => ({ x, y }));
    const consumersOf = (item: PuzzleEntity, zone: number) =>
      creatures.filter(c => couldTakeFreeItem({ ...item, zone }, c, levelStub));
    const isWanted = (item: PuzzleEntity) => consumersOf(item, item.zone).length > 0;
    const movable = looseItems.filter(isMovable);
    for (const ent of [...movable.filter(isWanted), ...movable.filter(e => !isWanted(e))]) {
      const spot = placeCaveItem(ent, rng, zone => consumersOf(ent, zone), { occupied, gatekeepers, obstaclePolygons });
      if (spot) Object.assign(ent, spot);
      occupied.push({ x: ent.x, y: ent.y });
    }

    const allEntities = sanitizePuzzleEntities(
      [...gatekeepers, ...presets, ...extraExplorerCrates, ...coreActors, ...decoyTraders, ...redHerrings, ...emptyCrates, ...buildPostExitBottomRocks()],
      items
    );

    const sol = solvePuzzle(startItems, allEntities, 'vault_rock', levelStub, { maxStates: 25000 });
    if (!sol || sol.steps < targetSteps || sol.steps > targetSteps + 1) {
      continue;
    }

    const diff = assessPuzzleDifficulty(startItems, allEntities, 'vault_rock', levelStub, {
      solution: sol,
      campPos,
      rowHeight: 22
    });
    if (!diff.solvable) continue;

    // Verify with the solver that a player can spend 1 pickaxe peeking an off-optimal rock/route and still solve cleanly
    const peekTargetRockId =
      targetSteps <= 5
        ? gB1Id
        : visitB2
          ? (routeMode === 'loop_wins' ? gB2Id : gB3Id)
          : null;
    let peekVerified = true;
    if (peekTargetRockId && peekReserve >= 1) {
      peekVerified = false;
      const z1PickCrate = allEntities.find(
        e => e.zone === 1 && e.containerType === 'crate' && e.reward === 'pickaxe' && (e.rewardCount || 1) >= 1
      );
      if (z1PickCrate) {
        const peekEntities = allEntities.map(e => {
          if (e.id !== z1PickCrate.id) return e;
          const nextCount = (e.rewardCount || 1) - 1;
          return nextCount >= 1
            ? { ...e, rewardCount: nextCount }
            : { ...e, reward: null, rewardCount: 1 };
        });
        const peekSol = solvePuzzle(startItems, peekEntities, 'vault_rock', levelStub, {
          maxStates: 25000,
          initialDef: [`${peekTargetRockId}#s1`]
        });
        peekVerified = Boolean(peekSol);
      }
      if (!peekVerified) continue;
    }

    const entMap = new Map(allEntities.map(e => [e.id, e]));
    const visitsBoth = pathVisitsBothWings(sol.path, entMap);
    const doublePickaxeTraders = allEntities.filter(e => e.reward === 'pickaxe' && (e.rewardCount || 1) >= 2).length;
    const peekableRocks = allEntities.filter(e => e.isGatekeeper && e.peekable).length;
    const segmentedRockCount = allEntities.filter(e => e.isGatekeeper && e.rockSegments && e.rockSegments.length > 0).length;
    const totalCrates = allEntities.filter(e => e.containerType === 'crate').length;

    const candidate: PuzzleData = {
      startItems,
      puzzleEntities: allEntities,
      goalEntityId: 'vault_rock',
      solution: sol.path,
      steps: sol.steps,
      levelId: 'underground',
      seed,
      settings,
      difficulty: diff,
      geometry: {
        campPos,
        braziers: UNDERGROUND_BRAZIERS,
        landmarks: buildUndergroundLandmarks(seed),
        obstaclePolygons,
        torchRadius: settings.torchRadius
      },
      diagnostics: {
        visitsBothWings: visitsBoth,
        routeMode,
        vaultRows,
        vaultPhases: vaultRows,
        peekVerified,
        oreVeinCount: rockGemCount,
        rockGemCount,
        segmentedRockCount,
        doublePickaxeTraders,
        peekableRocks,
        crateCount: totalCrates,
        emptyCrateCount: emptyCrates.length,
        difficultyScore: diff.score,
        difficultyTier: diff.tier
      }
    };

    if (meetsUndergroundDifficulty(diff, settings, visitsBoth)) {
      return candidate;
    }

    const rankScore = diff.score + (visitsBoth ? 25 : 0) - Math.abs(sol.steps - targetSteps) * 5;
    if (!bestFallback || rankScore > bestFallback.rankScore) {
      bestFallback = { puzzle: candidate, rankScore };
    }
  }

  return bestFallback?.puzzle ?? null;
}