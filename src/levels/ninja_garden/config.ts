/**
 * Ninja Garden configuration constants shared by the engine rules (`rules.ts`, `time.ts`)
 * and the View (`GameInstance.tsx`), replacing scattered `level.id === 'ninja_garden'` branches.
 */
import type { NinjaGardenConfig } from '../../engine/types.ts';
import { GARDEN_SCREENS } from './data.ts';
import { SWEEP_COOLDOWN_MS, SWEEP_DURATION_MS } from './logic.ts';

export const NINJA_GARDEN_CONFIG: NinjaGardenConfig = {
  screens: GARDEN_SCREENS,
  playerZ: 194,
  sweepDurationMs: SWEEP_DURATION_MS,
  sweepCooldownMs: SWEEP_COOLDOWN_MS,
  gongRippleMs: 1550,
  gongCooldownMs: 2200,
  passiveAdaptIntervalMs: 6500,
  critterAutoHopIntervalMs: 7600,
  lightFleeHideMs: 1500,
  scatterHideMs: 1800,
  adaptSpookHideMs: 1400,
  peekGraceMs: 260,
  portalApproachDist: 12,
  portalApproachOffsetY: 4.8
};
