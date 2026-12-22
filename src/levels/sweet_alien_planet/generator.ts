import { createRNG, shuffle, type SeedInput } from '../../logic/rng.ts';
import { recordAttempt } from '../../logic/generationDiagnostics.ts';
import { solvePuzzle } from '../../logic/solver.ts';
import type {
  LevelDefinition,
  PuzzleData,
  PuzzleEntity
} from '../../types/index.ts';
import { entities, mapNodes } from './data.ts';

/**
 * Deterministic puzzle generator for Sweet Alien Planet.
 * Multi-item trading chain:
 * - Player starts with just 2 sweet treats (`startA`, `startB`).
 * - `ice_cream_girl` trades `startA` -> 2x `treat1` (`rewardCount: 2`).
 * - `water_alien` trades `startB` -> 2x `treat2` (`rewardCount: 2`).
 * - `common_alien` trades 1x `treat1` -> 2x `treat3` (`rewardCount: 2`), leaving 1x `treat1`.
 * - `splitter` trades 1x `treat2` -> 2x `treat4` (`rewardCount: 2`), leaving 1x `treat2`.
 * - `spirits_alien` is the final boss (not a downward hole exit) and requires all 4 treats:
 *   `treat1`, `treat2`, `treat3`, and `treat4`.
 */
export function generateSweetAlienPlanetPuzzle(
  level: LevelDefinition,
  _targetSteps?: number,
  _numDiggers?: number,
  seed?: SeedInput
): PuzzleData {
  recordAttempt();
  const rng = createRNG(seed ?? 'sweet-alien-planet');

  const treats = shuffle(
    ['cherries', 'strawberry', 'candy', 'lollipop', 'chocolate', 'ice_cream', 'cupcake', 'cookie', 'donut'],
    rng
  );

  const [startA, startB, treat1, treat2, treat3, treat4] = treats;
  const byId = (id: string) => entities.find((e) => e.id === id)!;

  const puzzleEntities: PuzzleEntity[] = [
    {
      ...byId('ice_cream_girl'),
      ...mapNodes[0],
      requires: [startA],
      reqType: 'OR',
      reward: treat1,
      rewardCount: 2,
      isGatekeeper: false,
      isGoal: false
    },
    {
      ...byId('common_alien'),
      ...mapNodes[1],
      requires: [treat1],
      reqType: 'OR',
      reward: treat3,
      rewardCount: 2,
      isGatekeeper: false,
      isGoal: false
    },
    {
      ...byId('water_alien'),
      ...mapNodes[2],
      requires: [startB],
      reqType: 'OR',
      reward: treat2,
      rewardCount: 2,
      isGatekeeper: false,
      isGoal: false
    },
    {
      ...byId('splitter'),
      ...mapNodes[3],
      requires: [treat2],
      reqType: 'OR',
      reward: treat4,
      rewardCount: 2,
      isGatekeeper: false,
      isGoal: false
    },
    {
      ...byId('spirits_alien'),
      ...mapNodes[4],
      requires: [treat1, treat2, treat3, treat4],
      reqType: 'AND',
      reward: null,
      isGatekeeper: false,
      isGoal: true,
      isExit: false
    }
  ];

  const startItems = [startA, startB];
  const goalEntityId = 'spirits_alien';

  const solved = solvePuzzle(startItems, puzzleEntities, goalEntityId, level);
  const solution = solved?.path ?? [];

  return {
    startItems,
    puzzleEntities,
    goalEntityId,
    solution,
    steps: solution.length,
    levelId: level.id,
    seed: seed ?? null,
    generatorVersion: 3
  };
}
