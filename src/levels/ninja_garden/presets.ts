import type { DeepCavePresetId } from '../../types/index.ts';

export type NinjaGardenPresetId = Exclude<DeepCavePresetId, 'custom'>;
export type NinjaGardenKnobKey = 'portalSections' | 'ninjaCount' | 'critterCount';

export interface NinjaGardenSettings {
  presetId: DeepCavePresetId;
  targetSteps: number;
  portalSections: number;
  ninjaCount: number;
  shrineCount: number;
  critterCount: number;
  adaptMoves: number;
  windIntensity: number;
  glintDurationMs: number;
  glintIntervalMs: number;
  hasKawarimiDecoy: boolean;
}

export interface NinjaGardenKnobDef {
  min: number;
  max: number;
  step: number;
}

// NOTE: Experimenting with full 4-stage dark adaptation on all difficulties.
// Previous values (to revert if desired):
//   easy: 2, normal: 3, hard: 3, expert: 4
//   custom: portalSections >= 5 ? 4 : portalSections >= 3 ? 3 : 2
export const NINJA_GARDEN_PRESETS: Record<NinjaGardenPresetId, NinjaGardenSettings> = {
  // Effective catchable ratio = (glintDurationMs + 1450 + 260 grace) / (glintDurationMs + 1450 + glintIntervalMs):
  //   easy:   (1550+1450+260) / (3000+1350) = 3260 / 4350 ≈ 74.9%  (was 1350 / 1850 ≈ 65.8%)
  //   normal: (1150+1450+260) / (2600+2500) = 2860 / 5100 ≈ 56.1%  (was  900 / 3000 ≈ 48.8%)
  //   hard:   ( 750+1450+260) / (2200+3400) = 2460 / 5600 ≈ 43.9%
  //   expert: ( 650+1450+260) / (2100+3800) = 2360 / 5900 ≈ 40.0%
  easy: {
    presetId: 'easy',
    targetSteps: 3,
    portalSections: 2,
    ninjaCount: 3,
    shrineCount: 2,
    critterCount: 1,
    adaptMoves: 4,
    windIntensity: 0.4,
    glintDurationMs: 1550,
    glintIntervalMs: 1350,
    hasKawarimiDecoy: false
  },
  normal: {
    presetId: 'normal',
    targetSteps: 5,
    portalSections: 3,
    ninjaCount: 5,
    shrineCount: 2,
    critterCount: 2,
    adaptMoves: 4,
    windIntensity: 0.7,
    glintDurationMs: 1150,
    glintIntervalMs: 2500,
    hasKawarimiDecoy: false
  },
  hard: {
    presetId: 'hard',
    targetSteps: 7,
    portalSections: 4,
    ninjaCount: 6,
    shrineCount: 3,
    critterCount: 3,
    adaptMoves: 4,
    windIntensity: 0.9,
    glintDurationMs: 750,
    glintIntervalMs: 3400,
    hasKawarimiDecoy: true
  },
  expert: {
    presetId: 'expert',
    targetSteps: 9,
    portalSections: 5,
    ninjaCount: 7,
    shrineCount: 4,
    critterCount: 4,
    adaptMoves: 4,
    windIntensity: 1.0,
    glintDurationMs: 650,
    glintIntervalMs: 3800,
    hasKawarimiDecoy: true
  }
};

export const NINJA_GARDEN_KNOB_DEFS: Record<NinjaGardenKnobKey, NinjaGardenKnobDef> = {
  portalSections: { min: 2, max: 5, step: 1 },
  ninjaCount: { min: 3, max: 7, step: 1 },
  critterCount: { min: 0, max: 4, step: 1 }
};

export const DEFAULT_NINJA_GARDEN_SETTINGS: NinjaGardenSettings = {
  ...NINJA_GARDEN_PRESETS.normal
};

function clampNinjaKnob(key: NinjaGardenKnobKey, value: unknown, fallback: number): number {
  const def = NINJA_GARDEN_KNOB_DEFS[key];
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.round(Math.max(def.min, Math.min(def.max, num)));
}

