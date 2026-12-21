/**
 * Underground engine rules (Phase 2 part): loot that does not fit lands inside the fixed corridor walls.
 * Rocks, pickaxes, crates and peeking move here (and into a shared cave module) in Phase 3.
 */
import type { LevelRules } from '../../engine/types.ts';
import { CAVE_WALL_VERTICES } from './geometry.ts';

export const undergroundRules: LevelRules = {
  id: 'underground',
  floorDropCorridor: CAVE_WALL_VERTICES
};
