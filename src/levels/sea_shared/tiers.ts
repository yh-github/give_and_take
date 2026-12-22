/**
 * Difficulty tiers of the sea levels (docs/HEADLESS_ENGINE_PLAN.md §6). Each level has one table (`tiers.ts` next to
 * its generator) that says what a tier consists of. Expert is the play-tested anchor; the other tiers are Expert
 * minus features. The generators only read the table: a new trap or puzzle shape is a new row, not a new branch.
 */
import { createRNG, type SeedInput } from '../../logic/rng.ts';

/** One trader's deal. `Role` names an item by its part in the puzzle; the generator deals the actual items. */
export interface TradeSpec<Role extends string> {
  /** With several items, all of them are needed. */
  wants: readonly Role[];
  gives: Role;
  /** How many the trader gives (default 1). */
  count?: number;
}

/**
 * Picks one of a tier's puzzle shapes by seed. It has its own random numbers, so the rest of the puzzle (places,
 * items) does not depend on how many shapes a tier has, and a tier with one shape never changes.
 */
export function pickShape<T>(shapes: readonly T[], seed: SeedInput): T {
  const rng = createRNG(seed === null || seed === undefined ? null : `${seed}|shape`);
  return shapes[Math.floor(rng() * shapes.length)];
}

/** Giant clams on a wreck: half the clam setting (0–6), rounded up. The presets get 0, 1, 2 and 3. */
export function wreckClamCount(numDiggers: number | null | undefined): number {
  const setting = Number(numDiggers ?? 1);
  return Number.isFinite(setting) ? Math.ceil(Math.max(0, Math.min(6, setting)) / 2) : 1;
}