export function detectNinjaGardenPresetId(
  settings: Partial<NinjaGardenSettings> | null | undefined
): DeepCavePresetId {
  if (!settings) return 'normal';
  for (const [presetId, preset] of Object.entries(NINJA_GARDEN_PRESETS)) {
    const matches = (Object.keys(NINJA_GARDEN_KNOB_DEFS) as NinjaGardenKnobKey[]).every(
      (key) => Number(settings[key]) === Number(preset[key])
    );
    if (matches) return presetId as NinjaGardenPresetId;
  }
  return 'custom';
}

export function normalizeNinjaGardenSettings(
  input: string | Partial<NinjaGardenSettings> | null | undefined = null,
  overrides: Partial<NinjaGardenSettings> | null = null
): NinjaGardenSettings {
  let base: NinjaGardenSettings = NINJA_GARDEN_PRESETS.normal;
  if (typeof input === 'string' && input in NINJA_GARDEN_PRESETS) {
    base = NINJA_GARDEN_PRESETS[input as NinjaGardenPresetId];
  } else if (input && typeof input === 'object') {
    const maybePreset = (input.presetId || (input as { preset?: string; id?: string }).preset || (input as { id?: string }).id) as string | undefined;
    if (maybePreset && maybePreset in NINJA_GARDEN_PRESETS) {
      base = NINJA_GARDEN_PRESETS[maybePreset as NinjaGardenPresetId];
    }
  }

  const merged = {
    ...base,
    ...(input && typeof input === 'object' ? input : {}),
    ...(overrides && typeof overrides === 'object' ? overrides : {})
  };

  const portalSections = clampNinjaKnob('portalSections', merged.portalSections, base.portalSections);
  const ninjaCount = clampNinjaKnob('ninjaCount', merged.ninjaCount, base.ninjaCount);
  const critterCount = clampNinjaKnob('critterCount', merged.critterCount, base.critterCount);
  const presetId = detectNinjaGardenPresetId({ portalSections, ninjaCount, critterCount });
  const matchedPreset = presetId !== 'custom' ? NINJA_GARDEN_PRESETS[presetId] : null;

  if (matchedPreset) {
    return { ...matchedPreset };
  }

  return {
    ...base,
    presetId: 'custom',
    portalSections,
    ninjaCount,
    critterCount,
    targetSteps: Math.max(3, portalSections + Math.max(1, Math.floor(ninjaCount / 2))),
    shrineCount: portalSections >= 5 ? 4 : portalSections >= 4 ? 3 : 2,
    // Previous formula (to revert): portalSections >= 5 ? 4 : portalSections >= 3 ? 3 : 2
    adaptMoves: 4,
    hasKawarimiDecoy: ninjaCount >= 6 || portalSections >= 4
  };
}

export function resolveNinjaGardenSettings(
  targetSteps: number = 5,
  explicitSettings?: Record<string, any> | null
): NinjaGardenSettings {
  if (explicitSettings && typeof explicitSettings === 'object') {
    const hasKnobs =
      explicitSettings.portalSections !== undefined ||
      explicitSettings.ninjaCount !== undefined ||
      explicitSettings.critterCount !== undefined;
    const explicitId = (explicitSettings.presetId || explicitSettings.preset) as NinjaGardenPresetId | undefined;
    if (hasKnobs) {
      return normalizeNinjaGardenSettings(explicitSettings as Partial<NinjaGardenSettings>);
    }
    if (explicitId && NINJA_GARDEN_PRESETS[explicitId]) {
      return { ...NINJA_GARDEN_PRESETS[explicitId] };
    }
  }
  const n = Number(targetSteps);
  if (Number.isFinite(n)) {
    if (n <= 3) return { ...NINJA_GARDEN_PRESETS.easy };
    if (n <= 5) return { ...NINJA_GARDEN_PRESETS.normal };
    if (n <= 8) return { ...NINJA_GARDEN_PRESETS.hard };
    return { ...NINJA_GARDEN_PRESETS.expert };
  }
  return { ...NINJA_GARDEN_PRESETS.normal };
}
