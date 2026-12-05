import { GENERATOR_MAX_ATTEMPTS, SOLVER_TIME_LIMIT_MS } from '../../constants.ts';
import { createRNG, shuffle } from '../../logic/rng.ts';
import type { SeedInput } from '../../logic/rng.ts';
import { sanitizePuzzleEntities } from '../../logic/rules.ts';
import { solvePuzzle } from '../../logic/solver.ts';
import type {
  EntityTemplate,
  LevelDefinition,
  PresetType,
  PuzzleData,
  PuzzleEntity,
  PuzzleEntityArray
} from '../../types/index.ts';
import { MAGICAL_WITCH_RELIC_IDS } from './data.ts';
import { generateShipwreckV2Layout } from './rooms.ts';

const PRESET_ITEM_MAP: Record<string, { id: string; emoji: string; name: string }> = {
  kelp: { id: 'sea_kelp', emoji: '🌿', name: 'Glowing Kelp' },
  starfish: { id: 'starfish', emoji: '⭐', name: 'Starfish' },
  doubloon: { id: 'doubloon', emoji: '🪙', name: 'Gold Doubloon' },
  spyglass: { id: 'spyglass', emoji: '🔭', name: 'Brass Spyglass' }
};

const BARTER_RELIC_POOL = ['pearl', 'chalice', 'gem', 'shell'] as const;
const DECOY_INPUT_POOL = ['sea_kelp', 'starfish', 'doubloon', 'spyglass', 'shell'] as const;

/**
 * Procedural Generator for Ship Wreck v2:
 * - Generates a fresh tilted multi-deck ship interior per seed (bulkheads, hatches, doors, props).
 * - Places all salvage, clams, crabs, octopuses, and the Sea Witch INSIDE the flooded ship decks.
 * - Sea Witch asks for 2–3 visibly sparkling Magical Sea Relics hidden inside the flooded holds,
 *   then turns the Hero Human (20/20 air) to swim up into the dry Bow Air Bubble and unlock
 *   the Captain's Treasure Chest.
 */
