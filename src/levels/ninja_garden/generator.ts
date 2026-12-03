import { createRNG, shuffle } from '../../logic/rng.ts';
import type { SeedInput } from '../../logic/rng.ts';
import { sanitizePuzzleEntities } from '../../logic/rules.ts';
import { solvePuzzle } from '../../logic/solver.ts';
import type {
  LevelDefinition,
  PuzzleData,
  PuzzleEntityArray
} from '../../types/index.ts';
import { HIDING_SPOTS, ZEN_CAIRN_POS, type HidingMethod, type HidingSpotSpec } from './data.ts';
import { resolveNinjaGardenSettings } from './presets.ts';

/**
 * Procedural generator for Ninja Stone Garden (`ninja_garden`):
 * - Spawns `3` (Easy), `5` (Normal), or `7` (Hard) hidden ninjas across 6 distinct hiding methods
 *   (`edge_peek`, `top_peek`, `canopy_perch`, `statue_mimic`, `pond_reed`, `ground_shadow`).
 * - Guarantees variety: pulls at least one spot per distinct method before repeating methods.
 * - Each ninja gives `1` `stone_token` (`Balancing Stone`) upon being spotted & revealed.
 * - The goal `zen_cairn` requires balancing all `N` stone tokens (`maxPhases: N`).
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

  const otherMethods = shuffle<HidingMethod>(
    ['edge_peek', 'top_peek', 'canopy_perch', 'statue_mimic', 'pond_reed'],
    rng
  );
  const methodOrder: HidingMethod[] = ['ground_shadow', ...otherMethods];
  const spotsByMethod = new Map<HidingMethod, HidingSpotSpec[]>();
  for (const method of methodOrder) {
    spotsByMethod.set(method, shuffle(HIDING_SPOTS.filter(s => s.method === method), rng));
  }

  const chosenSpots: HidingSpotSpec[] = [];
  const chosenIds = new Set<string>();

  for (const method of methodOrder) {
    if (chosenSpots.length >= settings.ninjaCount) break;
    const candidate = spotsByMethod.get(method)?.shift();
    if (candidate && !chosenIds.has(candidate.id)) {
      chosenSpots.push(candidate);
      chosenIds.add(candidate.id);
    }
  }

  for (const s of shuffle([...HIDING_SPOTS], rng)) {
    if (chosenSpots.length >= settings.ninjaCount) break;
    if (!chosenIds.has(s.id)) {
      chosenSpots.push(s);
      chosenIds.add(s.id);
    }
  }

  const orderedSpots = shuffle(chosenSpots, rng);
  const puzzleEntities: PuzzleEntityArray = orderedSpots.map((spot, idx) => ({
    id: `ninja_${idx + 1}`,
    name: 'Shadow Ninja',
    emoji: '🥷',
    spriteId: 'ninja_revealed',
    requires: [],
    reqType: 'AND',
    reward: 'stone_token',
    rewardCount: 1,
    x: spot.x,
    y: spot.y,
    zone: 1,
    isGatekeeper: false,
    hidingSpotId: spot.id,
    hidingKind: spot.kind,
    hidingMethod: spot.method,
    honorIndex: idx
  }));

  puzzleEntities.push({
    id: 'zen_cairn',
    name: 'Zen Balance Cairn',
    emoji: '🪨',
    spriteId: 'zen_cairn',
    requires: ['stone_token'],
    reqType: 'AND',
    maxPhases: settings.ninjaCount,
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
