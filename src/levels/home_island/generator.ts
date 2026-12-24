import { solvePuzzle } from '../../logic/solver.ts';
import type { LevelDefinition, PuzzleData, PuzzleEntity } from '../../types/index.ts';
import { CAMP_POS, FORAGE, FORAGE_STOCK, PEOPLE, WORLD_HEIGHT, WORLD_WIDTH, spot, type ForageKind } from './data.ts';

/** Who wants what, and what they give for it. Start with nothing, pay the troll, then light the mine for the dwarf. */
const TRADES: Record<keyof typeof PEOPLE, { wants: string[]; gives: string | null }> = {
  farmer: { wants: ['flower'], gives: 'egg' },
  baker: { wants: ['apple', 'egg'], gives: 'bread' },
  fisherman: { wants: ['bread'], gives: 'cheese' },
  carpenter: { wants: ['fish', 'apple'], gives: 'gold' },
  troll: { wants: ['cheese', 'fish'], gives: null },
  wizard: { wants: ['flower', 'mushroom'], gives: 'lantern' },
  miner: { wants: ['lantern', 'gold'], gives: null },
  // Two who only pass the time: what they give is never needed
  knight: { wants: ['apple'], gives: 'honey' },
  nomad: { wants: ['honey'], gives: 'flower' }
};

const FORAGE_LOOK: Record<ForageKind, { name: string; emoji: string }> = {
  apple: { name: 'Apple Tree', emoji: '🍎' },
  flower: { name: 'Wildflowers', emoji: '🌸' },
  fish: { name: 'Fishing Spot', emoji: '🐟' },
  mushroom: { name: 'Mushrooms', emoji: '🍄' }
};

export function generateHomeIslandPuzzle(
  level: LevelDefinition,
  _targetSteps?: unknown,
  _numDiggers?: unknown,
  seed: string | number | null = null
): PuzzleData | null {
  const people = Object.entries(PEOPLE).map(([id, { zone, at }]): PuzzleEntity => {
    const template = level.entities.find(e => e.id === id)!;
    const { wants, gives } = TRADES[id as keyof typeof PEOPLE];
    return {
      id,
      name: template.name,
      emoji: template.emoji,
      ...spot(at),
      zone,
      requires: [...wants],
      reqType: 'AND',
      reward: gives,
      isGatekeeper: id === 'troll',
      ...(id === 'troll' ? { unlocksZones: [2] } : {}),
      isGoal: id === 'miner'
    };
  });
  const forage = FORAGE.map(({ kind, zone, at }, i): PuzzleEntity => ({
    id: `forage_${kind}_${i}`,
    ...FORAGE_LOOK[kind],
    ...spot(at),
    zone,
    requires: [],
    reqType: 'AND',
    reward: kind,
    isPreset: true,
    isRepeatable: true,
    isGatekeeper: false,
    isGoal: false,
    ...FORAGE_STOCK[kind]
  }));
  const puzzleEntities = [...forage, ...people];
  const solved = solvePuzzle([], puzzleEntities, 'miner', level);
  if (!solved) return null;
  return {
    startItems: [],
    puzzleEntities,
    goalEntityId: 'miner',
    solution: solved.path,
    steps: solved.steps,
    levelId: level.id,
    seed: seed ?? 'home_island',
    geometry: { worldWidth: WORLD_WIDTH, worldHeight: WORLD_HEIGHT, campPos: { ...CAMP_POS } }
  };
}
