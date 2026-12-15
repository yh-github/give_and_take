import type { DeepCavePresetId } from '../../types/index.ts';

/**
 * Difficulty Presets & Advanced Knobs for `waterfall_cove` ("Waterfall Rapids").
 */

export type WaterfallPresetId = DeepCavePresetId;

export type WaterfallKnobKey = 'targetSteps' | 'numDiggers';

export interface WaterfallSettings {
  targetSteps: number;
  numDiggers: number;
}

export interface WaterfallPresetConfig extends WaterfallSettings {
  id: Exclude<WaterfallPresetId, 'custom'>;
}

export interface WaterfallKnobDef {
  min: number;
  max: number;
  step: number;
}

export const WATERFALL_PRESETS: Record<Exclude<WaterfallPresetId, 'custom'>, WaterfallPresetConfig> = {
  easy: {
    id: 'easy',
    targetSteps: 4,
    numDiggers: 0
  },
  normal: {
    id: 'normal',
    targetSteps: 5,
    numDiggers: 1
  },
  hard: {
    id: 'hard',
    targetSteps: 7,
    numDiggers: 1
  },
  expert: {
    id: 'expert',
    targetSteps: 9,
    numDiggers: 2
  }
};

export const WATERFALL_KNOB_DEFS: Record<WaterfallKnobKey, WaterfallKnobDef> = {
  targetSteps: { min: 3, max: 10, step: 1 },
  numDiggers: { min: 0, max: 3, step: 1 }
};

export const DEFAULT_WATERFALL_SETTINGS: WaterfallSettings = {
  targetSteps: WATERFALL_PRESETS.normal.targetSteps,
  numDiggers: WATERFALL_PRESETS.normal.numDiggers
};

function clampWaterfallKnob(key: WaterfallKnobKey, value: unknown, fallback: number): number {
  const def = WATERFALL_KNOB_DEFS[key];
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.round(Math.max(def.min, Math.min(def.max, num)));
}

export function detectWaterfallPresetId(
  settings: Partial<WaterfallSettings> | null | undefined
): WaterfallPresetId {
  if (!settings) return 'normal';
  for (const [presetId, preset] of Object.entries(WATERFALL_PRESETS)) {
    const matches = (Object.keys(WATERFALL_KNOB_DEFS) as WaterfallKnobKey[]).every(
      (key) => Number(settings[key]) === Number(preset[key])
    );
    if (matches) return presetId as WaterfallPresetId;
  }
  return 'custom';
}

export function normalizeWaterfallSettings(
  input: string | Partial<WaterfallSettings> | null | undefined = null,
  overrides: Partial<WaterfallSettings> | null = null
): WaterfallSettings & { preset: WaterfallPresetId } {
  let base: WaterfallPresetConfig = WATERFALL_PRESETS.normal;
  if (typeof input === 'string' && input in WATERFALL_PRESETS) {
    base = WATERFALL_PRESETS[input as keyof typeof WATERFALL_PRESETS];
  } else if (input && typeof input === 'object') {
    const maybePreset = (input as { preset?: string; id?: string }).preset || (input as { id?: string }).id;
    if (typeof maybePreset === 'string' && maybePreset in WATERFALL_PRESETS) {
      base = WATERFALL_PRESETS[maybePreset as keyof typeof WATERFALL_PRESETS];
    }
  }

  const merged = {
    ...base,
    ...(typeof input === 'object' && input ? input : {}),
    ...(overrides || {})
  };

  const targetSteps = clampWaterfallKnob('targetSteps', merged.targetSteps, base.targetSteps);
  const numDiggers = clampWaterfallKnob('numDiggers', merged.numDiggers, base.numDiggers);

  return {
    targetSteps,
    numDiggers,
    preset: detectWaterfallPresetId({ targetSteps, numDiggers })
  };
}
