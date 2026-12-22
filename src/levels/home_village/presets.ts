import type { DeepCavePresetId } from '../../types/index.ts';

/**
 * Difficulty Presets & Advanced Knobs for `home_village` ("Home Village").
 */

export type RiverPresetId = DeepCavePresetId;

export type RiverKnobKey = 'targetSteps' | 'numDiggers';

export interface RiverSettings {
  targetSteps: number;
  numDiggers: number;
}

export interface RiverPresetConfig extends RiverSettings {
  id: Exclude<RiverPresetId, 'custom'>;
}

export interface RiverKnobDef {
  min: number;
  max: number;
  step: number;
}

export const RIVER_PRESETS: Record<Exclude<RiverPresetId, 'custom'>, RiverPresetConfig> = {
  easy: {
    id: 'easy',
    targetSteps: 7,
    numDiggers: 0
  },
  normal: {
    id: 'normal',
    targetSteps: 10,
    numDiggers: 1
  },
  hard: {
    id: 'hard',
    targetSteps: 12,
    numDiggers: 2
  },
  expert: {
    id: 'expert',
    targetSteps: 14,
    numDiggers: 3
  }
};

export const RIVER_KNOB_DEFS: Record<RiverKnobKey, RiverKnobDef> = {
  // The shortest puzzle (setting 7) takes 8 steps: axe, four pines, rope, troll and raft
  targetSteps: { min: 7, max: 16, step: 1 },
  numDiggers: { min: 0, max: 3, step: 1 }
};

export const DEFAULT_RIVER_SETTINGS: RiverSettings = {
  targetSteps: RIVER_PRESETS.normal.targetSteps,
  numDiggers: RIVER_PRESETS.normal.numDiggers
};

function clampRiverKnob(key: RiverKnobKey, value: unknown, fallback: number): number {
  const def = RIVER_KNOB_DEFS[key];
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.round(Math.max(def.min, Math.min(def.max, num)));
}

/**
 * Checks whether a River Crossing knob configuration matches one of the 4 named presets verbatim.
 */
export function detectRiverPresetId(
  settings: Partial<RiverSettings> | null | undefined
): RiverPresetId {
  if (!settings) return 'normal';
  for (const [presetId, preset] of Object.entries(RIVER_PRESETS)) {
    const matches = (Object.keys(RIVER_KNOB_DEFS) as RiverKnobKey[]).every(
      (key) => Number(settings[key]) === Number(preset[key])
    );
    if (matches) return presetId as RiverPresetId;
  }
  return 'custom';
}

/**
 * Resolves a preset name or partial settings object into clamped River Crossing settings.
 */
export function normalizeRiverSettings(
  input: string | Partial<RiverSettings> | null | undefined = null,
  overrides: Partial<RiverSettings> | null = null
): RiverSettings & { preset: RiverPresetId } {
  let base: RiverPresetConfig = RIVER_PRESETS.normal;
  if (typeof input === 'string' && input in RIVER_PRESETS) {
    base = RIVER_PRESETS[input as keyof typeof RIVER_PRESETS];
  } else if (input && typeof input === 'object') {
    const maybePreset = (input as { preset?: string; id?: string }).preset || (input as { id?: string }).id;
    if (typeof maybePreset === 'string' && maybePreset in RIVER_PRESETS) {
      base = RIVER_PRESETS[maybePreset as keyof typeof RIVER_PRESETS];
    }
  }

  const merged = {
    ...base,
    ...(input && typeof input === 'object' ? input : {}),
    ...(overrides && typeof overrides === 'object' ? overrides : {})
  };

  const targetSteps = clampRiverKnob('targetSteps', merged.targetSteps, base.targetSteps);
  const numDiggers = clampRiverKnob('numDiggers', merged.numDiggers, base.numDiggers);
  const preset = detectRiverPresetId({ targetSteps, numDiggers });
  return { targetSteps, numDiggers, preset };
}
