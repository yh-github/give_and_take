import type { CampaignPresetId, DeepCavePresetId } from '../../types/index.ts';
import type { KnobRange } from '../settingsSpec.ts';

export interface HomeIslandSettings {
  /** Trades from the tent into the mine, the troll and the dwarf included. */
  targetSteps: number;
  numDiggers: number;
}

export const HOME_ISLAND_PRESETS: Record<CampaignPresetId, HomeIslandSettings & { id: CampaignPresetId }> = {
  easy: { id: 'easy', targetSteps: 7, numDiggers: 0 },
  normal: { id: 'normal', targetSteps: 10, numDiggers: 1 },
  hard: { id: 'hard', targetSteps: 12, numDiggers: 2 },
  expert: { id: 'expert', targetSteps: 14, numDiggers: 3 }
};

export const HOME_ISLAND_KNOBS: Record<keyof HomeIslandSettings, KnobRange> = {
  targetSteps: { min: 7, max: 14, step: 1 },
  numDiggers: { min: 0, max: 3, step: 1 }
};

const { targetSteps, numDiggers } = HOME_ISLAND_PRESETS.normal;
export const DEFAULT_HOME_ISLAND_SETTINGS: HomeIslandSettings = { targetSteps, numDiggers };

export function normalizeHomeIslandSettings(settings: Partial<Record<keyof HomeIslandSettings, unknown>> = {}): HomeIslandSettings {
  const clamp = (key: keyof HomeIslandSettings) => {
    const { min, max } = HOME_ISLAND_KNOBS[key];
    const value = settings[key] == null ? NaN : Number(settings[key]);
    return Number.isFinite(value) ? Math.round(Math.min(max, Math.max(min, value))) : DEFAULT_HOME_ISLAND_SETTINGS[key];
  };
  return { targetSteps: clamp('targetSteps'), numDiggers: clamp('numDiggers') };
}

export const detectHomeIslandPreset = (settings: HomeIslandSettings): DeepCavePresetId =>
  Object.values(HOME_ISLAND_PRESETS).find((p) => p.targetSteps === settings.targetSteps && p.numDiggers === settings.numDiggers)?.id ?? 'custom';
