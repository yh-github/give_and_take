import { createRNG, shuffle } from '../../logic/rng.ts';
import type { SeedInput } from '../../logic/rng.ts';
import { sanitizePuzzleEntities } from '../../logic/rules.ts';
import { assessPuzzleDifficulty, solvePuzzle } from '../../logic/solver.ts';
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
  PORTAL_STONE_IDS,
  SANCTUARY_SPECS,
  SHINY_ITEM_IDS,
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
  isTrap?: boolean;
}

interface PickupPlan {
  itemId: string;
  zone: NinjaTerraceId;
  isShiny: boolean;
}

interface RoleBlueprint {
  requires: string[];
  reward: string;
  rewardCount: number;
  terracePref: 'lower' | 'upper' | 'any';
  preferShrine?: boolean;
  isTrap?: boolean;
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
  const totalTraders = ninjaCount + shrineCount;

  // Choose `portalCount` distinct stones for the Moon-Gate's shape-matched sockets
  const portalStones = shuffle([...PORTAL_STONE_IDS], rng).slice(0, portalCount);
  const portalSet = new Set(portalStones);
  const nonPortalStones = shuffle(
    PORTAL_STONE_IDS.filter(id => !portalSet.has(id)),
    rng
  );
  // Since portalCount <= 5 and PORTAL_STONE_IDS.length === 6, nonPortalStones always has >= 1 stone
  const workStone = nonPortalStones[0] || portalStones[portalStones.length - 1];
  const decoyStone =
    nonPortalStones.length >= 2
      ? nonPortalStones[nonPortalStones.length - 1]
      : portalStones[portalStones.length - 1];

  // Floor pickups MUST strictly come from THEMATIC_BARTER_IDS (gold_koban, pond_lily, shinobi_scroll).
  // Ninjas & shrines ONLY reward stones and never give back thematic non-stone items.
  const thematicOrder = shuffle([...THEMATIC_BARTER_IDS], rng);
  const fScarceA = thematicOrder[0]; // Count = 1 on floor (contested by Trap Ninja on Normal/Hard/Expert)
  const fExtra = thematicOrder[1];   // Count = 1 on Easy, 2 on Normal/Hard/Expert
  const fScarceB = thematicOrder[2]; // Count = 1 on floor

  const wantReinvestModules =
    settings.presetId === 'expert' || portalCount >= 5
      ? 2
      : settings.presetId === 'hard' || portalCount >= 4
        ? 1
        : 0;
  const minSpareForTrap = totalTraders >= portalCount + 2 && settings.presetId !== 'easy' ? 1 : 0;
  const maxModulesFitting = Math.max(
    0,
    Math.min(Math.floor(portalCount / 2), Math.floor((totalTraders - minSpareForTrap - portalCount) / 2))
  );
  const modulesCount = Math.min(wantReinvestModules, maxModulesFitting);

  // Only reserve trap when there is still spare trader budget after fitting portalStones + reinvestment modules
  const coreMinTraders = portalCount + modulesCount * 2;
  const useTrap = settings.presetId !== 'easy' && totalTraders >= coreMinTraders + 1;
  const coreTradersTarget = totalTraders - (useTrap ? 1 : 0);

  // Determine floor pickup count: 3 on Easy, 4 on Normal/Hard/Expert (or >= portalCount - modulesCount for extreme custom knobs)
  const minPickupsNeeded = Math.max(3, portalCount - modulesCount);
  const pickupItemIds: string[] = [fScarceA, fExtra, fScarceB];
  const desiredPickups =
    settings.presetId === 'easy'
      ? Math.max(3, minPickupsNeeded)
      : Math.max(4, minPickupsNeeded);
  while (pickupItemIds.length < desiredPickups) {
    pickupItemIds.push(pickupItemIds.length === 3 ? fExtra : thematicOrder[pickupItemIds.length % thematicOrder.length]);
  }

