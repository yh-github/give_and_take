import { GENERATOR_MAX_ATTEMPTS } from '../../constants.ts';
import { createRNG, shuffle } from '../../logic/rng.ts';
import type { SeedInput } from '../../logic/rng.ts';
import { sanitizePuzzleEntities } from '../../logic/rules.ts';
import { shouldEnforceAntiSilliness, tradePlacesAwayFromFreeItems } from '../../logic/antiSilliness.ts';
import { recordAttempt } from '../../logic/generationDiagnostics.ts';
import { assessPuzzleDifficulty, solvePuzzle } from '../../logic/solver.ts';
import type {
  EntityTemplate,
  LevelDefinition,
  PresetType,
  PuzzleData,
  PuzzleEntity,
  PuzzleEntityArray
} from '../../types/index.ts';
import { SHIPWRECK_V2_TREASURE_POOL } from './data.ts';
import { pickShape, wreckClamCount } from '../sea_shared/tiers.ts';
import { generateShipwreckV2Layout } from './rooms.ts';
import { shipwreckV2TierOf, type ShipwreckV2ItemRole, type ShipwreckV2Trade } from './tiers.ts';

const PRESET_ITEM_MAP: Record<string, { id: string; emoji: string; name: string }> = {
  kelp: { id: 'sea_kelp', emoji: '🌿', name: 'Glowing Kelp' },
  starfish: { id: 'starfish', emoji: '⭐', name: 'Starfish' },
  doubloon: { id: 'doubloon', emoji: '🪙', name: 'Gold Doubloon' },
  spyglass: { id: 'spyglass', emoji: '🔭', name: 'Brass Spyglass' }
};

/**
 * Procedural Generator for Ship Wreck v2:
 * - `targetSteps` selects a tier (`tiers.ts`), and the seed one of its puzzle shapes.
 * - Scales useful floating presets down by difficulty (3 on Easy -> 1 on Hard -> 0 on Expert).
 * - Sea Witch demands 2 non-unique items from the shared nautical treasure pool, whose items
 *   also serve as barter inputs/outputs inside the ship.
 * - Multi-item Giant Clams (`rewardCount: 2..3`) and competing-catalyst greedy trade traps
 *   prevent mindless 1:1 auto-clicking on Hard & Expert.
 * - Goal in the ship-square Bow Strongroom is the Marooned Spirit (`👻`), reachable only as Human.
 */
