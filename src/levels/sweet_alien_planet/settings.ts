import { createStepsAndDiggersSpec, type LevelSettingsSpec } from '../settingsSpec.ts';
import {
  SWEET_ALIEN_KNOB_DEFS,
  SWEET_ALIEN_PRESETS,
  detectSweetAlienPresetId,
  normalizeSweetAlienSettings
} from './presets.ts';

const spec = createStepsAndDiggersSpec({
  testIdPrefix: 'sweet-alien',
  presets: SWEET_ALIEN_PRESETS,
  knobDefs: SWEET_ALIEN_KNOB_DEFS,
  detect: detectSweetAlienPresetId,
  normalize: normalizeSweetAlienSettings,
  stepsChoice: {
    labelKey: 'puzzleTier',
    options: Object.values(SWEET_ALIEN_PRESETS).map(({ id, targetSteps }) => ({ value: targetSteps, presetId: id }))
  }
});

/** One puzzle recipe per preset, and no diggers here. */
export const sweetAlienPlanetSettings: LevelSettingsSpec = {
  ...spec,
  editor: { ...spec.editor, knobs: spec.editor.knobs.filter(knob => knob.key === 'targetSteps') }
};
