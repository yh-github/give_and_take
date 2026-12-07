import type { DeepCavePresetId } from '../../types/index.ts';

/**
 * Difficulty Presets & Advanced Knobs for `home_island` ("Home Island").
 */

export type HomeIslandPresetId = DeepCavePresetId;

export type HomeIslandKnobKey = 'targetSteps' | 'numDiggers';

export interface HomeIslandSettings {
  targetSteps: number;
  numDiggers: number;
}

export interface HomeIslandPresetConfig extends HomeIslandSettings {
  id: Exclude<HomeIslandPresetId, 'custom'>;
}

export interface HomeIslandKnobDef {
  min: number;
  max: number;
  step: number;
}

export const HOME_ISLAND_PRESETS: Record<Exclude<HomeIslandPresetId, 'custom'>, HomeIslandPresetConfig> = {
  easy: {
    id: 'easy',
    targetSteps: 2,
    numDiggers: 0
  },
  normal: {
    id: 'normal',
    targetSteps: 4,
    numDiggers: 0
  },
  hard: {
    id: 'hard',
    targetSteps: 5,
    numDiggers: 1
  },
  expert: {
    id: 'expert',
    targetSteps: 6,
    numDiggers: 2
  }
};

export const HOME_ISLAND_KNOB_DEFS: Record<HomeIslandKnobKey, HomeIslandKnobDef> = {
  targetSteps: { min: 2, max: 7, step: 1 },
  numDiggers: { min: 0, max: 3, step: 1 }
};

export const DEFAULT_HOME_ISLAND_SETTINGS: HomeIslandSettings = {
  targetSteps: HOME_ISLAND_PRESETS.normal.targetSteps,
  numDiggers: HOME_ISLAND_PRESETS.normal.numDiggers
};

function clampHomeIslandKnob(key: HomeIslandKnobKey, value: unknown, fallback: number): number {
  const def = HOME_ISLAND_KNOB_DEFS[key];
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.round(Math.max(def.min, Math.min(def.max, num)));
}

/**
 * Checks whether a Home Island knob configuration matches one of the 4 named presets verbatim.
 */
export function detectHomeIslandPresetId(
  settings: Partial<HomeIslandSettings> | null | undefined
): HomeIslandPresetId {
  if (!settings) return 'normal';
  for (const [presetId, preset] of Object.entries(HOME_ISLAND_PRESETS)) {
    const matches = (Object.keys(HOME_ISLAND_KNOB_DEFS) as HomeIslandKnobKey[]).every(
      (key) => Number(settings[key]) === Number(preset[key])
    );
    if (matches) return presetId as HomeIslandPresetId;
  }
  return 'custom';
}

/**
 * Resolves a preset name or partial settings object into clamped Home Island settings.
 */
export function normalizeHomeIslandSettings(
  input: string | Partial<HomeIslandSettings> | null | undefined = null,
  overrides: Partial<HomeIslandSettings> | null = null
): HomeIslandSettings & { preset: HomeIslandPresetId } {
  let base: HomeIslandPresetConfig = HOME_ISLAND_PRESETS.normal;
  if (typeof input === 'string' && input in HOME_ISLAND_PRESETS) {
    base = HOME_ISLAND_PRESETS[input as keyof typeof HOME_ISLAND_PRESETS];
  } else if (input && typeof input === 'object') {
    const maybePreset = (input as { preset?: string; id?: string }).preset || (input as { id?: string }).id;
    if (typeof maybePreset === 'string' && maybePreset in HOME_ISLAND_PRESETS) {
      base = HOME_ISLAND_PRESETS[maybePreset as keyof typeof HOME_ISLAND_PRESETS];
    }
  }

  const merged = {
    ...base,
    ...(input && typeof input === 'object' ? input : {}),
    ...(overrides && typeof overrides === 'object' ? overrides : {})
  };

  const targetSteps = clampHomeIslandKnob('targetSteps', merged.targetSteps, base.targetSteps);
  const numDiggers = clampHomeIslandKnob('numDiggers', merged.numDiggers, base.numDiggers);
  const preset = detectHomeIslandPresetId({ targetSteps, numDiggers });
  return { targetSteps, numDiggers, preset };
}
