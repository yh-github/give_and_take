import { createCaveSettingsSpec } from '../cave_shared/settings.ts';
import {
  DEEP_CAVE_KNOB_DEFS,
  DEEP_CAVE_PRESETS,
  DEFAULT_DEEP_CAVE_SETTINGS,
  detectDeepCavePresetId,
  normalizeDeepCaveSettings
} from './presets.ts';

export const deepCaveSettings = createCaveSettingsSpec({
  levelId: 'deep_cave',
  testIds: {
    preset: 'preset-btn',
    customBadge: 'deep-cave-custom-badge',
    toggle: 'toggle-advanced-settings',
    knob: 'knob'
  },
  presets: DEEP_CAVE_PRESETS,
  knobDefs: DEEP_CAVE_KNOB_DEFS,
  detect: detectDeepCavePresetId,
  normalize: settings => normalizeDeepCaveSettings(settings),
  fromKnobs: raw =>
    normalizeDeepCaveSettings(DEEP_CAVE_PRESETS.normal, {
      ...(raw.steps !== undefined ? { targetSteps: raw.steps } : {}),
      ...(raw.diggers !== undefined ? { numDiggers: raw.diggers } : {})
    }),
  editorFallback: () => DEFAULT_DEEP_CAVE_SETTINGS,
  sizeChips: settings => [`${settings.rows}×${settings.cols}`]
});
