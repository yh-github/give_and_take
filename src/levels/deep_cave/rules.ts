/**
 * The Abyssal Descent engine rules: the shared cave mechanics (`cave_shared/rules.ts`) on procedural geometry,
 * the Deep Cave settings presets, and compact saves (the puzzle is regenerated from seed + settings).
 */
import { DEEP_CAVE_GENERATOR_VERSION } from '../../constants.ts';
import type { LevelRules } from '../../engine/types.ts';
import { createCaveRules } from '../cave_shared/rules.ts';
import { DEFAULT_DEEP_CAVE_SETTINGS, normalizeDeepCaveSettings } from './presets.ts';

export const deepCaveRules: LevelRules = createCaveRules({
  id: 'deep_cave',
  cave: {
    walls: null,
    campFireRadius: 28,
    skipZoneFog: true,
    torchRadiusFixedBySettings: true
  },
  resolveSettings: ({ saved, explicit, targetSteps, numDiggers }) => {
    if (saved) return normalizeDeepCaveSettings(saved);
    if (explicit) return normalizeDeepCaveSettings(explicit);
    return normalizeDeepCaveSettings(DEFAULT_DEEP_CAVE_SETTINGS, { targetSteps, numDiggers });
  },
  normalizeSettings: settings => normalizeDeepCaveSettings(settings),
  regeneratesFromSeed: true,
  generatorVersion: DEEP_CAVE_GENERATOR_VERSION
});
