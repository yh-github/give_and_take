import type { CampaignPresetId } from '../../types/index.ts';

export interface HomeIslandPreset {
  id: CampaignPresetId;
  targetSteps: number;
  numDiggers: number;
}

/** One hand-made puzzle for now, the same on every difficulty. */
const STEPS = 7;

export const HOME_ISLAND_PRESETS: Record<CampaignPresetId, HomeIslandPreset> = {
  easy: { id: 'easy', targetSteps: STEPS, numDiggers: 0 },
  normal: { id: 'normal', targetSteps: STEPS, numDiggers: 0 },
  hard: { id: 'hard', targetSteps: STEPS, numDiggers: 0 },
  expert: { id: 'expert', targetSteps: STEPS, numDiggers: 0 }
};

export const DEFAULT_HOME_ISLAND_SETTINGS = { targetSteps: STEPS, numDiggers: 0 };
