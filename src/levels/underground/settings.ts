import {
  UNDERGROUND_KNOB_DEFS,
  UNDERGROUND_PRESETS,
  deriveUndergroundSettingsFromSteps,
  detectUndergroundPresetId,
  normalizeUndergroundSettings
} from '../cave_shared/presets.ts';
import { createCaveSettingsSpec } from '../cave_shared/settings.ts';
import { editorTestIds } from '../settingsSpec.ts';

export const undergroundSettings = createCaveSettingsSpec({
  levelId: 'underground',
  testIds: editorTestIds('underground'),
  presets: UNDERGROUND_PRESETS,
  knobDefs: UNDERGROUND_KNOB_DEFS,
  detect: detectUndergroundPresetId,
  normalize: settings => normalizeUndergroundSettings(settings),
  fromKnobs: raw => deriveUndergroundSettingsFromSteps(raw.steps, raw.diggers ?? null),
  editorFallback: settings => ({ targetSteps: settings.steps, numDiggers: settings.diggers })
});
