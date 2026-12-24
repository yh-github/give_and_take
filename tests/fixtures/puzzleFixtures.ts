import deepCaveFixture from './puzzles/deep_cave.json';
import homeVillageFixture from './puzzles/home_village.json';
import ninjaGardenFixture from './puzzles/ninja_garden.json';
import homeIslandFixture from './puzzles/home_island.json';
import riverRideFixture from './puzzles/river_ride.json';
import shipwreckFixture from './puzzles/shipwreck.json';
import shipwreckV2Fixture from './puzzles/shipwreck_v2.json';
import sweetAlienPlanetFixture from './puzzles/sweet_alien_planet.json';
import undergroundFixture from './puzzles/underground.json';
import underwaterFixture from './puzzles/underwater.json';
import waterfallCoveFixture from './puzzles/waterfall_cove.json';
import LEVEL_LOGIC_REGISTRY from '../../src/levels/logicRegistry.ts';
import { createSavePayload } from '../../src/logic/saveState.ts';
import type { CreateSavePayloadInput, PuzzleData, SavePayload } from '../../src/types/index.ts';

export type FrozenPuzzleLevelId =
  | 'home_village'
  | 'home_island'
  | 'river_ride'
  | 'underground'
  | 'underwater'
  | 'deep_cave'
  | 'shipwreck'
  | 'ninja_garden'
  | 'waterfall_cove'
  | 'shipwreck_v2'
  | 'sweet_alien_planet';

interface FrozenPuzzleFixture {
  fixtureVersion: number;
  levelId: FrozenPuzzleLevelId;
  targetSteps: number;
  numDiggers: number;
  seed: string;
  puzzle: PuzzleData;
}

const FIXTURES: Record<FrozenPuzzleLevelId, FrozenPuzzleFixture> = {
  home_village: homeVillageFixture as unknown as FrozenPuzzleFixture,
  home_island: homeIslandFixture as unknown as FrozenPuzzleFixture,
  river_ride: riverRideFixture as unknown as FrozenPuzzleFixture,
  underground: undergroundFixture as unknown as FrozenPuzzleFixture,
  underwater: underwaterFixture as unknown as FrozenPuzzleFixture,
  deep_cave: deepCaveFixture as unknown as FrozenPuzzleFixture,
  shipwreck: shipwreckFixture as unknown as FrozenPuzzleFixture,
  ninja_garden: ninjaGardenFixture as unknown as FrozenPuzzleFixture,
  waterfall_cove: waterfallCoveFixture as unknown as FrozenPuzzleFixture,
  shipwreck_v2: shipwreckV2Fixture as unknown as FrozenPuzzleFixture,
  sweet_alien_planet: sweetAlienPlanetFixture as unknown as FrozenPuzzleFixture
};

/**
 * Returns a fresh clone of the frozen golden puzzle JSON for `levelId` (0 ms generation).
 * Write a fixture via `npm run update-fixtures -- <level id>`.
 */
export function loadFrozenPuzzle(levelId: FrozenPuzzleLevelId): PuzzleData {
  const entry = FIXTURES[levelId];
  if (!entry) {
    throw new Error(
      `No frozen puzzle fixture for level "${levelId}": add it to scripts/update_test_fixtures.mjs, ` +
      `run "npm run update-fixtures -- ${levelId}", and register the JSON in tests/fixtures/puzzleFixtures.ts`
    );
  }
  return structuredClone(entry.puzzle);
}

/**
 * Wraps a frozen golden puzzle fixture in a valid `SavePayload` ready for `savedState`
 * or `<App initialSavedState={...} />`.
 */
export function makeFrozenSavePayload(
  levelId: FrozenPuzzleLevelId,
  overrides: Partial<CreateSavePayloadInput> = {}
): SavePayload {
  const entry = FIXTURES[levelId];
  const puzzle = overrides.puzzle ?? loadFrozenPuzzle(levelId);
  if (overrides.settings && !overrides.puzzle) {
    puzzle.settings = { ...overrides.settings };
  }
  const level = LEVEL_LOGIC_REGISTRY[levelId];
  const campPos = puzzle.geometry?.campPos || level?.campPos || { x: 50, y: 10 };

  return createSavePayload({
    levelId,
    targetSteps: overrides.targetSteps ?? entry.targetSteps,
    numDiggers: overrides.numDiggers ?? entry.numDiggers,
    puzzle,
    inventory: overrides.inventory ?? [...(puzzle.startItems || [])],
    pathHistory: overrides.pathHistory ?? [{ x: campPos.x, y: campPos.y, zone: 1 }],
    settings: overrides.settings ?? puzzle.settings ?? null,
    ...overrides
  });
}

/**
 * Builds a minimal valid 2-entity puzzle in 0 ms for isolated unit tests that don't
 * depend on any procedural generator output.
 */
export function makeMinimalPuzzle(overrides: Partial<PuzzleData> = {}): PuzzleData {
  return {
    startItems: ['pickaxe'],
    puzzleEntities: [
      {
        id: 'minimal_rock',
        name: 'Rock',
        emoji: '🪨',
        requires: ['pickaxe'],
        reqType: 'AND',
        reward: null,
        zone: 1,
        unlocksZones: [2],
        isGatekeeper: true,
        gateType: 'rock',
        x: 50,
        y: 40
      },
      {
        id: 'minimal_goal',
        name: 'Treasure',
        emoji: '💎',
        requires: [],
        reqType: 'AND',
        reward: null,
        zone: 2,
        isPreset: 'treasure',
        isGoal: true,
        x: 50,
        y: 70
      }
    ],
    goalEntityId: 'minimal_goal',
    solution: [
      { entityId: 'minimal_rock', usedItems: ['pickaxe'], reqType: 'AND' },
      { entityId: 'minimal_goal', usedItems: [], reqType: 'AND' }
    ],
    steps: 2,
    ...overrides
  };
}
