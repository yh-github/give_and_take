/**
 * Engine randomness as data: a Mulberry32 state carried inside `GameState`, so every random draw is part of
 * the replayable state (same algorithm as `createRNG` in `src/logic/rng.ts`).
 */
import { hashSeed } from '../logic/geometry.ts';
import type { RngState } from './types.ts';

export function createRngState(seed: string | number | null | undefined): RngState {
  const s = hashSeed(seed ?? 0) || 1;
  return { seed: s, state: s };
}

/** Returns a value in [0, 1) and the advanced RNG state (the input is not modified). */
export function nextRandom(rng: RngState): [number, RngState] {
  let state = rng.state | 0;
  state = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(state ^ (state >>> 15), 1 | state);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return [((t ^ (t >>> 14)) >>> 0) / 4294967296, { seed: rng.seed, state }];
}
