import {
  findSillyFreeItemPairs,
  pickNonSillySpot,
  repairSillyFreeItemPlacements,
  shouldEnforceAntiSilliness,
  swapTradeRoles
} from '../../logic/antiSilliness.ts';
import { createRNG, shuffle } from '../../logic/rng.ts';
import type { SeedInput } from '../../logic/rng.ts';
import { sanitizePuzzleEntities } from '../../logic/rules.ts';
import { recordAttempt, recordRepair } from '../../logic/generationDiagnostics.ts';
import { countGreedyFailures, solvePuzzle } from '../../logic/solver.ts';
import type {
  LevelDefinition,
  Point2D,
  PortalSectionSpec,
  PortalStoneRotation,
  PuzzleData,
  PuzzleEntityArray
} from '../../types/index.ts';
import {
  DEFAULT_LIT_BRAZIERS,
  FLOOR_PICKUP_SPOTS,
  GARDEN_BRAZIERS,
  GARDEN_PROPS,
  GARDEN_SCREENS,
  HIDING_SPOTS,
  LOW_COVER_PROPS,
  PORTAL_STONE_IDS,
  STONE_LOOKALIKE_FAMILY,
  SANCTUARY_SPECS,
  SHINY_ITEM_IDS,
  TEA_PAVILION_CAMP,
  TEMPLE_GONG_POS,
  THEMATIC_BARTER_IDS,
  WATER_BUFFALO_HERD,
  WIND_FOLIAGE,
  ZEN_CAIRN_POS,
  getGardenTerraceAtPoint,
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

/** How far (in map percent) a ninja's meditation mat may lie from their hiding spot. */
const MAX_MAT_DISTANCE = 10.5;

type TrapArchetype = 'reinvest_split' | 'dual_trap_bottleneck' | 'portal_transmute';

function pickTrapArchetype(settings: NinjaGardenSettings, rng: () => number): TrapArchetype {
  if (settings.presetId === 'easy' || settings.presetId === 'normal') {
    return 'reinvest_split';
  }
  const r = rng();
  if (r < 0.34) return 'reinvest_split';
  if (r < 0.67) return 'dual_trap_bottleneck';
  return 'portal_transmute';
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

  // Choose `portalCount` distinct stones for the Moon-Gate's shape-matched sockets.
  // Same-shape, different-color look-alikes are reserved for Hard (3★) and Expert (4★).
  const inFamily = (id: string) => (STONE_LOOKALIKE_FAMILY as readonly string[]).includes(id);
  const allowLookAlikes =
    settings.presetId === 'hard' ||
    settings.presetId === 'expert' ||
    (settings.presetId === 'custom' && portalCount >= 4);
  const shuffledStones = shuffle([...PORTAL_STONE_IDS], rng);
  let stonePool: string[];
  if (allowLookAlikes) {
    stonePool = shuffledStones;
  } else {
    let keptFamily = false;
    stonePool = shuffledStones.filter((id) => {
      if (!inFamily(id)) return true;
      if (keptFamily) return false;
      keptFamily = true;
      return true;
    });
  }
  const portalStones: string[] = stonePool.slice(0, portalCount);
  // Guarantee at least two same-shape, different-color look-alikes on 3★+ so color (seen only in light) matters.
  if (allowLookAlikes && portalCount >= 3) {
    const missing = stonePool.slice(portalCount).filter(inFamily);
    let familyCount = portalStones.filter(inFamily).length;
    for (let i = portalStones.length - 1; i >= 0 && familyCount < 2 && missing.length > 0; i--) {
      if (!inFamily(portalStones[i])) {
        portalStones[i] = missing.shift() as string;
        familyCount++;
      }
    }
  }
  const portalSet = new Set(portalStones);
  const nonPortalStones = stonePool.filter(id => !portalSet.has(id));
  // Since portalCount <= 5 and PORTAL_STONE_IDS.length === 8, nonPortalStones always has >= 1 stone
  const workStone = nonPortalStones[0] || portalStones[portalStones.length - 1];
  const decoyStone =
    nonPortalStones.length >= 2
      ? nonPortalStones[nonPortalStones.length - 1]
      : portalStones[portalStones.length - 1];

  // Floor pickups MUST strictly come from THEMATIC_BARTER_IDS (gold_koban, pond_lily, shinobi_scroll).
  // Ninjas & shrines ONLY reward stones and never give back thematic non-stone items.
  const thematicOrder = shuffle([...THEMATIC_BARTER_IDS], rng);
  const fScarceA = thematicOrder[0]; // Count = 1 on floor (contested by Trap 1)
  const fExtra = thematicOrder[1];   // Count >= 1 on Easy, 2+ on Normal/Hard/Expert
  const fScarceB = thematicOrder[2]; // Count = 1 on floor (contested by Trap 2 when dual traps active)

  const archetype = pickTrapArchetype(settings, rng);
  const isHardOrExpert = settings.presetId === 'hard' || settings.presetId === 'expert';
  const useTransmuteCycle =
    isHardOrExpert &&
    archetype === 'portal_transmute' &&
    portalCount >= 3 &&
    totalTraders >= portalCount + 4;

  const wantReinvestModules =
    useTransmuteCycle
      ? 0
      : archetype === 'dual_trap_bottleneck'
        ? 1
        : settings.presetId === 'expert' || portalCount >= 5
          ? 2
          : settings.presetId === 'hard' || portalCount >= 4
            ? 1
            : 0;

  const desiredTraps =
    settings.presetId === 'easy'
      ? 0
      : (archetype === 'dual_trap_bottleneck' || (useTransmuteCycle && settings.presetId === 'expert')) &&
          totalTraders >= portalCount + 5
        ? 2
        : 1;

  const minSpareForTraps = totalTraders >= portalCount + 2 ? desiredTraps : 0;
  const maxModulesFitting = Math.max(
    0,
    Math.min(Math.floor(portalCount / 2), Math.floor((totalTraders - minSpareForTraps - portalCount) / 2))
  );
  const modulesCount = Math.min(wantReinvestModules, maxModulesFitting);

  // Compute exact core traders needed BEFORE traps
  const transmuteTraders = useTransmuteCycle ? 4 : 0;
  const transmutePortals = useTransmuteCycle ? 2 : 0;
  const coreMinTraders =
    transmuteTraders + (portalCount - transmutePortals) + modulesCount * 2;
  const trapCount =
    settings.presetId === 'easy'
      ? 0
      : Math.max(0, Math.min(desiredTraps, totalTraders - coreMinTraders));
  const coreTradersTarget = totalTraders - trapCount;

  // Determine floor pickup count: 3 on Easy, 4 on Normal/Hard/Expert (always keep fScarceA & fScarceB strictly scarce = 1!)
  const minPickupsNeeded = Math.max(
    3,
    portalCount - modulesCount - (useTransmuteCycle ? 1 : 0)
  );
  const pickupItemIds: string[] = [fScarceA, fExtra, fScarceB];
  const desiredPickups =
    settings.presetId === 'easy'
      ? Math.max(3, minPickupsNeeded)
      : Math.max(4, minPickupsNeeded);
  while (pickupItemIds.length < desiredPickups) {
    pickupItemIds.push(fExtra);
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

  if (useTransmuteCycle) {
    // Archetype C: Cross-Terrace Portal Transmutation + Dual-Hop Sacrifice
    // fScarceA -> 2x workStone -> (workStone -> p0) -> ([p0, fScarceB] -> p1) -> ([workStone, fExtra] -> p0)
    const pSwap = portalStones[coveredPortalCount++];
    const pGain = portalStones[coveredPortalCount++];
    const sA = takeSpecificOrAny(fScarceA);
    const sB = takeSpecificOrAny(fScarceB);
    const sE = takeSpecificOrAny(fExtra);

    blueprints.push({
      requires: [sA],
      reward: workStone,
      rewardCount: 2,
      terracePref: 'upper'
    });
    blueprints.push({
      requires: [workStone],
      reward: pSwap,
      rewardCount: 1,
      terracePref: 'any'
    });
    blueprints.push({
      requires: [pSwap, sB],
      reward: pGain,
      rewardCount: 1,
      terracePref: 'upper',
      preferShrine: true
    });
    blueprints.push({
      requires: [workStone, sE],
      reward: pSwap,
      rewardCount: 1,
      terracePref: 'upper',
      preferShrine: true
    });
  } else {
    // Archetype A / B: Portal-Stone Reinvestment Modules (1 -> 2x workStone -> P_main + P_partner)
    const moduleStarters = [fScarceA, fScarceB];
    for (let m = 0; m < modulesCount; m++) {
      const pMain = portalStones[coveredPortalCount++];
      const pPartner = portalStones[coveredPortalCount++];
      const starter = takeSpecificOrAny(moduleStarters[m] || fScarceA);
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
  }

  // Fill remaining core traders with multi-hop stone chains + controlled 2-req AND shrines
  const remPortalStones = portalStones.slice(coveredPortalCount);
  const coreSlotsLeft = Math.max(remPortalStones.length, coreTradersTarget - blueprints.length);
  const hopBudget = Math.max(0, coreSlotsLeft - remPortalStones.length);

  const tokenPool: string[] = [...remainingPickups];
  const intermediateCandidates = nonPortalStones.length > 1
    ? nonPortalStones.filter(id => id !== decoyStone)
    : [workStone];
  const hopStone = intermediateCandidates[0] || workStone;

  // Cap 2-req shrines strictly at <= 1 on Normal so Normal's score curve stays smoothly below Hard!
  let twoReqCount = blueprints.filter(bp => bp.requires.length >= 2).length;
  const maxTwoReqAllowed =
    settings.presetId === 'easy' ? 0 : settings.presetId === 'normal' ? 1 : 3;

  let hopsRemaining = hopBudget;
  let remPortalsCount = remPortalStones.length;

  for (let s = 0; s < coreSlotsLeft; s++) {
    // Hops multiply tokens, so one must come before a portal trade spends the last: nothing on the floor could pay for
    // it afterwards.
    const mustHopNow = tokenPool.length <= 1;
    const mustBePortalNow = hopsRemaining <= 0 && remPortalsCount > 0;
    const shouldHop =
      !mustBePortalNow &&
      hopsRemaining > 0 &&
      (remPortalsCount === 0 || rng() < 0.65 || s === 0 || mustHopNow);

    if (shouldHop) {
      hopsRemaining--;
      const scarceIdx = tokenPool.indexOf(fScarceA) >= 0
        ? tokenPool.indexOf(fScarceA)
        : tokenPool.indexOf(fScarceB);
      let req1: string;
      if (scarceIdx >= 0) {
        req1 = tokenPool.splice(scarceIdx, 1)[0];
      } else if (tokenPool.length > 0) {
        req1 = tokenPool.shift()!;
      } else {
        req1 = fExtra;
      }
      let rewardStone = intermediateCandidates[s % intermediateCandidates.length] || hopStone;
      if (req1 === rewardStone) {
        // Turning a stone into itself is no trade: make it another stone, so the chain still pays for every hop.
        rewardStone = intermediateCandidates.find(id => id !== req1) ?? rewardStone;
      }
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
        terracePref: req1 === fScarceA || req1 === fScarceB ? 'upper' : 'any'
      });
    } else if (remPortalsCount > 0) {
      const pReward = remPortalStones[remPortalStones.length - remPortalsCount];
      remPortalsCount--;
      const stoneIdx = tokenPool.findIndex(
        id => PORTAL_STONE_IDS.includes(id as (typeof PORTAL_STONE_IDS)[number]) && id !== pReward
      );
      let req1: string;
      if (stoneIdx >= 0) {
        req1 = tokenPool.splice(stoneIdx, 1)[0];
      } else {
        const anyIdx = tokenPool.findIndex(id => id !== pReward);
        req1 = anyIdx >= 0 ? tokenPool.splice(anyIdx, 1)[0] : fExtra;
      }
      const reqs = [req1];

      const remainingStepsNeedingToken = remPortalsCount + hopsRemaining;
      const canAddSecondReq =
        twoReqCount < maxTwoReqAllowed &&
        tokenPool.length >= remainingStepsNeedingToken + 1;
      if (canAddSecondReq) {
        const extraIdx = tokenPool.findIndex(id => id !== pReward && id !== req1);
        if (extraIdx >= 0) {
          reqs.push(tokenPool.splice(extraIdx, 1)[0]);
          twoReqCount++;
        }
      }

      blueprints.push({
        requires: reqs,
        reward: pReward,
        rewardCount: 1,
        terracePref: reqs.includes(fScarceA) || reqs.includes(fScarceB) ? 'upper' : 'any',
        preferShrine: reqs.length > 1
      });
    }
  }

  // Consume any leftover tokenPool token into an AND requirement (respecting Normal's max 1 2-req cap)
  if (twoReqCount < maxTwoReqAllowed && tokenPool.length > 0) {
    const bonusToken = tokenPool[0];
    const targetBp = blueprints.find(
      bp => bp.requires.length === 1 && !bp.requires.includes(bonusToken) && bp.reward !== bonusToken
    );
    if (targetBp) {
      targetBp.requires.push(bonusToken);
      targetBp.preferShrine = true;
      twoReqCount++;
      tokenPool.shift();
    }
  }

  // Add 1 or 2 Competing-Buyer Traps (always consuming strictly scarce fScarceA / fScarceB!)
  if (trapCount >= 1) {
    blueprints.push({
      requires: [fScarceA],
      reward: decoyStone,
      rewardCount: 1,
      terracePref: 'lower',
      isTrap: true
    });
  }
  if (trapCount >= 2) {
    blueprints.push({
      requires: [fScarceB],
      reward: decoyStone,
      rewardCount: 1,
      terracePref: rng() < 0.5 ? 'lower' : 'upper',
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
    const matchIdx = shrineCandidateOrder.findIndex(
      c => !assignedIndices.has(c.idx) && (shrine.zone === 2 || c.bp.terracePref !== 'upper')
    );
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
 * Makes sure greedy play gets stuck: when no greedy route runs into a trap, two traders exchange their trades until one
 * does. Deterministic (no RNG); puzzles whose traps already work are left alone. `isFine` vetoes an exchange.
 * Returns whether some greedy route gets stuck.
 */
function putTrapInGreedyPath(entities: PuzzleEntityArray, level: LevelDefinition, isFine: () => boolean): boolean {
  const greedyGetsStuck = () => countGreedyFailures([], entities, 'zen_cairn', level, TEA_PAVILION_CAMP) > 0;
  if (greedyGetsStuck()) return true;
  // Ninjas come first, so the pairs that involve a shrine are only tried when no pair of ninjas helps.
  const traders = entities.filter(e => e.reward && e.requires?.length);
  const pairs = traders.flatMap((a, i) => traders.slice(i + 1).map(b => [a, b] as const));
  const isNinjaPair = ([a, b]: (typeof pairs)[number]) => Boolean(a.hidingSpotId && b.hidingSpotId);
  for (const [a, b] of [...pairs.filter(isNinjaPair), ...pairs.filter(p => !isNinjaPair(p))]) {
    swapTradeRoles(a, b);
    if (isFine() && greedyGetsStuck()) {
      recordRepair('trade_role_swap');
      return true;
    }
    swapTradeRoles(a, b);
  }
  return false;
}

/**
 * Procedural generator for Ninja Stone Garden (`ninja_garden`):
 * - Spawns `3` (Easy), `5` (Normal), `6` (Hard), or `7` (Expert) hidden ninjas across terraces & hiding methods.
 * - Uses pure-geology chiral stones (`pyrite_cluster`, `quartz_cluster`, `geode_half`, `banded_basalt`,
 *   `ammonite_fossil`, `hagstone`) plus 1–2 evocative thematic items (`gold_koban`, `shinobi_scroll`, `pond_lily`).
 * - The summit Moon-Gate (`zen_cairn`) has `2..5` rotated/mirrored stone sections verified solvable by `solvePuzzle`.
 */
export function generateNinjaGardenPuzzle(
  level: LevelDefinition,
  targetSteps = 5,
  _numDiggers = 1,
  seed: SeedInput = null,
  explicitSettings: Record<string, any> | null = null
): PuzzleData | null {
  const settings = resolveNinjaGardenSettings(Number(targetSteps) || 5, explicitSettings);
  const enforceNonSilliness = shouldEnforceAntiSilliness(level, targetSteps, explicitSettings);

  const defaultSegments = getNinjaGardenObstacleSegments(GARDEN_SCREENS);
  const defaultLitPolys = computeBrazierLightPolygons(DEFAULT_LIT_BRAZIERS, defaultSegments, GARDEN_SCREENS);

  for (let attempt = 0; attempt < 10; attempt++) {
    recordAttempt();
    const rng = createRNG(attempt === 0 ? seed : `${String(seed)}_retry_${attempt}`);
    const { portalStones, pickups, traderPlans } = buildProceduralRecipe(settings, rng);

    const otherMethods = shuffle<HidingMethod>(
      ['buffalo_herd', 'edge_peek', 'top_peek', 'canopy_perch', 'pond_reed'],
      rng
    );
    const desiredMethodQueue: HidingMethod[] = ['ground_shadow', ...otherMethods];
    const chosenSpotIds = new Set<string>();
    const occupiedMeditatePositions: Point2D[] = [
      TEA_PAVILION_CAMP,
      ZEN_CAIRN_POS,
      TEMPLE_GONG_POS,
      ...SANCTUARY_SPECS.map(s => ({ x: s.x, y: s.y })),
      ...GARDEN_PROPS.map(p => ({ x: p.x, y: p.y })),
      ...LOW_COVER_PROPS.map(p => ({ x: p.x, y: p.y })),
      ...GARDEN_BRAZIERS.map(b => ({ x: b.x, y: b.y })),
      ...WATER_BUFFALO_HERD.map(b => ({ x: b.x, y: b.y })),
      ...WIND_FOLIAGE.map(f => ({ x: f.x, y: f.y })),
      ...FLOOR_PICKUP_SPOTS.map(p => ({ x: p.x, y: p.y }))
    ];

    const hasMatNearby = (spot: HidingSpotSpec): boolean => {
      const mat = pickNearbyMeditationPos(spot, occupiedMeditatePositions);
      return Math.hypot(mat.x - spot.x, mat.y - spot.y) <= MAX_MAT_DISTANCE;
    };

    const selectSpotForTerrace = (terrace: NinjaTerraceId, preferShadow: boolean): HidingSpotSpec | null => {
      const freeSpots = shuffle(
        HIDING_SPOTS.filter(s => s.terrace === terrace && !chosenSpotIds.has(s.id)),
        rng
      );
      // A mat far from its hiding spot reads as arbitrary, so only spots with room for one close by qualify.
      const spotsWithMat = freeSpots.filter(hasMatNearby);
      const candidatesInTerrace = spotsWithMat.length > 0 ? spotsWithMat : freeSpots;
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
    let cushionTooFar = false;
    let ninjaIdx = 0;
    for (const plan of traderPlans) {
      if (plan.kind === 'ninja') {
        const spot = selectSpotForTerrace(plan.terrace, !shadowAssigned);
        if (!spot) continue;
        if (spot.kind === 'shadow') shadowAssigned = true;
        chosenSpotIds.add(spot.id);
        const cushion = pickNearbyMeditationPos(spot, occupiedMeditatePositions);
        occupiedMeditatePositions.push(cushion);
        if (Math.hypot(cushion.x - spot.x, cushion.y - spot.y) > MAX_MAT_DISTANCE) cushionTooFar = true;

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

    // Only when a terrace had no hiding spot with room for a mat: reroll the layout.
    if (cushionTooFar && attempt < 9) continue;

    // 2. Place Shiny & Matte Floor Collectibles cleanly on each terrace (never next to whoever needs them)
    const usedPickupIds = new Set<string>();
    const spotById = new Map(HIDING_SPOTS.map(s => [s.id, s]));
    const extraPositionsByEntityId = new Map<string, Point2D[]>();
    for (const ent of puzzleEntities) {
      if (typeof ent.hidingSpotId === 'string') {
        const hs = spotById.get(ent.hidingSpotId);
        if (hs) {
          extraPositionsByEntityId.set(ent.id, [{ x: hs.x, y: hs.y }]);
        }
      }
    }

    pickups.forEach((plan, idx) => {
      const matchingShinyPool = FLOOR_PICKUP_SPOTS.filter(
        (s: FloorPickupSpotSpec) => s.isShiny === plan.isShiny && !usedPickupIds.has(s.id)
      );
      const anyRemainingPool = FLOOR_PICKUP_SPOTS.filter(s => !usedPickupIds.has(s.id));

      let pickSpot: FloorPickupSpotSpec | undefined;
      if (enforceNonSilliness) {
        const consumerPoints: Array<Point2D & { zone?: number }> = [];
        for (const ent of puzzleEntities) {
          if (!ent.requires?.includes(plan.itemId)) continue;
          consumerPoints.push({ x: ent.x, y: ent.y, zone: getGardenTerraceAtPoint(ent) });
          const extras = extraPositionsByEntityId.get(ent.id);
          if (extras) {
            for (const ex of extras) {
              consumerPoints.push({ x: ex.x, y: ex.y, zone: getGardenTerraceAtPoint(ex) });
            }
          }
        }
        if ((portalStones as readonly string[]).includes(plan.itemId)) {
          consumerPoints.push({ x: ZEN_CAIRN_POS.x, y: ZEN_CAIRN_POS.y, zone: 3 });
        }
        const pool = matchingShinyPool.length > 0 ? matchingShinyPool : anyRemainingPool;
        pickSpot = pickNonSillySpot(pool, consumerPoints, level, rng, { preferredZone: plan.zone });
      } else {
        const sameZoneMatchingShiny = shuffle(
          matchingShinyPool.filter((s: FloorPickupSpotSpec) => s.zone === plan.zone),
          rng
        );
        const fallbackZone = shuffle(
          anyRemainingPool.filter(s => s.zone === plan.zone),
          rng
        );
        pickSpot = sameZoneMatchingShiny[0] || fallbackZone[0];
      }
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

    // 3. Summit Moon-Gate Portal with `portalStones.length` rotated stone sections
    const nonZeroRots: PortalStoneRotation[] = [90, 180, 270];
    const allRots: PortalStoneRotation[] = [0, 90, 180, 270];
    const minNonZeroCount =
      settings.presetId === 'easy'
        ? portalStones.length
        : settings.presetId === 'normal'
          ? Math.min(2, portalStones.length)
          : Math.max(1, portalStones.length - 1);

    const easyRotPool = shuffle(nonZeroRots, rng);
    let nonZeroCount = 0;

    const portalSections: PortalSectionSpec[] = portalStones.map((requiredItem, index) => {
      let targetRotation: PortalStoneRotation;
      if (settings.presetId === 'easy') {
        targetRotation = easyRotPool[index % easyRotPool.length];
      } else {
        targetRotation = allRots[Math.floor(rng() * allRots.length)];
        const remaining = portalStones.length - index - 1;
        if (targetRotation === 0 && nonZeroCount + remaining < minNonZeroCount) {
          targetRotation = nonZeroRots[Math.floor(rng() * nonZeroRots.length)];
        }
      }
      if (targetRotation !== 0) nonZeroCount += 1;
      return {
        index,
        requiredItem,
        targetRotation,
        targetFlipped: false,
        allowFlip: false
      };
    });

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
    if (enforceNonSilliness) {
      const sillyOpts = { extraPositionsByEntityId };
      if (findSillyFreeItemPairs(sanitized, level, sillyOpts).length > 0) {
        repairSillyFreeItemPlacements(sanitized, level, sillyOpts);
      }
      if (attempt < 8 && findSillyFreeItemPairs(sanitized, level, sillyOpts).length > 0) {
        continue;
      }
    }

    if (settings.presetId !== 'easy' && attempt < 8) {
      const isFine = () =>
        !enforceNonSilliness || findSillyFreeItemPairs(sanitized, level, { extraPositionsByEntityId }).length === 0;
      if (!putTrapInGreedyPath(sanitized, level, isFine)) continue;
    }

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

export { SHINY_STONE_IDS, MATTE_STONE_IDS } from './data.ts';
