import { createRNG, shuffle } from '../../logic/rng.ts';
import type { SeedInput } from '../../logic/rng.ts';
import { sanitizePuzzleEntities } from '../../logic/rules.ts';
import { solvePuzzle } from '../../logic/solver.ts';
import type {
  LevelDefinition,
  PuzzleData,
  PuzzleEntityArray
} from '../../types/index.ts';
import { HIDING_SPOTS, ZEN_CAIRN_POS } from './data.ts';
import { resolveNinjaGardenSettings } from './presets.ts';

/**
 * Procedural generator for Ninja Stone Garden (`ninja_garden`):
 * - Spawns `3` (Easy), `5` (Normal), or `7` (Hard) hidden ninjas across a rich pool of 16
 *   2.5D behind-prop & cast-shadow hiding spots (guaranteeing a mix of both hiding methods).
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

  const behindPool = shuffle(HIDING_SPOTS.filter(s => s.kind === 'behind'), rng);
  const shadowPool = shuffle(HIDING_SPOTS.filter(s => s.kind === 'shadow'), rng);

  const desiredShadow = Math.max(1, Math.floor(settings.ninjaCount / 2));
  const desiredBehind = settings.ninjaCount - desiredShadow;

  const chosenSpots = [
    ...shadowPool.slice(0, desiredShadow),
    ...behindPool.slice(0, desiredBehind)
  ];

  // Fallback fill if needed
  const chosenIds = new Set(chosenSpots.map(s => s.id));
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
