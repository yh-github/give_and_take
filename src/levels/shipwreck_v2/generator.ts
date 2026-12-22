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
import { generateShipwreckV2Layout } from './rooms.ts';

const PRESET_ITEM_MAP: Record<string, { id: string; emoji: string; name: string }> = {
  kelp: { id: 'sea_kelp', emoji: '🌿', name: 'Glowing Kelp' },
  starfish: { id: 'starfish', emoji: '⭐', name: 'Starfish' },
  doubloon: { id: 'doubloon', emoji: '🪙', name: 'Gold Doubloon' },
  spyglass: { id: 'spyglass', emoji: '🔭', name: 'Brass Spyglass' }
};

/**
 * Procedural Generator for Ship Wreck v2:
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
  const rawDiggers = numDiggers === undefined || numDiggers === null ? 1 : Number(numDiggers);
  const clampedClams = Math.max(0, Math.min(3, Number.isFinite(rawDiggers) ? Math.round(rawDiggers) : 1));
  const isEasy = difficultySteps <= 4;
  const isHard = difficultySteps === 7;
  const isExpert = difficultySteps >= 8;

  const maxAttempts = Math.min(GENERATOR_MAX_ATTEMPTS, 200);
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    recordAttempt();

    const layout = generateShipwreckV2Layout(rng, difficultySteps);
    const interiorPrimary = shuffle(layout.slots.filter((s) => !s.isExterior && s.isPrimary), rng);
    const interiorSecondary = shuffle(layout.slots.filter((s) => !s.isExterior && !s.isPrimary), rng);
    const exteriorSlots = shuffle(layout.slots.filter((s) => Boolean(s.isExterior)), rng);
    const allSlots = [...interiorPrimary, ...interiorSecondary];
    if (allSlots.length < 9) continue;

    // Scale useful free-floating presets down by difficulty:
    // Easy: 3 useful | Normal: 2 useful | Hard: 1 useful + 1 decoy | Expert: 0 useful + 1 decoy
    const usefulPresetCount = isEasy ? 3 : difficultySteps <= 6 ? 2 : isHard ? 1 : 0;
    const decoyPresetCount = difficultySteps >= 6 ? 1 : 0;
    const totalPresetCount = usefulPresetCount + decoyPresetCount;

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
    const orderedSalvageKeys = [...nonTreasureKeys, ...otherSalvageKeys];

    const puzzleEntities: PuzzleEntityArray = [];
    const startItems: string[] = [];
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
    const w1 = treasurePool[0]; // Witch req 1
    const w2 = treasurePool[1]; // Witch req 2
    const b = treasurePool[2];  // Multi-copy bundle currency
    const s1 = treasurePool[3]; // Spirit secondary item
    const midCandidateA = treasurePool[4] || 'tide_orb';
    const midCandidateB = treasurePool[5] || 'sea_crown';
    const decoyUnusedReward = 'tide_orb';

    const p0 = usefulPresetItemIds[0] || 'sea_kelp';
    const p1 = usefulPresetItemIds[1] || 'starfish';
    const p2 = usefulPresetItemIds[2] || 'spyglass';
    const decoyPresetItem = decoyPresetItemIds[0] || 'starfish';

    const witchReqs: string[] = [w1, w2];
    let spiritReqs: string[];

    interface TraderSpec {
      requires: string[];
      reward: string;
      rewardCount?: number;
      preferBundleClam?: boolean;
      preferNear?: boolean;
    }

    const coreSpecs: TraderSpec[] = [];
    const trapSpecs: TraderSpec[] = [];

    if (isEasy) {
      coreSpecs.push(
        { requires: [p0], reward: w1 },
        { requires: [p1], reward: w2 },
        { requires: [p2], reward: s1 }
      );
      spiritReqs = [s1];
    } else if (difficultySteps === 5) {
      startItems.push('shell');
      coreSpecs.push(
        { requires: [p0], reward: midCandidateA },
        { requires: [midCandidateA], reward: w1 },
        { requires: [p1], reward: w2 },
        { requires: ['shell'], reward: b, rewardCount: 2, preferBundleClam: true }
      );
      spiritReqs = [b, b];
    } else if (difficultySteps === 6) {
      startItems.push('shell');
      coreSpecs.push(
        { requires: [p0], reward: midCandidateA, rewardCount: 2, preferBundleClam: true },
        { requires: [midCandidateA], reward: w1 },
        { requires: [midCandidateA], reward: s1 },
        { requires: [p1], reward: w2 },
        { requires: ['shell'], reward: b, rewardCount: 2, preferBundleClam: true }
      );
      spiritReqs = [b, b, s1];
    } else if (isHard) {
      // 1 useful floating preset (p0) + 1 starting item ('shell') + bundle clams + greedy traps
      startItems.push('shell');
      coreSpecs.push(
        { requires: [p0], reward: midCandidateA, rewardCount: 2, preferBundleClam: true },
        { requires: [midCandidateA], reward: w1 },
        { requires: [midCandidateA], reward: s1 },
        { requires: ['shell'], reward: b, rewardCount: 3, preferBundleClam: true },
        { requires: [b], reward: w2 }
      );
      spiritReqs = [b, b, s1];

      // Greedy shortcuts that burn 'shell' or p0 and soft-lock the 3x/2x bundles
      trapSpecs.push(
        { requires: ['shell'], reward: w2, preferNear: true },
        { requires: [p0], reward: s1, preferNear: true },
        { requires: [decoyPresetItem], reward: decoyUnusedReward }
      );
    } else {
      // Expert (8+): 0 useful floating presets! Dual-use Witch item (w1 -> 3x b) + multi-item clams + greedy traps
      startItems.push('sea_kelp', 'shell');
      coreSpecs.push(
        { requires: ['sea_kelp'], reward: midCandidateA, rewardCount: 2, preferBundleClam: true },
        { requires: [midCandidateA], reward: w1 },
        { requires: [w1], reward: b, rewardCount: 3, preferBundleClam: true },
        { requires: [b], reward: w2 },
        { requires: [midCandidateA], reward: s1 },
        { requires: ['shell'], reward: midCandidateB },
        { requires: [midCandidateB], reward: w1 }
      );
      spiritReqs = [b, b, s1];

      // Competing greedy traps positioned near entrance/shallows to punish blind clicking
      trapSpecs.push(
        { requires: ['sea_kelp'], reward: w2, preferNear: true },
        { requires: ['shell'], reward: s1, preferNear: true },
        { requires: [decoyPresetItem], reward: decoyUnusedReward }
      );
    }

    const extraDecoyTarget = isEasy ? (clampedClams > 0 ? 2 : 1) : Math.max(trapSpecs.length, clampedClams >= 3 ? 3 : 2);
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
      trapSpecs.push({ requires: [req], reward: decoyUnusedReward === req ? 'sea_crown' : decoyUnusedReward });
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
    const clamIndices = new Set(bundleOrder.slice(0, clampedClams).map((o) => o.idx));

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
    // (the Anchor Chest handles swaps), unless Expert's decoy preset happens to be a spare kelp.
    const leavesLanternSlot = difficultySteps <= 5 || (isExpert && decoyPresetItem === 'sea_kelp');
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
        settings: { targetSteps: difficultySteps, numDiggers: clampedClams },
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
      settings: { targetSteps: difficultySteps, numDiggers: clampedClams }
    };
  }

  return null;
}