  // Assign Zone 1 / Zone 2 floor spots so gold_koban (shiny) is in Zone 1 on Easy/Normal
  const preferZone1Shiny = settings.presetId === 'easy' || settings.presetId === 'normal';
  const z1SpotsNeeded = Math.ceil(pickupItemIds.length / 2);
  const sortedForZones = [...pickupItemIds].sort((a, b) => {
    if (preferZone1Shiny) {
      if (SHINY_ITEM_IDS.has(a) && !SHINY_ITEM_IDS.has(b)) return -1;
      if (!SHINY_ITEM_IDS.has(a) && SHINY_ITEM_IDS.has(b)) return 1;
    }
    return 0;
  });
  const pickups: PickupPlan[] = sortedForZones.map((itemId, idx) => ({
    itemId,
    zone: idx < z1SpotsNeeded ? 1 : 2,
    isShiny: SHINY_ITEM_IDS.has(itemId)
  }));

  // Track exact live token pool & build structured non-greedy stone blueprints
  const blueprints: RoleBlueprint[] = [];
  const remainingPickups = [...pickupItemIds];
  const takeSpecificOrAny = (preferred: string): string => {
    const idx = remainingPickups.indexOf(preferred);
    if (idx >= 0) {
      remainingPickups.splice(idx, 1);
      return preferred;
    }
    return remainingPickups.shift() || fExtra;
  };

  let coveredPortalCount = 0;

  // 1. Add Portal-Stone Reinvestment Modules (each consumes 1 scarce floor item and 4 traders -> yields 2 portal stones)
  const moduleStarters = [fScarceA, fScarceB];
  for (let m = 0; m < modulesCount; m++) {
    const pMain = portalStones[coveredPortalCount++];
    const pPartner = portalStones[coveredPortalCount++];
    const starter = takeSpecificOrAny(moduleStarters[m] || fScarceA);
    // Use workStone when distinct from pMain/pPartner (always true because workStone is non-portal)
    blueprints.push({
      requires: [starter],
      reward: pMain,
      rewardCount: 1,
      terracePref: 'upper'
    });
    blueprints.push({
      requires: [pMain],
      reward: workStone,
      rewardCount: 2,
      terracePref: 'upper',
      preferShrine: true
    });
    blueprints.push({
      requires: [workStone],
      reward: pMain,
      rewardCount: 1,
      terracePref: 'upper'
    });
    blueprints.push({
      requires: [workStone],
      reward: pPartner,
      rewardCount: 1,
      terracePref: 'upper'
    });
  }

  // 2. Cover remaining portal stones and fill remaining `coreTradersTarget` with multi-hop stone chains + AND shrine trades
  const remPortalStones = portalStones.slice(coveredPortalCount);
  const coreSlotsLeft = Math.max(remPortalStones.length, coreTradersTarget - blueprints.length);
  const hopBudget = Math.max(0, coreSlotsLeft - remPortalStones.length);

  // If no reinvestment module consumed fScarceA yet (e.g. Normal), make sure core uses fScarceA on an upper terrace
  // so Terrace 1's Trap Ninja competes cleanly for fScarceA!
  const tokenPool: string[] = [...remainingPickups];
  const intermediateCandidates = nonPortalStones.length > 1 ? nonPortalStones.filter(id => id !== decoyStone) : [workStone];
  const hopStone = intermediateCandidates[0] || workStone;

  let hopsRemaining = hopBudget;
  let remPortalsCount = remPortalStones.length;

