import { createStepsAndDiggersSpec } from '../settingsSpec.ts';
import { underwaterTierOf } from '../underwater/tiers.ts';
import { SEA_KNOB_DEFS, SEA_PRESETS, detectSeaPresetId, normalizeSeaSettings } from './presets.ts';

/** All three sea levels share one set of presets. */
const shared = {
  testIdPrefix: 'sea',
  presets: SEA_PRESETS,
  knobDefs: SEA_KNOB_DEFS,
  detect: detectSeaPresetId,
  normalize: normalizeSeaSettings,
  diggerIcon: '🐙'
};

/** Both wrecks. */
export const wreckSettings = createStepsAndDiggersSpec(shared);

/** Under the Sea has one puzzle recipe per preset, so its steps setting is a choice between the four. */
export const underwaterSettings = createStepsAndDiggersSpec({
  ...shared,
  normalize: input => {
    const settings = normalizeSeaSettings(input);
    return { ...settings, targetSteps: SEA_PRESETS[underwaterTierOf(settings.targetSteps).id].targetSteps };
  },
  stepsChoice: {
    labelKey: 'puzzleTier',
    options: Object.values(SEA_PRESETS).map(({ id, targetSteps }) => ({ value: targetSteps, presetId: id }))
  }
});
