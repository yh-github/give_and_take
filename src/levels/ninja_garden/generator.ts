import { createRNG, shuffle } from '../../logic/rng.ts';
import type { SeedInput } from '../../logic/rng.ts';
import { sanitizePuzzleEntities } from '../../logic/rules.ts';
import { solvePuzzle } from '../../logic/solver.ts';
import type {
  LevelDefinition,
  Point2D,
  PortalSectionSpec,
  PuzzleData,
  PuzzleEntityArray
} from '../../types/index.ts';
import {
  DEFAULT_LIT_BRAZIERS,
  FLOOR_PICKUP_SPOTS,
  GARDEN_PROPS,
  GARDEN_SCREENS,
  HIDING_SPOTS,
  MATTE_STONE_IDS,
  PORTAL_STONE_IDS,
  SANCTUARY_SPECS,
  SHINY_ITEM_IDS,
  SHINY_STONE_IDS,
  TEA_PAVILION_CAMP,
  TEMPLE_GONG_POS,
  THEMATIC_BARTER_IDS,
  ZEN_CAIRN_POS,
  getNinjaGardenObstacleSegments,
  type FloorPickupSpotSpec,
  type HidingMethod,
  type HidingSpotSpec,
  type NinjaTerraceId,
  type SanctuarySpec
} from './data.ts';
import {
  computeBrazierLightPolygons,
  isPointInBrazierLight,
  pickNearbyMeditationPos
} from './logic.ts';
import { resolveNinjaGardenSettings, type NinjaGardenSettings } from './presets.ts';

interface TraderPlan {
  kind: 'ninja' | 'shrine';
  terrace: NinjaTerraceId;
  specId?: SanctuarySpec['id'];
  requires: string[];
  reward: string;
  rewardCount: number;
}

interface PickupPlan {
  itemId: string;
  zone: NinjaTerraceId;
  isShiny: boolean;
}

