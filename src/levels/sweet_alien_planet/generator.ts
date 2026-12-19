import { createRNG, shuffle, type SeedInput } from '../../logic/rng.ts';
import { solvePuzzle } from '../../logic/solver.ts';
import type {
  LevelDefinition,
  PuzzleData,
  PuzzleEntity
} from '../../types/index.ts';
import { entities, mapNodes } from './data.ts';

/**
 * First-pass deterministic puzzle generator for Sweet Alien Planet.
 * Places all 5 friendly aliens statically on a single screen with a cozy,
 * guaranteed-solvable sweet-treat trading chain ending at `spirits_alien`.
 */
export function generateSweetAlienPlanetPuzzle(
  level: LevelDefinition,
  _targetSteps?: number,
  _numDiggers?: number,
  seed?: SeedInput
): PuzzleData {
  const rng = createRNG(seed ?? 'sweet-alien-planet');

  const treats = shuffle(
    ['cherries', 'strawberry', 'candy', 'lollipop', 'chocolate', 'ice_cream', 'cupcake', 'cookie', 'donut'],
    rng
  );

  // Pick 6 distinct sweet treats for a clean linear/friendly chain:
  // start with treats[0] & treats[1] -> trade through aliens -> finish at spirits_alien
  const [startA, startB, rewardIceCream, rewardCommon, rewardWater, rewardSplitter] = treats;

  const byId = (id: string) => entities.find((e) => e.id === id)!;

  const puzzleEntities: PuzzleEntity[] = [
    {
      ...byId('ice_cream_girl'),
      ...mapNodes[0],
      requires: [startA],
      reqType: 'OR',
      reward: rewardIceCream,
      isGatekeeper: false,
      isGoal: false
    },
    {
      ...byId('common_alien'),
      ...mapNodes[1],
      requires: [rewardIceCream],
      reqType: 'OR',
      reward: rewardCommon,
      isGatekeeper: false,
      isGoal: false
    },
    {
      ...byId('water_alien'),
      ...mapNodes[2],
      requires: [startB],
      reqType: 'OR',
      reward: rewardWater,
      isGatekeeper: false,
      isGoal: false
    },
    {
      ...byId('splitter'),
      ...mapNodes[3],
      requires: [rewardWater],
      reqType: 'OR',
      reward: rewardSplitter,
      isGatekeeper: false,
      isGoal: false
    },
    {
      ...byId('spirits_alien'),
      ...mapNodes[4],
      requires: [rewardCommon, rewardSplitter],
      reqType: 'AND',
      reward: null,
      isGatekeeper: false,
      isGoal: true,
      isExit: true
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
    generatorVersion: 1
  };
}
