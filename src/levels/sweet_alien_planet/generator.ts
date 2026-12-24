import { createRNG, shuffle, type RNG, type SeedInput } from '../../logic/rng.ts';
import { recordAttempt } from '../../logic/generationDiagnostics.ts';
import type { LevelDefinition, PuzzleData, PuzzleEntity, SolutionStep } from '../../types/index.ts';
import { CONE_SLOTS, coneId, type IceCreamOrder } from './cones.ts';
import { entities, MEADOW } from './data.ts';
import { pickConstraintsForCone, type IceCreamDifficulty } from './iceCreamGenerator.ts';
import { hasValidSolution, type ConeConstraint, type FlavorId } from './iceCreamLogic.ts';
import { sweetAlienPresetFor } from './presets.ts';

const MAX_ORDER_ATTEMPTS = 60;

/**
 * An order that can be filled with `flavors` but not without `needed`, and a cone that fills it. Built from the cone,
 * so there is always one.
 */
function makeOrder(
  flavors: readonly FlavorId[],
  needed: FlavorId | null,
  ruleCount: number,
  difficulty: IceCreamDifficulty,
  rng: RNG
): { order: IceCreamOrder; cone: FlavorId[] } {
  const pick = () => flavors[Math.floor(rng() * flavors.length)];
  const cone: FlavorId[] = Array.from({ length: CONE_SLOTS }, pick);
  if (needed && !cone.includes(needed)) cone[Math.floor(rng() * CONE_SLOTS)] = needed;

  let rules: ConeConstraint[] = [];
  for (let attempt = 0; attempt < MAX_ORDER_ATTEMPTS; attempt++) {
    rules = pickConstraintsForCone({ scoops: cone }, CONE_SLOTS, flavors, ruleCount, difficulty, rng, needed, flavors);
    if (!needed || !hasValidSolution(rules, CONE_SLOTS, flavors.filter(f => f !== needed))) {
      return { order: { slots: CONE_SLOTS, rules }, cone };
    }
  }
  return { order: { slots: CONE_SLOTS, rules: [{ type: 'count_min', flavor: needed!, count: 1 }] }, cone };
}

/**
 * Candy Meadow. Two flavors grow freely; the first two aliens each guard another one. Every order after the first
 * needs the flavor the alien before it was guarding, so the meadow opens up one alien at a time. The Spirits Alien at
 * the exit comes last.
 *
 * Nothing in the level runs out, so the puzzle is built together with its solution instead of being searched for.
 */
export function generateSweetAlienPlanetPuzzle(
  level: LevelDefinition,
  targetSteps?: number,
  _numDiggers?: number,
  seed?: SeedInput
): PuzzleData {
  recordAttempt();
  const rng = createRNG(seed ?? 'sweet-alien-planet');
  const preset = sweetAlienPresetFor(targetSteps);
  const byId = (id: string) => entities.find(e => e.id === id)!;

  const guarded = shuffle(MEADOW.guardedFlavors, rng);
  const openFlavors: FlavorId[] = [...MEADOW.freeFlavors];
  const puzzleEntities: PuzzleEntity[] = [
    { ...byId('ice_cream_girl'), ...MEADOW.girl, role: 'girl', shuffle: { ...preset.shuffle }, isRepeatable: true },
    { ...byId('splitter'), ...MEADOW.trash, role: 'trash', isRepeatable: true }
  ];
  const patch = (flavor: FlavorId, at: { x: number; y: number }, guardedBy?: string): PuzzleEntity => ({
    id: `patch_${flavor}`,
    ...at,
    zone: 1,
    role: 'patch',
    isPreset: flavor,
    isRepeatable: true,
    reward: flavor,
    ...(guardedBy ? { guardedBy } : {})
  });
  MEADOW.freeFlavors.forEach((flavor, i) => puzzleEntities.push(patch(flavor, MEADOW.freePatches[i])));

  const solution: SolutionStep[] = [];
  MEADOW.customers.forEach(({ id, at, patchAt }, i) => {
    const isGoal = i === MEADOW.customers.length - 1;
    const needed = i === 0 ? null : openFlavors.at(-1)!;
    const { order, cone } = makeOrder(openFlavors, needed, preset.rulesPerOrder[i], preset.id, rng);
    puzzleEntities.push({
      ...byId(id), ...at, zone: 1, order: { ...order, ...preset.judging }, reqType: 'OR', isGoal
    });
    if (patchAt) {
      puzzleEntities.push(patch(guarded[i], patchAt, id));
      openFlavors.push(guarded[i]);
    }
    for (const flavor of cone) {
      solution.push({ entityId: `patch_${flavor}` }, { entityId: 'ice_cream_girl', itemId: flavor });
    }
    solution.push({ entityId: id, itemId: coneId(cone) });
  });

  return {
    startItems: [],
    puzzleEntities,
    goalEntityId: MEADOW.customers.at(-1)!.id,
    solution,
    steps: solution.length,
    levelId: level.id,
    seed: seed ?? null,
    generatorVersion: 4
  };
}
