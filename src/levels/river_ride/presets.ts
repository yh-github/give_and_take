import type { CampaignPresetId, DeepCavePresetId } from '../../types/index.ts';
import type { KnobRange } from '../settingsSpec.ts';

export interface RiverRideSettings {
  /** Trades, chopped trunks and launches for somebody who crashes at every ledge. Whoever steers well needs fewer. */
  targetSteps: number;
  numDiggers: number;
}

export const RIVER_RIDE_PRESETS: Record<CampaignPresetId, RiverRideSettings & { id: CampaignPresetId }> = {
  easy: { id: 'easy', targetSteps: 12, numDiggers: 0 },
  normal: { id: 'normal', targetSteps: 14, numDiggers: 1 },
  hard: { id: 'hard', targetSteps: 16, numDiggers: 2 },
  expert: { id: 'expert', targetSteps: 18, numDiggers: 3 }
};

/** 12 is the least: at each of the four landings a log, a rope and the launch. */
export const RIVER_RIDE_KNOBS: Record<keyof RiverRideSettings, KnobRange> = {
  targetSteps: { min: 12, max: 18, step: 1 },
  numDiggers: { min: 0, max: 3, step: 1 }
};

const { targetSteps, numDiggers } = RIVER_RIDE_PRESETS.normal;
export const DEFAULT_RIVER_RIDE_SETTINGS: RiverRideSettings = { targetSteps, numDiggers };

export function normalizeRiverRideSettings(settings: Partial<Record<keyof RiverRideSettings, unknown>> = {}): RiverRideSettings {
  const clamp = (key: keyof RiverRideSettings) => {
    const { min, max } = RIVER_RIDE_KNOBS[key];
    const value = settings[key] == null ? NaN : Number(settings[key]);
    return Number.isFinite(value) ? Math.round(Math.min(max, Math.max(min, value))) : DEFAULT_RIVER_RIDE_SETTINGS[key];
  };
  return { targetSteps: clamp('targetSteps'), numDiggers: clamp('numDiggers') };
}

export const detectRiverRidePreset = (settings: RiverRideSettings): DeepCavePresetId =>
  Object.values(RIVER_RIDE_PRESETS).find((p) => p.targetSteps === settings.targetSteps && p.numDiggers === settings.numDiggers)?.id ?? 'custom';