export function generateShipwreckV2Puzzle(
  level: LevelDefinition,
  targetSteps = 5,
  numDiggers = 1,
  seed: SeedInput = null
): PuzzleData | null {
  const effectiveSeed = seed ?? `sw2-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
  const rng = createRNG(effectiveSeed);
  const startTime = Date.now();

  const witchTpl = level.entities.find((e) => e.id === 'sea_witch');
  const clamTpl = level.entities.find((e) => e.id === 'clam') || { id: 'clam', name: 'Giant Clam', emoji: '🐚' };
  const crabTpl = level.entities.find((e) => e.id === 'crab') || { id: 'crab', name: 'Hermit Crab', emoji: '🦀' };
  const octopusTpl = level.entities.find((e) => e.id === 'octopus') || { id: 'octopus', name: 'Octopus', emoji: '🐙' };
  const chestTpl = level.entities.find((e) => e.id === 'captains_chest') || {
    id: 'captains_chest',
    name: "Captain's Treasure",
    emoji: '🧰'
  };

  const difficultySteps = Math.max(3, Number(targetSteps) || 5);
  const rawDiggers = numDiggers === undefined || numDiggers === null ? 1 : Number(numDiggers);
  const clampedClams = Math.max(0, Math.min(3, Number.isFinite(rawDiggers) ? Math.round(rawDiggers) : 1));
  const useTwoLockChest = difficultySteps >= 7;

  for (let attempt = 0; attempt < GENERATOR_MAX_ATTEMPTS; attempt++) {
    if (Date.now() - startTime > SOLVER_TIME_LIMIT_MS) break;

    const layout = generateShipwreckV2Layout(rng, difficultySteps);
    // Keep majority of gameplay inside the ship: at most 1–2 salvage pickups outside, all core traders/clams inside
    const interiorPrimary = shuffle(layout.slots.filter((s) => !s.isExterior && s.isPrimary), rng);
    const interiorSecondary = shuffle(layout.slots.filter((s) => !s.isExterior && !s.isPrimary), rng);
    const exteriorSlots = shuffle(layout.slots.filter((s) => Boolean(s.isExterior)), rng);
    const allSlots = [...interiorPrimary, ...interiorSecondary];
    if (allSlots.length < 9) continue;

    // Place 1 salvage pickup outside near the stern/keel and 3 inside stern/mid flooded rooms
    const presetPool = shuffle(['kelp', 'starfish', 'doubloon', 'spyglass'] as const, rng);
    const nearInteriorSecondary = shuffle(
      interiorSecondary.filter((s) => s.zone <= 3),
      rng
    );
    const presetSlots = [
      exteriorSlots[0],
      nearInteriorSecondary[0] || interiorSecondary[0],
      nearInteriorSecondary[1] || interiorSecondary[1],
      nearInteriorSecondary[2] || interiorSecondary[2]
    ].filter(Boolean);
    const usedSlotKeys = new Set(presetSlots.map((s) => `${s.uPct},${s.vPct}`));

    // Reserve deep interior slots (zone >= 3, col >= 1) for the traders holding Magical Sea Relics & chest keys!
    const availableTraderSlots = [...allSlots, ...exteriorSlots.slice(1)].filter(
      (s) => !usedSlotKeys.has(`${s.uPct},${s.vPct}`)
    );
    const deepInteriorSlots = shuffle(
      availableTraderSlots.filter((s) => !s.isExterior && s.col >= 2),
      rng
    );
    const midInteriorSlots = shuffle(
      availableTraderSlots.filter((s) => !s.isExterior && s.col === 1),
      rng
    );
    const nearSlots = shuffle(
      availableTraderSlots.filter((s) => Boolean(s.isExterior) || s.col === 0),
      rng
    );
    const orderedSlotsForAssignment = [...deepInteriorSlots, ...midInteriorSlots, ...nearSlots];

    const puzzleEntities: PuzzleEntityArray = [];
    const startItems: string[] = [];

    presetSlots.forEach((slot, idx) => {
      const presetKey = presetPool[idx % presetPool.length];
      const itemMeta = PRESET_ITEM_MAP[presetKey] || PRESET_ITEM_MAP.kelp;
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

    const creatureRoster: EntityTemplate[] = shuffle([crabTpl, octopusTpl, crabTpl, octopusTpl], rng);
    // Assign deep-interior slots first, then mid, then near entrance so core relic/key traders live deep inside!
    const neededCore =
      difficultySteps <= 4 ? 3 :
      difficultySteps === 5 ? 4 :
      difficultySteps === 6 ? 5 :
      difficultySteps === 7 ? 6 : 7;

    if (orderedSlotsForAssignment.length < neededCore) continue;

    // Pick which slots become Clams vs Crabs/Octopuses while preserving depth ordering (deepest slots first!)
    const clamSlotIndices = new Set(
      shuffle(
        orderedSlotsForAssignment.map((_, idx) => idx),
        rng
      ).slice(0, clampedClams)
    );

    const coreTraders: PuzzleEntity[] = orderedSlotsForAssignment.map((slot, idx) => {
      if (clamSlotIndices.has(idx)) {
        return {
          ...clamTpl,
          id: `clam_${idx}`,
          emoji: '🐚',
          requires: ['sea_kelp'],
          reqType: 'OR',
          reward: 'pearl',
          x: slot.x,
          y: slot.y,
          zone: slot.zone,
          isGatekeeper: false
        };
      }
      const tpl = creatureRoster[idx % creatureRoster.length];
      return {
        ...tpl,
        id: `${tpl.id}_deck_${idx}`,
        emoji: tpl.emoji,
        requires: ['starfish'],
        reqType: 'OR',
        reward: 'gem',
        x: slot.x,
        y: slot.y,
        zone: slot.zone,
        isGatekeeper: false
      };
    });

    const chestReqs = useTwoLockChest ? ['anchor_key', 'compass'] : ['anchor_key'];
    const witchRelics = shuffle([...MAGICAL_WITCH_RELIC_IDS], rng);
    const r1 = witchRelics[0];
    const r2 = witchRelics[1];
    const r3 = witchRelics[2];

    const intermediates = shuffle([...BARTER_RELIC_POOL], rng);
    const mid1 = intermediates[0];
    const mid2 = intermediates[1];
    const decoyReward = intermediates[2] || 'shell';

    let witchReqs: string[];

    if (difficultySteps <= 4) {
      coreTraders[0].requires = ['sea_kelp'];
      coreTraders[0].reqType = 'OR';
      coreTraders[0].reward = r1;

      coreTraders[1].requires = ['starfish'];
      coreTraders[1].reqType = 'OR';
      coreTraders[1].reward = r2;

      coreTraders[2].requires = ['doubloon'];
      coreTraders[2].reqType = 'OR';
      coreTraders[2].reward = 'anchor_key';

      witchReqs = [r1, r2];
    } else if (difficultySteps === 5) {
      coreTraders[0].requires = ['sea_kelp'];
      coreTraders[0].reqType = 'OR';
      coreTraders[0].reward = mid1;

      coreTraders[1].requires = [mid1];
      coreTraders[1].reqType = 'OR';
      coreTraders[1].reward = r1;

      coreTraders[2].requires = ['starfish'];
      coreTraders[2].reqType = 'OR';
      coreTraders[2].reward = r2;

      coreTraders[3].requires = ['doubloon'];
      coreTraders[3].reqType = 'OR';
      coreTraders[3].reward = 'anchor_key';

      witchReqs = [r1, r2];
    } else if (difficultySteps === 6) {
      coreTraders[0].requires = ['sea_kelp'];
      coreTraders[0].reqType = 'OR';
      coreTraders[0].reward = mid1;

      coreTraders[1].requires = [mid1];
      coreTraders[1].reqType = 'OR';
      coreTraders[1].reward = r1;

      coreTraders[2].requires = ['starfish'];
      coreTraders[2].reqType = 'OR';
      coreTraders[2].reward = r2;

      coreTraders[3].requires = ['doubloon'];
      coreTraders[3].reqType = 'OR';
      coreTraders[3].reward = r3;

      coreTraders[4].requires = ['spyglass'];
      coreTraders[4].reqType = 'OR';
      coreTraders[4].reward = 'anchor_key';

      witchReqs = [r1, r2, r3];
    } else if (difficultySteps === 7) {
      coreTraders[0].requires = ['sea_kelp'];
      coreTraders[0].reqType = 'OR';
      coreTraders[0].reward = mid1;

      coreTraders[1].requires = [mid1];
      coreTraders[1].reqType = 'OR';
      coreTraders[1].reward = r1;

      coreTraders[2].requires = ['starfish'];
      coreTraders[2].reqType = 'OR';
      coreTraders[2].reward = mid2;

      coreTraders[3].requires = [mid2];
      coreTraders[3].reqType = 'OR';
      coreTraders[3].reward = r2;

      coreTraders[4].requires = ['doubloon'];
      coreTraders[4].reqType = 'OR';
      coreTraders[4].reward = 'anchor_key';

      coreTraders[5].requires = ['spyglass'];
      coreTraders[5].reqType = 'OR';
      coreTraders[5].reward = 'compass';

      witchReqs = [r1, r2];
    } else {
      startItems.push('shell');
      coreTraders[0].requires = ['sea_kelp'];
      coreTraders[0].reqType = 'OR';
      coreTraders[0].reward = mid1;

      coreTraders[1].requires = [mid1];
      coreTraders[1].reqType = 'OR';
      coreTraders[1].reward = mid2;

      coreTraders[2].requires = [mid2];
      coreTraders[2].reqType = 'OR';
      coreTraders[2].reward = r1;

      coreTraders[3].requires = ['starfish'];
      coreTraders[3].reqType = 'OR';
      coreTraders[3].reward = r2;

      coreTraders[4].requires = ['shell'];
      coreTraders[4].reqType = 'OR';
      coreTraders[4].reward = r3;

      coreTraders[5].requires = ['doubloon'];
      coreTraders[5].reqType = 'OR';
      coreTraders[5].reward = 'anchor_key';

      coreTraders[6].requires = ['spyglass'];
      coreTraders[6].reqType = 'OR';
      coreTraders[6].reward = 'compass';

      witchReqs = [r1, r2, r3];
    }

    const activeTraders: PuzzleEntity[] = coreTraders.slice(0, neededCore);
    const remainingDecoys = coreTraders.slice(neededCore);

    // Ensure all remaining Giant Clams (plus optional misdirection) appear cleanly
    const orderedDecoys = [
      ...remainingDecoys.filter((t) => t.id.startsWith('clam')),
      ...remainingDecoys.filter((t) => !t.id.startsWith('clam'))
    ];
    const unusedClams = orderedDecoys.filter((t) => t.id.startsWith('clam')).length;
    const decoyCount = Math.max(
      unusedClams,
      Math.min(orderedDecoys.length, clampedClams + (difficultySteps >= 7 ? 2 : 1))
    );
    const decoyInputs = shuffle([...DECOY_INPUT_POOL], rng);

    for (let i = 0; i < decoyCount; i++) {
      const decoy = orderedDecoys[i];
      const req = decoyInputs[i % decoyInputs.length];
      decoy.requires = [req];
      decoy.reqType = 'OR';
      decoy.reward = decoyReward === req ? 'pearl' : decoyReward;
      activeTraders.push(decoy);
    }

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

    const captainsChest: PuzzleEntity = {
      ...chestTpl,
      id: 'captains_chest',
      name: chestTpl.name || "Captain's Treasure",
      emoji: '🧰',
      requires: chestReqs,
      reqType: 'AND',
      reward: null,
      x: layout.goalPos.x,
      y: layout.goalPos.y,
      zone: 5,
      isGatekeeper: false,
      isGoal: true,
      requiresHuman: true
    };

    puzzleEntities.push(seaWitch, ...activeTraders, captainsChest);

    const sanitizedEntities = sanitizePuzzleEntities(puzzleEntities, level.items);
    const solved = solvePuzzle(startItems, sanitizedEntities, 'captains_chest', level);
    if (solved) {
      return {
        startItems,
        puzzleEntities: sanitizedEntities,
        goalEntityId: 'captains_chest',
        solution: solved.path,
        steps: solved.steps,
        geometry: layout.geometry,
        seed: String(effectiveSeed),
        settings: { targetSteps: difficultySteps, numDiggers: clampedClams }
      };
    }
  }

  return null;
}
