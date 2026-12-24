import { createStepsAndDiggersSpec, type LevelSettingsSpec } from '../settingsSpec.ts';
import { DEFAULT_HOME_ISLAND_SETTINGS, HOME_ISLAND_PRESETS } from './presets.ts';

const { targetSteps } = DEFAULT_HOME_ISLAND_SETTINGS;

const spec = createStepsAndDiggersSpec({
  testIdPrefix: 'home-island',
  presets: HOME_ISLAND_PRESETS,
  knobDefs: { targetSteps: { min: targetSteps, max: targetSteps, step: 1 }, numDiggers: { min: 0, max: 0, step: 1 } },
  detect: () => 'normal',
  normalize: () => ({ ...DEFAULT_HOME_ISLAND_SETTINGS })
});

/** One hand-made puzzle for now: nothing to choose. */
export const homeIslandSettings: LevelSettingsSpec = {
  ...spec,
  editor: { ...spec.editor, presets: [{ id: 'normal' }], knobs: [] }
};