export function generateShipwreckV2Puzzle(
  level: LevelDefinition,
  targetSteps = 5,
  numDiggers = 1,
  seed: SeedInput = null
): PuzzleData | null {
  const effectiveSeed = seed ?? `sw2-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
  const rng = createRNG(effectiveSeed);

  const witchTpl = level.entities.find((e) => e.id === 'sea_witch');
  const clamTpl = level.entities.find((e) => e.id === 'clam') || { id: 'clam', name: 'Giant Clam', emoji: '🐚' };
  const crabTpl = level.entities.find((e) => e.id === 'crab') || { id: 'crab', name: 'Hermit Crab', emoji: '🦀' };
  const octopusTpl = level.entities.find((e) => e.id === 'octopus') || { id: 'octopus', name: 'Octopus', emoji: '🐙' };
  const spiritTpl = level.entities.find((e) => e.id === 'marooned_spirit') || {
    id: 'marooned_spirit',
    name: 'Marooned Spirit',
    emoji: '👻'
  };

  const difficultySteps = Math.max(3, Number(targetSteps) || 5);
  const clamCount = wreckClamCount(numDiggers);
  // As asked for, not as built: the menu shows these, and recognizes the preset by them.
  const settings = { targetSteps: difficultySteps, numDiggers: Number(numDiggers ?? 1) };
  const isEasy = difficultySteps <= 4;
  const isHard = difficultySteps === 7;
  const isExpert = difficultySteps >= 8;
  const tier = shipwreckV2TierOf(difficultySteps);
  const shape = pickShape(tier.shapes, effectiveSeed);

  const maxAttempts = Math.min(GENERATOR_MAX_ATTEMPTS, 200);
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    recordAttempt();

    const layout = generateShipwreckV2Layout(rng, difficultySteps);
    const interiorPrimary = shuffle(layout.slots.filter((s) => !s.isExterior && s.isPrimary), rng);
    const interiorSecondary = shuffle(layout.slots.filter((s) => !s.isExterior && !s.isPrimary), rng);
    const exteriorSlots = shuffle(layout.slots.filter((s) => Boolean(s.isExterior)), rng);
    const allSlots = [...interiorPrimary, ...interiorSecondary];
    if (allSlots.length < 9) continue;

    const usefulPresetCount = tier.salvage.useful;
    const totalPresetCount = usefulPresetCount + tier.salvage.spare;

    const upperSec = shuffle(interiorSecondary.filter((s) => s.row === 0), rng);
    const lowerSec = shuffle(interiorSecondary.filter((s) => s.row === 1), rng);
    const presetCandidates = [
      exteriorSlots[0],
      upperSec[0],
      lowerSec[0],
      upperSec[1] || lowerSec[1],
      ...interiorSecondary
    ].filter(Boolean);

    const presetSlots: typeof presetCandidates = [];
    const usedSlotKeys = new Set<string>();
    for (const cand of presetCandidates) {
      if (presetSlots.length >= totalPresetCount) break;
      const k = `${cand.uPct},${cand.vPct}`;
      if (usedSlotKeys.has(k)) continue;
      usedSlotKeys.add(k);
      presetSlots.push(cand);
    }

    // Build non-linear alternating slot order across Upper Deck, Lower Hold, and opposite Exterior side
    const availableTraderSlots = [...allSlots, ...exteriorSlots.slice(1)].filter(
      (s) => !usedSlotKeys.has(`${s.uPct},${s.vPct}`)
    );
    const otherExt = availableTraderSlots.filter((s) => Boolean(s.isExterior));
    const upperDeep = shuffle(
      availableTraderSlots.filter((s) => !s.isExterior && s.row === 0 && s.col >= 1),
      rng
    );
    const lowerDeep = shuffle(
      availableTraderSlots.filter((s) => !s.isExterior && s.row === 1 && s.col >= 1),
      rng
    );
    const sternUpper = shuffle(
      availableTraderSlots.filter((s) => !s.isExterior && s.row === 0 && s.col === 0),
      rng
    );
    const sternLower = shuffle(
      availableTraderSlots.filter((s) => !s.isExterior && s.row === 1 && s.col === 0),
      rng
    );

    const interleavedDeep: typeof availableTraderSlots = [];
    const startUpper = rng() < 0.5;
    const maxLen = Math.max(upperDeep.length, lowerDeep.length);
    for (let i = 0; i < maxLen; i++) {
      if (startUpper) {
        if (upperDeep[i]) interleavedDeep.push(upperDeep[i]);
        if (lowerDeep[i]) interleavedDeep.push(lowerDeep[i]);
      } else {
        if (lowerDeep[i]) interleavedDeep.push(lowerDeep[i]);
        if (upperDeep[i]) interleavedDeep.push(upperDeep[i]);
      }
    }

    const deepAndExt = [...interleavedDeep];
    if (otherExt[0]) {
      const insertAt = isEasy ? Math.min(2, deepAndExt.length) : 0;
      deepAndExt.splice(insertAt, 0, otherExt[0]);
    }
    const nearSlots = [...sternUpper, ...sternLower];
    const orderedSlotsForAssignment = [...deepAndExt, ...nearSlots];

    // Choose floating salvage presets first (preferring sea_kelp & starfish so treasure pool stays collision-free)
    const nonTreasureKeys = shuffle(['kelp', 'starfish'] as const, rng);
    const otherSalvageKeys = shuffle(['doubloon', 'spyglass'] as const, rng);
    // A starting item never floats around as well: a second one would undo the trap that wastes the first.
    const orderedSalvageKeys = [...nonTreasureKeys, ...otherSalvageKeys].filter(
      (key) => !tier.startItems.some((id) => id === PRESET_ITEM_MAP[key].id)
    );

    const puzzleEntities: PuzzleEntityArray = [];
    const startItems: string[] = [...tier.startItems];
    const usefulPresetItemIds: string[] = [];
    const decoyPresetItemIds: string[] = [];

    presetSlots.forEach((slot, idx) => {
      const presetKey = orderedSalvageKeys[idx % orderedSalvageKeys.length];
      const itemMeta = PRESET_ITEM_MAP[presetKey] || PRESET_ITEM_MAP.kelp;
      if (idx < usefulPresetCount) {
        usefulPresetItemIds.push(itemMeta.id);
      } else {
        decoyPresetItemIds.push(itemMeta.id);
      }
      puzzleEntities.push({
        id: `preset_${presetKey}_${idx}`,
        name: itemMeta.name,
        emoji: itemMeta.emoji,
        requires: [],
        reqType: 'AND',
        reward: itemMeta.id,
        x: slot.x,
        y: slot.y,
        zone: slot.zone,
        isPreset: presetKey as PresetType,
        isGatekeeper: false
      });
    });

    const usedPresetSet = new Set([...usefulPresetItemIds, ...decoyPresetItemIds]);

    // Pick non-unique treasures for Sea Witch (always 2) and Marooned Spirit (1..3), avoiding preset collisions
    const availableTreasures = shuffle(
      SHIPWRECK_V2_TREASURE_POOL.filter((id) => !usedPresetSet.has(id)),
      rng
    );
    const fallbackTreasures = shuffle(
      SHIPWRECK_V2_TREASURE_POOL.filter((id) => usedPresetSet.has(id)),
      rng
    );
    const treasurePool = [...availableTreasures, ...fallbackTreasures];
    const itemOf: Record<ShipwreckV2ItemRole, string> = {
      salvage1: usefulPresetItemIds[0] || 'sea_kelp',
      salvage2: usefulPresetItemIds[1] || 'starfish',
      salvage3: usefulPresetItemIds[2] || 'spyglass',
      spareSalvage: decoyPresetItemIds[0] || 'starfish',
      sea_kelp: 'sea_kelp',
      shell: 'shell',
      witch1: treasurePool[0],
      witch2: treasurePool[1],
      bundle: treasurePool[2],
      spirit: treasurePool[3],
      relic1: treasurePool[4] || 'tide_orb',
      relic2: treasurePool[5] || 'sea_crown',
      useless: 'tide_orb'
    };

    interface TraderSpec extends Pick<ShipwreckV2Trade, 'preferBundleClam' | 'preferNear'> {
      requires: string[];
      reward: string;
      rewardCount?: number;
    }
    const dealOf = ({ wants, gives, count, ...place }: ShipwreckV2Trade): TraderSpec => ({
      requires: wants.map((role) => itemOf[role]),
      reward: itemOf[gives],
      rewardCount: count,
      ...place
    });
    const coreSpecs = shape.trades.map(dealOf);
    const trapSpecs = (shape.traps ?? []).map(dealOf);
    const witchReqs = [itemOf.witch1, itemOf.witch2];
    const spiritReqs = shape.spiritWants.map((role) => itemOf[role]);

    const extraDecoyTarget = isEasy ? (clamCount > 0 ? 2 : 1) : Math.max(trapSpecs.length, clamCount >= 3 ? 3 : 2);
    const totalNeededTraders = coreSpecs.length + extraDecoyTarget;
    if (orderedSlotsForAssignment.length < totalNeededTraders) continue;

    // Assign slots: deep/side slots go to coreSpecs, near slots go preferentially to greedy traps
    const coreSlots = deepAndExt.length >= coreSpecs.length
      ? deepAndExt.slice(0, coreSpecs.length)
      : orderedSlotsForAssignment.slice(0, coreSpecs.length);
    const usedCoreKeys = new Set(coreSlots.map((s) => `${s.uPct},${s.vPct}`));
    const remainingSlots = orderedSlotsForAssignment.filter((s) => !usedCoreKeys.has(`${s.uPct},${s.vPct}`));
    const nearRemaining = remainingSlots.filter((s) => s.col === 0 || s.col === 1);
    const farRemaining = remainingSlots.filter((s) => s.col >= 2 || s.isExterior);

    // Fill out decoy specs if needed so we have at least `extraDecoyTarget`
    const fillerInputs = shuffle(['sea_kelp', 'starfish', 'doubloon', 'spyglass', 'shell'], rng);
    while (trapSpecs.length < extraDecoyTarget) {
      const req = fillerInputs[trapSpecs.length % fillerInputs.length];
      trapSpecs.push({ requires: [req], reward: itemOf.useless === req ? 'sea_crown' : itemOf.useless });
    }

    const trapSlots: typeof remainingSlots = [];
    const usedTrapKeys = new Set<string>();
    const pickTrapSlot = (preferNear?: boolean) => {
      const pool = preferNear ? [...nearRemaining, ...farRemaining] : [...farRemaining, ...nearRemaining];
      const found = pool.find((s) => !usedTrapKeys.has(`${s.uPct},${s.vPct}`));
      if (found) usedTrapKeys.add(`${found.uPct},${found.vPct}`);
      return found;
    };
    for (const spec of trapSpecs) {
      const sl = pickTrapSlot(spec.preferNear);
      if (sl) trapSlots.push(sl);
    }
    if (trapSlots.length < trapSpecs.length) continue;

    // Decide which active trader slots become Giant Clams (prefer bundle nodes first!)
    const allAssignedSpecs = [...coreSpecs, ...trapSpecs];
    const allAssignedSlots = [...coreSlots, ...trapSlots];
    const bundleOrder = allAssignedSpecs
      .map((sp, idx) => ({ idx, priority: sp.preferBundleClam ? 0 : idx < coreSpecs.length ? 1 : 2 }))
      .sort((a, b) => (a.priority !== b.priority ? a.priority - b.priority : rng() - 0.5));
    const clamIndices = new Set(bundleOrder.slice(0, clamCount).map((o) => o.idx));

    const creatureRoster: EntityTemplate[] = shuffle([crabTpl, octopusTpl, crabTpl, octopusTpl], rng);
    const activeTraders: PuzzleEntity[] = allAssignedSpecs.map((spec, idx) => {
      const slot = allAssignedSlots[idx];
      const isClam = clamIndices.has(idx);
      const tpl = isClam ? clamTpl : creatureRoster[idx % creatureRoster.length];
      return {
        ...tpl,
        id: isClam ? `clam_${idx}` : `${tpl.id}_deck_${idx}`,
        emoji: isClam ? '🐚' : tpl.emoji,
        requires: spec.requires,
        reqType: 'OR',
        reward: spec.reward,
        ...(spec.rewardCount && spec.rewardCount > 1 ? { rewardCount: spec.rewardCount } : {}),
        x: slot.x,
        y: slot.y,
        zone: slot.zone,
        isGatekeeper: false
      };
    });

    const seaWitch: PuzzleEntity = {
      ...(witchTpl || { id: 'sea_witch', name: 'Sea Witch', emoji: '😈' }),
      id: 'sea_witch',
      emoji: '😈',
      requires: witchReqs,
      reqType: 'AND',
      reward: null,
      x: layout.witchPos.x,
      y: layout.witchPos.y,
      zone: 1,
      isGatekeeper: false
    };

    const maroonedSpirit: PuzzleEntity = {
      ...spiritTpl,
      id: 'marooned_spirit',
      name: spiritTpl.name || 'Marooned Spirit',
      emoji: '👻',
      requires: spiritReqs,
      reqType: 'AND',
      reward: null,
      x: layout.goalPos.x,
      y: layout.goalPos.y,
      zone: 5,
      isGatekeeper: false,
      isGoal: true,
      requiresHuman: true
    };

    puzzleEntities.push(seaWitch, ...activeTraders, maroonedSpirit);
    if (shouldEnforceAntiSilliness(level, targetSteps)) {
      tradePlacesAwayFromFreeItems(puzzleEntities, level, activeTraders);
    }

    const sanitizedEntities = sanitizePuzzleEntities(puzzleEntities, level.items);
    // Short chains fit in 3 slots, which leaves 1 for a carried lanternfish. The bundle chains of 6+ steps need all 4
    // (the Anchor Chest handles swaps).
    const leavesLanternSlot = difficultySteps <= 5;
    const solved = solvePuzzle(
      startItems,
      sanitizedEntities,
      'marooned_spirit',
      level,
      leavesLanternSlot ? { maxUnique: 3 } : {}
    );
    if (!solved) continue;

    // On Hard & Expert, ensure real trade traps exist (greedy play fails!)
    if (isHard || isExpert) {
      const diff = assessPuzzleDifficulty(startItems, sanitizedEntities, 'marooned_spirit', level, {
        solution: solved,
        campPos: layout.geometry.campPos,
        skipTrapProbes: true
      });
      if (diff.greedySolvable || diff.greedyTrapCount < 1) {
        continue;
      }
      return {
        startItems,
        puzzleEntities: sanitizedEntities,
        goalEntityId: 'marooned_spirit',
        solution: solved.path,
        steps: solved.steps,
        geometry: layout.geometry,
        seed: String(effectiveSeed),
        settings,
        difficulty: diff
      };
    }

    return {
      startItems,
      puzzleEntities: sanitizedEntities,
      goalEntityId: 'marooned_spirit',
      solution: solved.path,
      steps: solved.steps,
      geometry: layout.geometry,
      seed: String(effectiveSeed),
      settings
    };
  }

  return null;
}
