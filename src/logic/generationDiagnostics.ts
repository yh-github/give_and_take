/**
 * How much work a puzzle took to generate: `puzzle.diagnostics.generation` (docs/HEADLESS_ENGINE_PLAN.md §5.5).
 *
 * Generation is synchronous, so the solver, the repairs and the generators report to one ambient collector
 * instead of passing a counter through every call. Outside a generation the `record*` calls do nothing.
 * Every number is deterministic for a seed (no timings), so equal seeds still give equal puzzles.
 */
import type { GenerationDiagnostics, PuzzleData } from '../types/index.ts';

/** Deterministic, RNG-free fixes that make a candidate satisfy its constraints without regenerating it. */
export type RepairId =
  | 'pickup_swap'
  | 'trade_role_swap'
  | 'trader_place_swap'
  | 'mound_relocation'
  | 'trade_requirement_replaced';

let active: GenerationDiagnostics | null = null;

const emptyDiagnostics = (): GenerationDiagnostics => ({
  attempts: 0,
  solverCalls: 0,
  rejectedSolves: 0,
  wrapperRetries: 0,
  repairs: []
});

const snapshot = (d: GenerationDiagnostics): GenerationDiagnostics => ({
  ...d,
  repairs: d.repairs.map(r => ({ ...r }))
});

/** A level generator started building a candidate (one turn of its internal retry loop). */
export function recordAttempt(): void {
  if (active) active.attempts++;
}

/** The solver was asked to confirm a candidate (or a variant of it). Difficulty probes are not counted. */
export function recordSolve(solved: boolean): void {
  if (!active) return;
  active.solverCalls++;
  if (!solved) active.rejectedSolves++;
}

/** `generateLevelPuzzle` threw a finished puzzle away and asked the level for another one. */
export function recordWrapperRetry(): void {
  if (active) active.wrapperRetries++;
}

export function recordRepair(id: RepairId): void {
  if (!active) return;
  const entry = active.repairs.find(r => r.id === id);
  if (entry) entry.count++;
  else active.repairs.push({ id, count: 1 });
}

/**
 * Runs a generator and attaches what it recorded to the puzzle. A nested call (a level generator inside
 * `generateLevelPuzzle`) adds to the outer collector, and the outer call has the last word.
 */
export function withGenerationDiagnostics<P extends PuzzleData | null>(generate: () => P): P {
  const outer = active;
  const collector = outer ?? emptyDiagnostics();
  active = collector;
  try {
    const puzzle = generate();
    if (puzzle) puzzle.diagnostics = { ...puzzle.diagnostics, generation: snapshot(collector) };
    return puzzle;
  } finally {
    active = outer;
  }
}

/** Like `withGenerationDiagnostics`, but returns the numbers, so they are available for a `null` puzzle too. */
export function collectGenerationDiagnostics<T>(run: () => T): { result: T; generation: GenerationDiagnostics } {
  const outer = active;
  const collector = emptyDiagnostics();
  active = collector;
  try {
    const result = run();
    return { result, generation: snapshot(collector) };
  } finally {
    active = outer;
  }
}
