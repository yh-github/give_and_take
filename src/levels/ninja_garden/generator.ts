import { createRNG, shuffle } from '../../logic/rng.ts';
import type { SeedInput } from '../../logic/rng.ts';
import { sanitizePuzzleEntities } from '../../logic/rules.ts';
import { solvePuzzle } from '../../logic/solver.ts';
import type {
  LevelDefinition,
  Point2D,
  PuzzleData,
  PuzzleEntityArray
} from '../../types/index.ts';
import {
  DEFAULT_LIT_BRAZIERS,
  FLOOR_PICKUP_SPOTS,
  GARDEN_PROPS,
  GARDEN_SCREENS,
  HIDING_SPOTS,
  SANCTUARY_SPECS,
  TEA_PAVILION_CAMP,
  ZEN_CAIRN_POS,
  getNinjaGardenObstacleSegments,
  type FloorPickupSpotSpec,
  type HidingMethod,
  type HidingSpotSpec,
  type NinjaTerraceId
} from './data.ts';
import {
  computeBrazierLightPolygons,
  isPointInBrazierLight,
  pickNearbyMeditationPos
} from './logic.ts';
import { resolveNinjaGardenSettings } from './presets.ts';

interface NinjaPlan {
  terrace: NinjaTerraceId;
  requires: string[];
  reward: string;
}

interface SanctuaryPlan {
  specId: 'shrine_koi_basin' | 'shrine_monolith' | 'shrine_komainu' | 'shrine_lantern_altar';
  requires: string[];
  reward: string | null;
}

interface PickupPlan {
  itemId: string;
  zone: NinjaTerraceId;
  isShiny: boolean;
}

/**
 * Procedural V3 generator for Ninja Stone Garden (`ninja_garden`):
 * - Spawns `3` (Easy), `5` (Normal), or `7` (Hard) hidden ninjas across terraces & hiding methods
 *   (`ground_shadow`, `buffalo_herd`, `edge_peek`, `top_peek`, `canopy_perch`, `statue_mimic`, `pond_reed`).
 * - Caught ninjas bow and meditate right beside their hiding spot so players immediately recognize them,
 *   forming multi-hop Give & Take trading chains alongside mystical stone sanctuaries.
 * - Scatters both **Shiny** (`moon_shard`, `gold_koban`, `brass_mirror`) & **Matte** (`stone_seal`,
 *   `shinobi_scroll`, `smoke_pouch`) floor pickups to create Light Sweep vs. Night-Vision foraging contrast.
 * - Restores `2–4` **Stone Sanctuaries** (`shrine_monolith`, `shrine_koi_basin`, `shrine_lantern_altar`,
 *   `shrine_komainu`) that turn mystical when completed and advance trade chains to the Summit `zen_cairn`.
 * - Verified by `solvePuzzle` on every seed with zero soft-locks and `<= 4`-slot capacity.
 */
