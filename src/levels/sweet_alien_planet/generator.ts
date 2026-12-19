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
 * Places all 5 friendly aliens statically on a single screen:
 * - Each of the 4 aliens (`ice_cream_girl`, `common_alien`, `water_alien`, `splitter`)
 *   trades a starting sweet for one of the 4 treats that `spirits_alien` wants.
 * - `spirits_alien` is the final boss / EXIT (rendered as the tall totem-pole alien,
 *   NOT a downward hole exit) and requires all 4 items.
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

  // 4 starter treats -> traded 1-to-1 with the 4 friendly aliens -> 4 treats for spirits_alien
  const [
    startA,
    startB,
    startC,
    startD,
    rewardIceCream,
    rewardCommon,
    rewardWater,
    rewardSplitter
  ] = treats;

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
      requires: [startB],
      reqType: 'OR',
      reward: rewardCommon,
      isGatekeeper: false,
      isGoal: false
    },
    {
      ...byId('water_alien'),
      ...mapNodes[2],
      requires: [startC],
      reqType: 'OR',
      reward: rewardWater,
      isGatekeeper: false,
      isGoal: false
    },
    {
      ...byId('splitter'),
      ...mapNodes[3],
      requires: [startD],
      reqType: 'OR',
      reward: rewardSplitter,
      isGatekeeper: false,
      isGoal: false
    },
    {
      ...byId('spirits_alien'),
      ...mapNodes[4],
      requires: [rewardIceCream, rewardCommon, rewardWater, rewardSplitter],
      reqType: 'AND',
      reward: null,
      isGatekeeper: false,
      isGoal: true,
      isExit: false
    }
  ];

  const startItems = [startA, startB, startC, startD];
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
    generatorVersion: 2
  };
}