function buildProceduralRecipe(
  settings: NinjaGardenSettings,
  rng: () => number
): {
  portalStones: string[];
  pickups: PickupPlan[];
  traderPlans: TraderPlan[];
} {
  const portalCount = Math.max(2, Math.min(PORTAL_STONE_IDS.length, settings.portalSections));
  const ninjaCount = Math.max(3, Math.min(7, settings.ninjaCount));
  const shrineCount = Math.max(2, Math.min(SANCTUARY_SPECS.length, settings.shrineCount));

  // Choose `portalCount` distinct stones for the Moon-Gate's shape-matched sockets
  const portalStones = shuffle([...PORTAL_STONE_IDS], rng).slice(0, portalCount);
  const portalSet = new Set(portalStones);

  // Build floor pickup pool: prioritize non-portal stones + 1-2 thematic non-stone items
  // Favor `gold_koban` (shiny) on Easy/Normal so lower difficulties reward lantern reflection early
  const nonPortalStones = shuffle(
    PORTAL_STONE_IDS.filter(id => !portalSet.has(id)),
    rng
  );
  const shinyNonPortalStones = nonPortalStones.filter(id => SHINY_ITEM_IDS.has(id));
  const matteNonPortalStones = nonPortalStones.filter(id => !SHINY_ITEM_IDS.has(id));

  const thematic = shuffle([...THEMATIC_BARTER_IDS], rng);
  const preferKoban = settings.presetId === 'easy' || settings.presetId === 'normal';
  const orderedThematic = preferKoban
    ? ['gold_koban', ...thematic.filter(id => id !== 'gold_koban')]
    : thematic;

  const desiredPickups = portalCount <= 2 ? 3 : portalCount === 3 ? 4 : portalCount === 4 ? 5 : 5;
  const pickupItemIds: string[] = [];

  // Ensure at least 1 shiny pickup and 1 matte pickup
  const firstShiny =
    (preferKoban ? 'gold_koban' : shinyNonPortalStones[0]) ||
    shinyNonPortalStones[0] ||
    'gold_koban';
  pickupItemIds.push(firstShiny);

  const firstMatte =
    matteNonPortalStones[0] ||
    orderedThematic.find(id => !SHINY_ITEM_IDS.has(id)) ||
    'pond_lily';
  pickupItemIds.push(firstMatte);

  // Fill remaining distinct pickup slots (max 4 unique types so initial pickups never overflow bag)
  const extraCandidates = shuffle(
    [
      ...nonPortalStones,
      ...orderedThematic
    ].filter(id => !pickupItemIds.includes(id)),
    rng
  );
  while (pickupItemIds.length < Math.min(4, desiredPickups) && extraCandidates.length > 0) {
    pickupItemIds.push(extraCandidates.shift()!);
  }
  // For 5 pickups (Hard/Expert), add one duplicate of an existing non-portal stone or thematic item
  while (pickupItemIds.length < desiredPickups) {
    pickupItemIds.push(pickupItemIds[pickupItemIds.length % 2]);
  }

  const pickups: PickupPlan[] = pickupItemIds.map((itemId, idx) => ({
    itemId,
    zone: idx < 2 ? 1 : 2,
    isShiny: SHINY_ITEM_IDS.has(itemId)
  }));

  // Build ordered trader slots (ninjas + shrines) distributed across terraces
  const terracePool: NinjaTerraceId[] =
    ninjaCount === 3
      ? [1, 2, 3]
      : ninjaCount === 4
        ? [1, 1, 2, 3]
        : ninjaCount === 5
          ? [1, 1, 2, 2, 3]
          : ninjaCount === 6
            ? [1, 1, 2, 2, 3, 3]
            : [1, 1, 2, 2, 2, 3, 3];
  const ninjaTerraces = shuffle(terracePool, rng);
  const chosenShrines = shuffle([...SANCTUARY_SPECS], rng).slice(0, shrineCount);

  const slots: Array<{ kind: 'ninja' | 'shrine'; terrace: NinjaTerraceId; specId?: SanctuarySpec['id'] }> = [];
  for (let i = 0; i < ninjaCount; i++) {
    slots.push({ kind: 'ninja', terrace: ninjaTerraces[i] });
  }
  for (let i = 0; i < shrineCount; i++) {
    slots.push({ kind: 'shrine', terrace: chosenShrines[i].zone, specId: chosenShrines[i].id });
  }
  const orderedSlots = shuffle(slots, rng);

  // Track exact live token pool so every intermediate and portal stone is reachable without dead ends.
  // Keep intermediate rewards strictly disjoint from `portalStones` so every portal stone is earned uniquely
  // and `tokenPool` never self-loops.
  const tokenPool: string[] = [...pickupItemIds];
  const remainingPortalStones = [...portalStones];
  const intermediatePool = shuffle(
    [...PORTAL_STONE_IDS, ...THEMATIC_BARTER_IDS].filter(id => !portalSet.has(id)),
    rng
  );

  // On Expert (5 portal stones from 5 pickups), give one early intermediate trader `rewardCount: 2`
  // so multi-item AND trades still have plenty of token slack while staying strictly <= 4 unique items
  let bonusDoubleRemaining = portalCount >= 5 ? 1 : 0;

  // Pick intermediate item not saturating pool and guaranteed != sole item in `tokenPool`
  const pickIntermediateReward = (): string => {
    const canPick = (id: string) => tokenPool.some(t => t !== id);
    const fresh = intermediatePool.find(id => canPick(id) && !tokenPool.includes(id));
    if (fresh) return fresh;
    const valid = intermediatePool.find(id => canPick(id));
    if (valid) return valid;
    return intermediatePool[0] || 'pond_lily';
  };

  const traderPlans: TraderPlan[] = [];
  for (let i = 0; i < orderedSlots.length; i++) {
    const slot = orderedSlots[i];
    const remainingTraders = orderedSlots.length - i;
    const remPortal = remainingPortalStones.length;
    const canBeIntermediate = remainingTraders > remPortal;
    const shouldBePortal =
      remPortal > 0 &&
      (!canBeIntermediate || (i >= 2 && rng() < 0.42));

    let reward: string;
    let rewardCount = 1;
    let isIntermediate = false;

    if (shouldBePortal) {
      reward = remainingPortalStones.shift()!;
    } else {
      isIntermediate = true;
      reward = pickIntermediateReward();
      if (bonusDoubleRemaining > 0 && i < orderedSlots.length - 2) {
        rewardCount = 2;
        bonusDoubleRemaining -= 1;
      }
    }

    // Prefer recently produced items (`LIFO` bias) to create engaging multi-hop Give & Take chains
    const validCandidates = tokenPool.filter(id => id !== reward);
    const req1 =
      validCandidates.length > 0
        ? (rng() < 0.72
            ? validCandidates[validCandidates.length - 1]
            : validCandidates[Math.floor(rng() * validCandidates.length)])
        : (reward === 'pond_lily' ? 'shinobi_scroll' : 'pond_lily');

    const idx1 = tokenPool.lastIndexOf(req1);
    if (idx1 >= 0) tokenPool.splice(idx1, 1);

    const requires = [req1];

    // Add a 2nd AND requirement on Hard/Expert/Normal shrines only when token conservation holds
    const supplyAfterSingle = tokenPool.length + (isIntermediate ? rewardCount : 0);
    const allowTwoReq =
      (settings.presetId === 'hard' || settings.presetId === 'expert' || (settings.presetId === 'normal' && slot.kind === 'shrine')) &&
      supplyAfterSingle >= remainingTraders &&
      rng() < 0.45;

    if (allowTwoReq) {
      const req2Candidates = tokenPool.filter(id => id !== reward && id !== req1);
      if (req2Candidates.length > 0) {
        const req2 = req2Candidates[Math.floor(rng() * req2Candidates.length)];
        const idx2 = tokenPool.lastIndexOf(req2);
        if (idx2 >= 0) {
          tokenPool.splice(idx2, 1);
          requires.push(req2);
        }
      }
    }

    if (isIntermediate) {
      for (let r = 0; r < rewardCount; r++) {
        tokenPool.push(reward);
      }
    }

    traderPlans.push({
      kind: slot.kind,
      terrace: slot.terrace,
      specId: slot.specId,
      requires,
      reward,
      rewardCount
    });
  }

  return { portalStones, pickups, traderPlans };
}