export function generateNinjaGardenPuzzle(
  level: LevelDefinition,
  targetSteps = 5,
  _numDiggers = 1,
  seed: SeedInput = null,
  explicitSettings: Record<string, any> | null = null
): PuzzleData | null {
  const settings = resolveNinjaGardenSettings(Number(targetSteps) || 5, explicitSettings);
  const rng = createRNG(seed);

  const defaultSegments = getNinjaGardenObstacleSegments(GARDEN_SCREENS);
  const defaultLitPolys = computeBrazierLightPolygons(DEFAULT_LIT_BRAZIERS, defaultSegments, GARDEN_SCREENS);

  // Build zero-dead-end multi-hop Give & Take chains per difficulty (zero freebie handouts)
  let pickups: PickupPlan[];
  let ninjaPlans: NinjaPlan[];
  let sanctuaryPlans: SanctuaryPlan[];

  if (settings.presetId === 'easy') {
    pickups = [
      { itemId: 'gold_koban', zone: 1, isShiny: true },
      { itemId: 'smoke_pouch', zone: 1, isShiny: false },
      { itemId: 'shinobi_scroll', zone: 2, isShiny: false }
    ];
    sanctuaryPlans = [
      { specId: 'shrine_koi_basin', requires: ['stone_seal', 'smoke_pouch'], reward: 'stone_token' },
      { specId: 'shrine_komainu', requires: ['moon_shard'], reward: 'brass_mirror' }
    ];
    ninjaPlans = [
      { terrace: 1, requires: ['gold_koban'], reward: 'stone_seal' },
      { terrace: 2, requires: ['shinobi_scroll'], reward: 'moon_shard' },
      { terrace: 3, requires: ['brass_mirror'], reward: 'stone_token' }
    ];
  } else if (settings.presetId === 'hard') {
    // Hard (7 ninjas + 4 mystical stone shrines = 11 entities, monotone zero-shortcut chain -> 3 stones)
    pickups = [
      { itemId: 'smoke_pouch', zone: 1, isShiny: false },
      { itemId: 'gold_koban', zone: 1, isShiny: true },
      { itemId: 'moon_shard', zone: 2, isShiny: true },
      { itemId: 'shinobi_scroll', zone: 2, isShiny: false }
    ];
    sanctuaryPlans = [
      { specId: 'shrine_monolith', requires: ['moon_shard'], reward: 'brass_mirror' },
      { specId: 'shrine_koi_basin', requires: ['shinobi_scroll'], reward: 'stone_seal' },
      { specId: 'shrine_lantern_altar', requires: ['brass_mirror'], reward: 'stone_token' },
      { specId: 'shrine_komainu', requires: ['brass_mirror', 'stone_seal'], reward: 'stone_token' }
    ];
    ninjaPlans = [
      { terrace: 1, requires: ['smoke_pouch'], reward: 'gold_koban' },
      { terrace: 1, requires: ['gold_koban'], reward: 'moon_shard' },
      { terrace: 2, requires: ['gold_koban'], reward: 'shinobi_scroll' },
      { terrace: 2, requires: ['moon_shard'], reward: 'shinobi_scroll' },
      { terrace: 2, requires: ['shinobi_scroll'], reward: 'brass_mirror' },
      { terrace: 3, requires: ['shinobi_scroll'], reward: 'stone_seal' },
      { terrace: 3, requires: ['stone_seal'], reward: 'stone_token' }
    ];
  } else {
    // Normal (5 ninjas + 3 mystical stone shrines = 8 entities, multi-hop zero-dead-end web)
    pickups = [
      { itemId: 'smoke_pouch', zone: 1, isShiny: false },
      { itemId: 'gold_koban', zone: 1, isShiny: true },
      { itemId: 'moon_shard', zone: 2, isShiny: true },
      { itemId: 'shinobi_scroll', zone: 2, isShiny: false }
    ];
    sanctuaryPlans = [
      { specId: 'shrine_monolith', requires: ['smoke_pouch', 'stone_seal'], reward: 'stone_token' },
      { specId: 'shrine_koi_basin', requires: ['brass_mirror'], reward: 'gold_koban' },
      { specId: 'shrine_komainu', requires: ['brass_mirror', 'gold_koban'], reward: 'stone_token' }
    ];
    ninjaPlans = [
      { terrace: 1, requires: ['gold_koban'], reward: 'stone_seal' },
      { terrace: 1, requires: ['shinobi_scroll'], reward: 'smoke_pouch' },
      { terrace: 2, requires: ['smoke_pouch'], reward: 'brass_mirror' },
      { terrace: 2, requires: ['moon_shard'], reward: 'shinobi_scroll' },
      { terrace: 3, requires: ['shinobi_scroll'], reward: 'brass_mirror' }
    ];
  }

  // Assign hiding spots per ninja respecting each ninja's terrace (`zone`) + hiding method variety
  const otherMethods = shuffle<HidingMethod>(
    ['buffalo_herd', 'edge_peek', 'top_peek', 'canopy_perch', 'statue_mimic', 'pond_reed'],
    rng
  );
  const desiredMethodQueue: HidingMethod[] = ['ground_shadow', ...otherMethods];
  const chosenSpotIds = new Set<string>();
  const occupiedMeditatePositions: Point2D[] = [
    TEA_PAVILION_CAMP,
    ZEN_CAIRN_POS,
    ...SANCTUARY_SPECS.map(s => ({ x: s.x, y: s.y })),
    ...GARDEN_PROPS.map(p => ({ x: p.x, y: p.y }))
  ];

  const selectSpotForTerrace = (terrace: NinjaTerraceId, preferShadow: boolean): HidingSpotSpec | null => {
    const candidatesInTerrace = shuffle(
      HIDING_SPOTS.filter(s => s.terrace === terrace && !chosenSpotIds.has(s.id)),
      rng
    );
    if (candidatesInTerrace.length === 0) return null;

    if (preferShadow) {
      const unlitShadow = candidatesInTerrace.find(
        s => s.kind === 'shadow' && !isPointInBrazierLight(s, defaultLitPolys, GARDEN_SCREENS)
      );
      if (unlitShadow) return unlitShadow;
    }

    for (const m of desiredMethodQueue) {
      const match = candidatesInTerrace.find(s =>
        s.method === m && !(s.kind === 'shadow' && isPointInBrazierLight(s, defaultLitPolys, GARDEN_SCREENS))
      );
      if (match) {
        const idx = desiredMethodQueue.indexOf(m);
        if (idx >= 0) desiredMethodQueue.splice(idx, 1);
        return match;
      }
    }

    return (
      candidatesInTerrace.find(
        s => !(s.kind === 'shadow' && isPointInBrazierLight(s, defaultLitPolys, GARDEN_SCREENS))
      ) || candidatesInTerrace[0]
    );
  };

  const puzzleEntities: PuzzleEntityArray = [];

  // 1. Place Ninjas across their terraces
  let shadowAssigned = false;
  ninjaPlans.forEach((plan, idx) => {
    const spot = selectSpotForTerrace(plan.terrace, !shadowAssigned);
    if (!spot) return;
    if (spot.kind === 'shadow') shadowAssigned = true;
    chosenSpotIds.add(spot.id);
    const cushion = pickNearbyMeditationPos(spot, occupiedMeditatePositions);
    occupiedMeditatePositions.push(cushion);

    puzzleEntities.push({
      id: `ninja_${idx + 1}`,
      name: 'Shadow Ninja',
      emoji: '🥷',
      spriteId: 'ninja_revealed',
      requires: plan.requires,
      reqType: 'AND',
      reward: plan.reward,
      rewardCount: 1,
      x: cushion.x,
      y: cushion.y,
      meditateX: cushion.x,
      meditateY: cushion.y,
      zone: 1,
      isGatekeeper: false,
      hidingSpotId: spot.id,
      hidingKind: spot.kind,
      hidingMethod: spot.method,
      honorIndex: idx
    });
  });

  // 2. Place Shiny & Matte Floor Collectibles cleanly on each terrace
  const usedPickupIds = new Set<string>();
  pickups.forEach((plan, idx) => {
    const sameZoneMatchingShiny = shuffle(
      FLOOR_PICKUP_SPOTS.filter(
        (s: FloorPickupSpotSpec) =>
          s.zone === plan.zone && s.isShiny === plan.isShiny && !usedPickupIds.has(s.id)
      ),
      rng
    );
    const fallbackZone = shuffle(
      FLOOR_PICKUP_SPOTS.filter(s => s.zone === plan.zone && !usedPickupIds.has(s.id)),
      rng
    );
    const pickSpot = sameZoneMatchingShiny[0] || fallbackZone[0];
    if (!pickSpot) return;
    usedPickupIds.add(pickSpot.id);

    const itemDef = level.items.find(it => it.id === plan.itemId);
    puzzleEntities.push({
      id: `pickup_${idx + 1}_${plan.itemId}`,
      name: itemDef?.name || plan.itemId,
      emoji: itemDef?.emoji || '✨',
      isPreset: 'floor_pickup',
      isShiny: plan.isShiny,
      requires: [],
      reqType: 'AND',
      reward: plan.itemId,
      rewardCount: 1,
      x: pickSpot.x,
      y: pickSpot.y,
      zone: 1,
      isGatekeeper: false
    });
  });

  // 3. Place Evocative Sanctuary Restoration Sites (no way blockers — all terraces open!)
  sanctuaryPlans.forEach(sPlan => {
    const spec = SANCTUARY_SPECS.find(s => s.id === sPlan.specId);
    if (!spec) return;
    puzzleEntities.push({
      id: spec.id,
      name: spec.name,
      emoji: spec.emoji,
      requires: sPlan.requires,
      reqType: 'AND',
      reward: sPlan.reward,
      rewardCount: sPlan.reward ? 1 : 0,
      x: spec.x,
      y: spec.y,
      zone: 1,
      isGatekeeper: false
    });
  });

  // 4. Compute exact total `stone_token` rewards generated so Summit Cairn finishes cleanly
  const totalStones = puzzleEntities.reduce(
    (sum, ent) => sum + (ent.reward === 'stone_token' ? (ent.rewardCount ?? 1) : 0),
    0
  );

  puzzleEntities.push({
    id: 'zen_cairn',
    name: 'Zen Balance Cairn',
    emoji: '🪨',
    spriteId: 'zen_cairn',
    requires: ['stone_token'],
    reqType: 'AND',
    maxPhases: Math.max(1, totalStones),
    reward: null,
    x: ZEN_CAIRN_POS.x,
    y: ZEN_CAIRN_POS.y,
    zone: 1,
    isGoal: true,
    isGatekeeper: false
  });

  const sanitized = sanitizePuzzleEntities(puzzleEntities, level.items);
  const solution = solvePuzzle([], sanitized, 'zen_cairn', level);
  if (!solution) return null;

  return {
    startItems: [],
    puzzleEntities: sanitized,
    goalEntityId: 'zen_cairn',
    solution: solution.path,
    steps: solution.steps,
    levelId: level.id,
    seed: seed ?? null,
    settings: settings as unknown as Record<string, unknown>
  };
}