  for (let s = 0; s < coreSlotsLeft; s++) {
    const mustBePortalNow = hopsRemaining <= 0 && remPortalsCount > 0;
    const shouldHop = !mustBePortalNow && hopsRemaining > 0 && (remPortalsCount === 0 || rng() < 0.65 || s === 0);

    if (shouldHop) {
      hopsRemaining--;
      // Prefer consuming scarce fScarceA early on upper terrace so Trap Ninja on Terrace 1 is a genuine trap
      const preferredIdx = tokenPool.indexOf(fScarceA);
      let req1: string;
      if (preferredIdx >= 0) {
        req1 = tokenPool.splice(preferredIdx, 1)[0];
      } else if (tokenPool.length > 0) {
        req1 = tokenPool.shift()!;
      } else {
        req1 = fExtra;
      }
      const rewardStone = intermediateCandidates[s % intermediateCandidates.length] || hopStone;
      const filteredReq = req1 === rewardStone ? fExtra : req1;
      const shouldDoubleForSlack = tokenPool.length + 1 < remPortalsCount + hopsRemaining;
      const rCount = shouldDoubleForSlack ? 2 : 1;
      for (let r = 0; r < rCount; r++) {
        tokenPool.push(rewardStone);
      }
      blueprints.push({
        requires: [filteredReq],
        reward: rewardStone,
        rewardCount: rCount,
        terracePref: req1 === fScarceA ? 'upper' : 'any'
      });
    } else if (remPortalsCount > 0) {
      const pReward = remPortalStones[remPortalStones.length - remPortalsCount];
      remPortalsCount--;
      // Prefer recently minted hop stones (`hopStone`) first so chain depth actually connects
      const stoneIdx = tokenPool.findIndex(id => PORTAL_STONE_IDS.includes(id as (typeof PORTAL_STONE_IDS)[number]) && id !== pReward);
      let req1: string;
      if (stoneIdx >= 0) {
        req1 = tokenPool.splice(stoneIdx, 1)[0];
      } else {
        const anyIdx = tokenPool.findIndex(id => id !== pReward);
        req1 = anyIdx >= 0 ? tokenPool.splice(anyIdx, 1)[0] : fExtra;
      }
      const reqs = [req1];

      // Add a 2-item AND requirement when extra token slack exists (creates AND / order depth on Normal/Hard/Expert)
      const remainingStepsNeedingToken = remPortalsCount + hopsRemaining;
      const canAddSecondReq =
        settings.presetId !== 'easy' &&
        tokenPool.length >= remainingStepsNeedingToken + 1;
      if (canAddSecondReq) {
        const extraIdx = tokenPool.findIndex(id => id !== pReward && id !== req1);
        if (extraIdx >= 0) {
          reqs.push(tokenPool.splice(extraIdx, 1)[0]);
        }
      }

      blueprints.push({
        requires: reqs,
        reward: pReward,
        rewardCount: 1,
        terracePref: reqs.includes(fScarceA) ? 'upper' : 'any',
        preferShrine: reqs.length > 1
      });
    }
  }

  // Upgrade 1 intermediate hop/portal step to a 2-req AND shrine if tokenPool still has excess surplus token
  if (settings.presetId !== 'easy' && tokenPool.length > 0) {
    const bonusToken = tokenPool[0];
    const targetBp = blueprints.find(
      bp => bp.requires.length === 1 && !bp.requires.includes(bonusToken) && bp.reward !== bonusToken
    );
    if (targetBp) {
      targetBp.requires.push(bonusToken);
      targetBp.preferShrine = true;
      tokenPool.shift();
    }
  }

  // 3. Add Competing-Buyer Trap Ninja on Terrace 1 (closest to camp, wastes scarce fScarceA)
  if (useTrap) {
    blueprints.push({
      requires: [fScarceA],
      reward: decoyStone === fScarceA ? workStone : decoyStone,
      rewardCount: 1,
      terracePref: 'lower',
      isTrap: true
    });
  }

  // Allocate exact `shrineCount` SANCTUARY_SPECS + `ninjaCount` Ninja terraces to blueprints
  const pickedShrines = shuffle([...SANCTUARY_SPECS], rng).slice(0, shrineCount);
  const shrineSet = new Set(pickedShrines.map(s => s.id));
  const shrinesZone2 = pickedShrines.filter(s => s.zone === 2);
  const shrinesZone1 = pickedShrines.filter(s => s.zone === 1);
  const orderedShrines = [...shrinesZone2, ...shrinesZone1];

  const baseTerraces: NinjaTerraceId[] =
    ninjaCount === 3
      ? [1, 2, 3]
      : ninjaCount === 4
        ? [1, 1, 2, 3]
        : ninjaCount === 5
          ? [1, 1, 2, 2, 3]
          : ninjaCount === 6
            ? [1, 1, 2, 2, 3, 3]
            : [1, 1, 2, 2, 2, 3, 3];
  const remainingNinjaTerraces = shuffle(baseTerraces, rng);

