import type { DeepCavePresetId } from '../../types/index.ts';

/**
 * Simple presets for the first-pass `sweet_alien_planet` level.
 */

export type SweetAlienPresetId = DeepCavePresetId;

export interface SweetAlienSettings {
  targetSteps: number;
  numDiggers: number;
}

export interface SweetAlienPresetConfig extends SweetAlienSettings {
  id: Exclude<SweetAlienPresetId, 'custom'>;
}

export const SWEET_ALIEN_PRESETS: Record<
  Exclude<SweetAlienPresetId, 'custom'>,
  SweetAlienPresetConfig
> = {
  easy: { id: 'easy', targetSteps: 3, numDiggers: 0 },
  normal: { id: 'normal', targetSteps: 4, numDiggers: 0 },
  hard: { id: 'hard', targetSteps: 5, numDiggers: 0 },
  expert: { id: 'expert', targetSteps: 5, numDiggers: 0 }
};

export const DEFAULT_SWEET_ALIEN_SETTINGS: SweetAlienSettings = {
  targetSteps: SWEET_ALIEN_PRESETS.normal.targetSteps,
  numDiggers: SWEET_ALIEN_PRESETS.normal.numDiggers
};
