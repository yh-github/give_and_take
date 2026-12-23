/**
 * Level Checker sweep: generates one level × preset over many seeds and collects what the generator reports
 * (`GenerationDiagnostics`) and which design constraints (`src/logic/constraints.ts`) the puzzles violate.
 */
import LEVEL_REGISTRY from '../../src/levels/logicRegistry.ts';
import {
  checkConstraints,
  getExemptionReason,
  LEVEL_CONSTRAINTS,
  type ConstraintId,
  type ConstraintViolation,
  type GenerationRequest
} from '../../src/logic/constraints.ts';
import { measureDifficulty, type DifficultyMetrics } from '../../src/logic/difficultyMetrics.ts';
import { collectGenerationDiagnostics } from '../../src/logic/generationDiagnostics.ts';
import { generateLevelPuzzle } from '../../src/logic/generator.ts';
import type { GenerationDiagnostics, LevelDefinition, PuzzleData } from '../../src/types/index.ts';
import type { PresetCall } from './presets.ts';

export interface ConstraintTally {
  /** Seeds whose first generated puzzle (before wrapper repairs and retries) violates the constraint. */
  firstPassSeeds: number;
  /** Seeds whose shipped puzzle violates it. */
  finalSeeds: number;
  /** One example from a shipped puzzle. */
  example: string | null;
}

/** The same map coordinates violating a constraint on several seeds. */
export interface CoordinateGroup {
  constraint: ConstraintId;
  coordinates: string;
  seeds: number;
  /** Seeds where the shipped puzzle still has it. */
  finalSeeds: number;
  example: string;
}

export interface SweepRow {
  levelId: string;
  call: PresetCall;
  seeds: number;
  nulls: number;
  /** Error messages of seeds where generation threw (for example a failed engine replay). */
  failures: string[];
  steps: number[];
  generation: GenerationDiagnostics[];
  ms: number[];
  constraints: Map<ConstraintId, ConstraintTally>;
  exemptions: Map<ConstraintId, string>;
  coordinateGroups: CoordinateGroup[];
  /** Measured on the first `difficultySeeds` seeds only. */
  difficulty: DifficultyMetrics[];
  /** The shipped puzzles, for tests that check more than the constraints. */
  puzzles: PuzzleData[];
}

/** Repairs edit entities in place, so the first puzzle is copied before the wrapper touches it. */
function copyPuzzle(puzzle: PuzzleData): PuzzleData {
  const { boatOfferedItem, boatOfferedItems, boatTradeMap } = puzzle.puzzleEntities;
  const puzzleEntities = Object.assign(
    puzzle.puzzleEntities.map(e => ({ ...e })),
    { boatOfferedItem, boatOfferedItems, boatTradeMap }
  );
  return { ...puzzle, puzzleEntities };
}

const coordinatesOf = (violation: ConstraintViolation): string =>
  violation.points.map(p => `(${Number(p.x.toFixed(1))},${Number(p.y.toFixed(1))})`).join(' ↔ ');

/** Counts, per constraint and coordinates, the seeds they were violated on. */
export function groupByCoordinates(
  perSeed: ReadonlyArray<{
    first: ReadonlyMap<ConstraintId, ConstraintViolation[]>;
    final: ReadonlyMap<ConstraintId, ConstraintViolation[]>;
  }>
): CoordinateGroup[] {
  const groups = new Map<string, CoordinateGroup>();
  for (const { first, final } of perSeed) {
    const seen = new Set<string>();
    const seenFinal = new Set<string>();
    const visit = (violations: ReadonlyMap<ConstraintId, ConstraintViolation[]>, isFinal: boolean) => {
      for (const [constraint, list] of violations) {
        for (const violation of list) {
          const coordinates = coordinatesOf(violation);
          if (!coordinates) continue;
          const key = `${constraint}|${coordinates}`;
          const group = groups.get(key)
            ?? { constraint, coordinates, seeds: 0, finalSeeds: 0, example: violation.message };
          groups.set(key, group);
          if (!seen.has(key)) group.seeds++;
          seen.add(key);
          if (isFinal && !seenFinal.has(key)) {
            group.finalSeeds++;
            seenFinal.add(key);
          }
        }
      }
    };
    visit(first, false);
    visit(final, true);
  }
  return [...groups.values()].sort((a, b) => b.seeds - a.seeds);
}

