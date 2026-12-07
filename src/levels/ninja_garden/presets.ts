export type NinjaGardenPresetId = 'easy' | 'normal' | 'hard';

export interface NinjaGardenSettings {
  presetId: NinjaGardenPresetId;
  targetSteps: number;
  ninjaCount: number;
  critterCount: number;
  adaptMoves: number;
  critterTriggersScatter: boolean;
  windIntensity: number;
  glintDurationMs: number;
  glintIntervalMs: number;
  hasKawarimiDecoy: boolean;
}

export const NINJA_GARDEN_PRESETS: Record<NinjaGardenPresetId, NinjaGardenSettings> = {
  easy: {
    presetId: 'easy',
    targetSteps: 3,
    ninjaCount: 3,
    critterCount: 1,
    adaptMoves: 2,
    critterTriggersScatter: false,
    windIntensity: 0.4,
    glintDurationMs: 1150,
    glintIntervalMs: 2500,
    hasKawarimiDecoy: false
  },
  normal: {
    presetId: 'normal',
    targetSteps: 5,
    ninjaCount: 5,
    critterCount: 2,
    adaptMoves: 2,
    critterTriggersScatter: false,
    windIntensity: 0.7,
    glintDurationMs: 850,
    glintIntervalMs: 3100,
    hasKawarimiDecoy: false
  },
  hard: {
    presetId: 'hard',
    targetSteps: 7,
    ninjaCount: 7,
    critterCount: 3,
    adaptMoves: 3,
    critterTriggersScatter: true,
    windIntensity: 1.0,
    glintDurationMs: 650,
    glintIntervalMs: 3700,
    hasKawarimiDecoy: true
  }
};

export function resolveNinjaGardenSettings(
  targetSteps: number = 5,
  explicitSettings?: Record<string, any> | null
): NinjaGardenSettings {
  const explicitId = explicitSettings?.presetId as NinjaGardenPresetId | undefined;
  if (explicitId && NINJA_GARDEN_PRESETS[explicitId]) {
    return NINJA_GARDEN_PRESETS[explicitId];
  }
  const n = Number(targetSteps);
  if (Number.isFinite(n) && n <= 3) return NINJA_GARDEN_PRESETS.easy;
  if (Number.isFinite(n) && n >= 6) return NINJA_GARDEN_PRESETS.hard;
  return NINJA_GARDEN_PRESETS.normal;
}
