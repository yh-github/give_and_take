import { createRNG, shuffle } from '../../logic/rng.ts';
import type { SeedInput } from '../../logic/rng.ts';
import { sanitizePuzzleEntities } from '../../logic/rules.ts';
import { solvePuzzle } from '../../logic/solver.ts';
import type {
  LevelDefinition,
  PuzzleData,
  PuzzleEntityArray
} from '../../types/index.ts';
import {
  DEFAULT_LIT_BRAZIERS,
  FLOOR_PICKUP_SPOTS,
  GARDEN_SCREENS,
  HIDING_SPOTS,
  SANCTUARY_SPECS,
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
  pickMeditationCushion
} from './logic.ts';
import { resolveNinjaGardenSettings } from './presets.ts';

interface NinjaPlan {
  terrace: NinjaTerraceId;
  requires: string[];
  reward: string;
}

interface SanctuaryPlan {
  specId: 'shrine_koi_basin' | 'shrine_sakura' | 'shrine_komainu' | 'shrine_lantern_altar';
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
 * - Once caught & bowed, ninjas become stationary **Meditating Traders** (`requires -> reward`) or gift-bearers.
 * - Scatters both **Shiny** (`moon_shard`, `gold_koban`, `brass_mirror`) & **Matte** (`lotus_flower`,
 *   `bamboo_shoot`, `incense_stick`) floor pickups to create Light Sweep vs. Night-Vision foraging contrast.
 * - Restores `2–4` **Evocative Sanctuary Sites** (`shrine_koi_basin`, `shrine_sakura`, `shrine_komainu`,
 *   `shrine_lantern_altar`) acting as terrace gates & stone sources leading to the Summit `zen_cairn`.
 * - Verified by `solvePuzzle` on every seed so trading & `<= 4`-slot capacity remain 100% deterministic.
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

  // Build deterministic Give & Take quest templates per difficulty
  let pickups: PickupPlan[];
  let ninjaPlans: NinjaPlan[];
  let sanctuaryPlans: SanctuaryPlan[];

  if (settings.presetId === 'easy') {
    pickups = [
      { itemId: 'bamboo_shoot', zone: 1, isShiny: false },
      { itemId: 'gold_koban', zone: 1, isShiny: true },
      { itemId: 'lotus_flower', zone: 2, isShiny: false }
    ];
    sanctuaryPlans = [
      { specId: 'shrine_koi_basin', requires: ['bamboo_shoot'], reward: 'stone_token' },
      { specId: 'shrine_komainu', requires: ['moon_shard', 'lotus_flower'], reward: 'stone_token' }
    ];
    ninjaPlans = [
      { terrace: 1, requires: [], reward: 'stone_token' },
      { terrace: 2, requires: ['gold_koban'], reward: 'moon_shard' },
      { terrace: 3, requires: [], reward: 'stone_token' }
    ];
  } else if (settings.presetId === 'hard') {
    pickups = [
      { itemId: 'bamboo_shoot', zone: 1, isShiny: false },
      { itemId: 'gold_koban', zone: 1, isShiny: true },
      { itemId: 'lotus_flower', zone: 2, isShiny: false },
      { itemId: 'moon_shard', zone: 2, isShiny: true },
      { itemId: 'incense_stick', zone: 3, isShiny: false },
      { itemId: 'brass_mirror', zone: 3, isShiny: true }
    ];
    sanctuaryPlans = [
      { specId: 'shrine_sakura', requires: ['bamboo_shoot'], reward: 'stone_token' },
      { specId: 'shrine_koi_basin', requires: ['incense_stick'], reward: 'stone_token' },
      { specId: 'shrine_lantern_altar', requires: ['brass_mirror'], reward: 'stone_token' },
      { specId: 'shrine_komainu', requires: ['lotus_flower'], reward: 'stone_token' }
    ];
    ninjaPlans = [
      { terrace: 1, requires: ['gold_koban'], reward: 'incense_stick' },
      { terrace: 1, requires: [], reward: 'stone_token' },
      { terrace: 2, requires: ['moon_shard'], reward: 'gold_koban' },
      { terrace: 2, requires: ['gold_koban'], reward: 'brass_mirror' },
      { terrace: 2, requires: [], reward: 'stone_token' },
      { terrace: 3, requires: ['brass_mirror'], reward: 'stone_token' },
      { terrace: 3, requires: ['incense_stick'], reward: 'stone_token' }
    ];
  } else {
    // Normal (5 ninjas, 3 restored sanctuaries + summit cairn)
    pickups = [
      { itemId: 'bamboo_shoot', zone: 1, isShiny: false },
      { itemId: 'gold_koban', zone: 1, isShiny: true },
      { itemId: 'incense_stick', zone: 1, isShiny: false },
      { itemId: 'lotus_flower', zone: 2, isShiny: false },
      { itemId: 'moon_shard', zone: 2, isShiny: true }
    ];
    sanctuaryPlans = [
      { specId: 'shrine_sakura', requires: ['incense_stick'], reward: 'stone_token' },
      { specId: 'shrine_koi_basin', requires: ['bamboo_shoot'], reward: 'stone_token' },
      { specId: 'shrine_komainu', requires: ['brass_mirror', 'lotus_flower'], reward: 'stone_token' }
    ];
    ninjaPlans = [
      { terrace: 1, requires: ['gold_koban'], reward: 'brass_mirror' },
      { terrace: 1, requires: [], reward: 'stone_token' },
      { terrace: 2, requires: ['moon_shard'], reward: 'stone_token' },
      { terrace: 2, requires: [], reward: 'stone_token' },
      { terrace: 3, requires: [], reward: 'stone_token' }
    ];
  }

  // Assign hiding spots per ninja respecting each ninja's terrace (`zone`) + hiding method variety
  const otherMethods = shuffle<HidingMethod>(
    ['buffalo_herd', 'edge_peek', 'top_peek', 'canopy_perch', 'statue_mimic', 'pond_reed'],
    rng
  );
  const desiredMethodQueue: HidingMethod[] = ['ground_shadow', ...otherMethods];
  const chosenSpotIds = new Set<string>();
  const terraceUsedCount: Record<NinjaTerraceId, number> = { 1: 0, 2: 0, 3: 0 };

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
    const cushion = pickMeditationCushion(spot.terrace, terraceUsedCount[spot.terrace]);
    terraceUsedCount[spot.terrace] += 1;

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
      zone: spot.zone,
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
      zone: plan.zone,
      isGatekeeper: false
    });
  });

  // 3. Place Evocative Sanctuary Restoration Sites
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
      zone: spec.zone,
      isGatekeeper: Boolean(spec.isGatekeeper),
      unlocksZones: spec.unlocksZones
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
    zone: 3,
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