const RECURRING_MIN_SEEDS = 2;
const RECURRING_MIN_SHARE = 0.1;

/** §5.1 rule 4: a violation that recurs at the same coordinates is a map-data contradiction, not bad luck. */
export const isMapDataContradiction = (group: CoordinateGroup, seeds: number): boolean =>
  group.seeds >= RECURRING_MIN_SEEDS && group.seeds / seeds >= RECURRING_MIN_SHARE;

/**
 * Levels the difficulty metrics say nothing about. They search the trades for dead ends, and on Sweet Alien Planet
 * nothing runs out and the scoops come from a mini-game: the difficulty is in the shuffle and the orders (`presets.ts`).
 */
const WITHOUT_DIFFICULTY_METRICS: ReadonlySet<string> = new Set(['sweet_alien_planet']);

/** `difficultySeeds`: how many of the seeds to measure difficulty on (slow: up to 2 s per puzzle in the caves). */
export function sweepPreset(levelId: string, call: PresetCall, seeds: number, difficultySeeds = 0): SweepRow {
  const base = LEVEL_REGISTRY[levelId];
  const { presetId, targetSteps, numDiggers, settings } = call;
  const request: GenerationRequest = { targetSteps, numDiggers, settings };

  let firstPass: PuzzleData | null = null;
  const level: LevelDefinition = {
    ...base,
    generatePuzzle: base.generatePuzzle && ((...args) => {
      const puzzle = base.generatePuzzle!(...args);
      if (!firstPass && puzzle?.puzzleEntities) firstPass = copyPuzzle(puzzle);
      return puzzle;
    })
  };

  const row: SweepRow = {
    levelId, call, seeds, nulls: 0, failures: [], steps: [], generation: [], ms: [],
    constraints: new Map(), exemptions: new Map(), coordinateGroups: [], difficulty: [], puzzles: []
  };
  for (const constraint of LEVEL_CONSTRAINTS) {
    const reason = getExemptionReason(constraint, base, request);
    if (reason) row.exemptions.set(constraint.id, reason);
    else row.constraints.set(constraint.id, { firstPassSeeds: 0, finalSeeds: 0, example: null });
  }

  const perSeed: Parameters<typeof groupByCoordinates>[0][number][] = [];
  for (let k = 0; k < seeds; k++) {
    firstPass = null;
    const seed = `level-check-${levelId}-${presetId}-${k}`;
    const t0 = performance.now();
    let puzzle: PuzzleData | null;
    try {
      const run = collectGenerationDiagnostics(() =>
        generateLevelPuzzle(level, targetSteps, numDiggers, seed, settings)
      );
      row.ms.push(performance.now() - t0);
      row.generation.push(run.generation);
      puzzle = run.result;
    } catch (err: unknown) {
      row.failures.push(`${seed}: ${err instanceof Error ? err.message : String(err)}`);
      continue;
    }
    if (!puzzle) {
      row.nulls++;
      continue;
    }
    row.puzzles.push(puzzle);
    row.steps.push(puzzle.steps ?? puzzle.solution.length);
    if (k < difficultySeeds && !WITHOUT_DIFFICULTY_METRICS.has(levelId)) row.difficulty.push(measureDifficulty(puzzle, base));

    const final = checkConstraints(puzzle, base, request);
    const first = firstPass ? checkConstraints(firstPass, base, request) : final;
    perSeed.push({ first, final });
    for (const [id, tally] of row.constraints) {
      const remaining = final.get(id) ?? [];
      if (first.get(id)?.length) tally.firstPassSeeds++;
      if (remaining.length) {
        tally.finalSeeds++;
        tally.example ??= remaining[0].message;
      }
    }
  }
  row.coordinateGroups = groupByCoordinates(perSeed);
  return row;
}
