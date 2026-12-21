/**
 * Underground ("The Cave") engine rules: the shared cave mechanics (`cave_shared/rules.ts`) inside the fixed
 * corridor walls, the Underground settings presets, and the way on to The Abyssal Descent.
 */
import type { LevelRules } from '../../engine/types.ts';
import { createCaveRules } from '../cave_shared/rules.ts';
import {
  deriveUndergroundSettingsFromSteps,
  detectUndergroundPresetId,
  normalizeUndergroundSettings
} from '../cave_shared/presets.ts';
import { DEEP_CAVE_PRESETS, DEFAULT_DEEP_CAVE_SETTINGS } from '../deep_cave/presets.ts';
import { CAVE_WALL_VERTICES } from './geometry.ts';

export const undergroundRules: LevelRules = createCaveRules({
  id: 'underground',
  cave: {
    walls: CAVE_WALL_VERTICES,
    campFireRadius: 22,
    minWorldHeight: 295,
    torchRadiusFromSettings: true,
    visibilityBottomExtension: 45
  },
  floorDropCorridor: CAVE_WALL_VERTICES,
  resolveSettings: ({ saved, explicit, targetSteps, numDiggers }) => {
    if (saved) return normalizeUndergroundSettings(saved);
    if (explicit) return normalizeUndergroundSettings(explicit);
    return deriveUndergroundSettingsFromSteps(targetSteps, numDiggers);
  },
  normalizeSettings: settings => normalizeUndergroundSettings(settings),
  // The Abyssal Descent starts on the matching preset (a custom cave continues on Normal).
  nextLevelStart: settings => {
    const preset = detectUndergroundPresetId(settings);
    const next = DEEP_CAVE_PRESETS[preset === 'custom' ? 'normal' : preset] || DEFAULT_DEEP_CAVE_SETTINGS;
    return { levelId: 'deep_cave', steps: next.targetSteps, diggers: next.numDiggers, settings: next };
  }
});