/**
 * Procedural generator for Ninja Stone Garden (`ninja_garden`):
 * - Spawns `3` (Easy), `5` (Normal), `6` (Hard), or `7` (Expert) hidden ninjas across terraces & hiding methods.
 * - Uses mostly distinct-silhouette stones (`moon_shard`, `emerald`, `amber_drop`, `stone_seal`, `river_pebble`,
 *   `jade_magatama`) plus 1–2 evocative thematic items (`gold_koban`, `shinobi_scroll`, `pond_lily`).
 * - The summit Moon-Gate (`zen_cairn`) has `2..5` shape-matched stone sections verified solvable by `solvePuzzle`.
 */
export function generateNinjaGardenPuzzle(
  level: LevelDefinition,
  targetSteps = 5,
  _numDiggers = 1,
  seed: SeedInput = null,
  explicitSettings: Record<string, any> | null = null
): PuzzleData | null {
  const settings = resolveNinjaGardenSettings(Number(targetSteps) || 5, explicitSettings);

  const defaultSegments = getNinjaGardenObstacleSegments(GARDEN_SCREENS);
  const defaultLitPolys = computeBrazierLightPolygons(DEFAULT_LIT_BRAZIERS, defaultSegments, GARDEN_SCREENS);

  for (let attempt = 0; attempt < 10; attempt++) {
    const rng = createRNG(attempt === 0 ? seed : `${String(seed)}_retry_${attempt}`);
    const { portalStones, pickups, traderPlans } = buildProceduralRecipe(settings, rng);

    const otherMethods = shuffle<HidingMethod>(
      ['buffalo_herd', 'edge_peek', 'top_peek', 'canopy_perch', 'statue_mimic', 'pond_reed'],
      rng
    );
    const desiredMethodQueue: HidingMethod[] = ['ground_shadow', ...otherMethods];
    const chosenSpotIds = new Set<string>();
    const occupiedMeditatePositions: Point2D[] = [
      TEA_PAVILION_CAMP,
      ZEN_CAIRN_POS,
      TEMPLE_GONG_POS,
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
          s.method === m && !isPointInBrazierLight(s, defaultLitPolys, GARDEN_SCREENS)
        );
        if (match) {
          const idx = desiredMethodQueue.indexOf(m);
          if (idx >= 0) desiredMethodQueue.splice(idx, 1);
          return match;
        }
      }

      return (
        candidatesInTerrace.find(
          s => !isPointInBrazierLight(s, defaultLitPolys, GARDEN_SCREENS)
        ) || candidatesInTerrace[0]
      );
    };

    const puzzleEntities: PuzzleEntityArray = [];

    // 1. Place Ninjas and Stone Sanctuaries from the unified topological plan
    let shadowAssigned = false;
    let ninjaIdx = 0;
    for (const plan of traderPlans) {
      if (plan.kind === 'ninja') {
        const spot = selectSpotForTerrace(plan.terrace, !shadowAssigned);
        if (!spot) continue;
        if (spot.kind === 'shadow') shadowAssigned = true;
        chosenSpotIds.add(spot.id);
        const cushion = pickNearbyMeditationPos(spot, occupiedMeditatePositions);
        occupiedMeditatePositions.push(cushion);

        puzzleEntities.push({
          id: `ninja_${ninjaIdx + 1}`,
          name: 'Shadow Ninja',
          emoji: '🥷',
          spriteId: 'ninja_revealed',
          requires: plan.requires,
          reqType: 'AND',
          reward: plan.reward,
          rewardCount: plan.rewardCount,
          x: cushion.x,
          y: cushion.y,
          meditateX: cushion.x,
          meditateY: cushion.y,
          zone: 1,
          isGatekeeper: false,
          hidingSpotId: spot.id,
          hidingKind: spot.kind,
          hidingMethod: spot.method,
          honorIndex: ninjaIdx
        });
        ninjaIdx += 1;
      } else if (plan.specId) {
        const spec = SANCTUARY_SPECS.find(s => s.id === plan.specId);
        if (!spec) continue;
        puzzleEntities.push({
          id: spec.id,
          name: spec.name,
          emoji: spec.emoji,
          requires: plan.requires,
          reqType: 'AND',
          reward: plan.reward,
          rewardCount: plan.rewardCount,
          x: spec.x,
          y: spec.y,
          zone: 1,
          isGatekeeper: false
        });
      }
    }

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

    // 3. Summit Moon-Gate Portal with `portalStones.length` shape-matched stone sections
    const portalSections: PortalSectionSpec[] = portalStones.map((requiredItem, index) => ({
      index,
      requiredItem
    }));

    puzzleEntities.push({
      id: 'zen_cairn',
      name: 'Moon-Gate Portal',
      emoji: '⛩️',
      spriteId: 'zen_cairn',
      requires: [...portalStones],
      reqType: 'AND',
      maxPhases: portalSections.length,
      portalSections,
      reward: null,
      x: ZEN_CAIRN_POS.x,
      y: ZEN_CAIRN_POS.y,
      zone: 1,
      isGoal: true,
      isGatekeeper: false
    });

    const sanitized = sanitizePuzzleEntities(puzzleEntities, level.items);
    const solution = solvePuzzle([], sanitized, 'zen_cairn', level);
    if (!solution) continue;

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

  return null;
}

export { SHINY_STONE_IDS, MATTE_STONE_IDS };
