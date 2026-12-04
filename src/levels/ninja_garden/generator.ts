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
  GARDEN_SCREENS,
  HIDING_SPOTS,
  ZEN_CAIRN_POS,
  getNinjaGardenObstacleSegments,
  type HidingMethod,
  type HidingSpotSpec,
  type NinjaTerraceId
} from './data.ts';
import { computeBrazierLightPolygons, isPointInBrazierLight } from './logic.ts';
import { resolveNinjaGardenSettings } from './presets.ts';

/**
 * Procedural generator for Ninja Stone Garden (`ninja_garden`):
 * - Spawns `3` (Easy), `5` (Normal), or `7` (Hard) hidden ninjas distributed across all
 *   3 ascending terraces and 6 distinct hiding methods (`edge_peek`, `top_peek`, `canopy_perch`,
 *   `statue_mimic`, `pond_reed`, `ground_shadow`).
 * - Initial `ground_shadow` ninjas prefer unlit moon-shadows so turning Tōrō lanterns ON flushes them!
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

  const defaultSegments = getNinjaGardenObstacleSegments(GARDEN_SCREENS);
  const defaultLitPolys = computeBrazierLightPolygons(DEFAULT_LIT_BRAZIERS, defaultSegments, GARDEN_SCREENS);

  const otherMethods = shuffle<HidingMethod>(
    ['edge_peek', 'top_peek', 'canopy_perch', 'statue_mimic', 'pond_reed'],
    rng
  );
  const methodOrder: HidingMethod[] = ['ground_shadow', ...otherMethods];
  const terraceCycle: NinjaTerraceId[] = shuffle<NinjaTerraceId>([1, 2, 3], rng);

  const spotsByMethod = new Map<HidingMethod, HidingSpotSpec[]>();
  for (const method of methodOrder) {
    const candidates = HIDING_SPOTS.filter(s => {
      if (s.method !== method) return false;
      if (method === 'ground_shadow' && isPointInBrazierLight(s, defaultLitPolys, GARDEN_SCREENS)) {
        return false;
      }
      return true;
    });
    spotsByMethod.set(
      method,
      shuffle(candidates.length > 0 ? candidates : HIDING_SPOTS.filter(s => s.method === method), rng)
    );
  }

  const chosenSpots: HidingSpotSpec[] = [];
  const chosenIds = new Set<string>();
  const terraceCounts: Record<NinjaTerraceId, number> = { 1: 0, 2: 0, 3: 0 };

  const pickBestForMethod = (list: HidingSpotSpec[]): HidingSpotSpec | undefined => {
    // Prefer least-populated terrace so all 3 screens have ninjas
    const sorted = [...list].sort((a, b) => terraceCounts[a.terrace] - terraceCounts[b.terrace]);
    const pick = sorted.find(s => !chosenIds.has(s.id));
    if (pick) {
      const idx = list.findIndex(item => item.id === pick.id);
      if (idx >= 0) list.splice(idx, 1);
    }
    return pick;
  };

  for (const method of methodOrder) {
    if (chosenSpots.length >= settings.ninjaCount) break;
    const list = spotsByMethod.get(method) || [];
    const candidate = pickBestForMethod(list);
    if (candidate) {
      chosenSpots.push(candidate);
      chosenIds.add(candidate.id);
      terraceCounts[candidate.terrace] += 1;
    }
  }

  const remainingPool = shuffle([...HIDING_SPOTS], rng).filter(
    s => !(s.kind === 'shadow' && isPointInBrazierLight(s, defaultLitPolys, GARDEN_SCREENS))
  );
  for (let i = 0; chosenSpots.length < settings.ninjaCount && i < 30; i++) {
    const targetTerrace = terraceCycle[i % terraceCycle.length];
    const candidate =
      remainingPool.find(s => !chosenIds.has(s.id) && s.terrace === targetTerrace) ||
      remainingPool.find(s => !chosenIds.has(s.id)) ||
      HIDING_SPOTS.find(s => !chosenIds.has(s.id));
    if (!candidate) break;
    chosenSpots.push(candidate);
    chosenIds.add(candidate.id);
    terraceCounts[candidate.terrace] += 1;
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