  const assignNinjaTerrace = (pref: 'lower' | 'upper' | 'any'): NinjaTerraceId => {
    if (pref === 'lower') {
      const idx = remainingNinjaTerraces.indexOf(1);
      if (idx >= 0) return remainingNinjaTerraces.splice(idx, 1)[0];
    } else if (pref === 'upper') {
      const idx3 = remainingNinjaTerraces.indexOf(3);
      if (idx3 >= 0) return remainingNinjaTerraces.splice(idx3, 1)[0];
      const idx2 = remainingNinjaTerraces.indexOf(2);
      if (idx2 >= 0) return remainingNinjaTerraces.splice(idx2, 1)[0];
    }
    return remainingNinjaTerraces.shift() || 2;
  };

  const assignedIndices = new Set<number>();
  const traderPlans: TraderPlan[] = new Array(blueprints.length);

  // Assign traps FIRST to Terrace 1 Ninjas so they sit closest to camp
  blueprints.forEach((bp, idx) => {
    if (!bp.isTrap) return;
    assignedIndices.add(idx);
    traderPlans[idx] = {
      kind: 'ninja',
      terrace: assignNinjaTerrace('lower'),
      requires: bp.requires,
      reward: bp.reward,
      rewardCount: bp.rewardCount,
      isTrap: true
    };
  });

  // Assign Shrines (`shrineCount`) prioritizing non-trap blueprints with `preferShrine` or `upper`
  const shrineCandidateOrder = blueprints
    .map((bp, idx) => ({ bp, idx }))
    .filter(({ bp, idx }) => !assignedIndices.has(idx) && !bp.isTrap)
    .sort((a, b) => {
      const aScore = (a.bp.preferShrine ? 4 : 0) + (a.bp.terracePref === 'upper' ? 2 : 0);
      const bScore = (b.bp.preferShrine ? 4 : 0) + (b.bp.terracePref === 'upper' ? 2 : 0);
      return bScore - aScore;
    });

  for (const shrine of orderedShrines) {
    if (!shrineSet.has(shrine.id)) continue;
    // Prefer matching upper zone shrines (zone 2) to upper blueprints
    const matchIdx =
      shrineCandidateOrder.findIndex(c => !assignedIndices.has(c.idx) && (shrine.zone === 2 || c.bp.terracePref !== 'upper')) ??
      -1;
    const picked = matchIdx >= 0 ? shrineCandidateOrder[matchIdx] : shrineCandidateOrder.find(c => !assignedIndices.has(c.idx));
    if (!picked) break;
    assignedIndices.add(picked.idx);
    traderPlans[picked.idx] = {
      kind: 'shrine',
      terrace: shrine.zone,
      specId: shrine.id,
      requires: picked.bp.requires,
      reward: picked.bp.reward,
      rewardCount: picked.bp.rewardCount
    };
  }

  // Assign remaining blueprints to Ninjas
  blueprints.forEach((bp, idx) => {
    if (assignedIndices.has(idx)) return;
    assignedIndices.add(idx);
    traderPlans[idx] = {
      kind: 'ninja',
      terrace: assignNinjaTerrace(bp.terracePref),
      requires: bp.requires,
      reward: bp.reward,
      rewardCount: bp.rewardCount,
      isTrap: bp.isTrap
    };
  });

  return { portalStones, pickups, traderPlans: shuffle(traderPlans.filter(Boolean), rng) };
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

    if (settings.presetId !== 'easy' && attempt < 8) {
      const diff = assessPuzzleDifficulty([], sanitized, 'zen_cairn', level, {
        startPos: TEA_PAVILION_CAMP,
        includeGreedyCheck: true
      });
      if (diff.greedyTrapCount < 1) {
        continue;
      }
    }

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

export { SHINY_STONE_IDS, MATTE_STONE_IDS } from './data.ts';
