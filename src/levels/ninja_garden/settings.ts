import { editorTestIds, knobList, type LevelSettingsSpec, type SettingsValues } from '../settingsSpec.ts';
import {
  NINJA_GARDEN_KNOB_DEFS,
  NINJA_GARDEN_PRESETS,
  detectNinjaGardenPresetId,
  normalizeNinjaGardenSettings,
  resolveNinjaGardenSettings,
  type NinjaGardenPresetId,
  type NinjaGardenSettings
} from './presets.ts';

/** The settings object lives in `deepCaveSettings`; the critters stand in for the diggers. */
const values = (s: NinjaGardenSettings): SettingsValues => ({
  steps: s.targetSteps,
  diggers: s.critterCount,
  deepCaveSettings: s as unknown as Record<string, unknown>
});
const resolve = (settings: SettingsValues) =>
  resolveNinjaGardenSettings(settings.steps, settings.deepCaveSettings || null);

export const ninjaGardenSettings: LevelSettingsSpec = {
  defaults: () => values({ ...NINJA_GARDEN_PRESETS.normal }),
  fromPreset: presetId => values({ ...NINJA_GARDEN_PRESETS[presetId] }),
  normalize: raw =>
    values(
      raw.deepCaveSettings
        ? normalizeNinjaGardenSettings(raw.deepCaveSettings)
        : resolveNinjaGardenSettings(raw.steps, null)
    ),
  resolveForSubmit: settings => values(resolve(settings)),
  editor: {
    testIds: editorTestIds('ninja'),
    presets: Object.entries(NINJA_GARDEN_PRESETS).map(([id, preset]) => ({
      id,
      subtitle: `⛩️ ${preset.portalSections} · 🥷 ${preset.ninjaCount}`
    })),
    knobs: knobList(NINJA_GARDEN_KNOB_DEFS),
    read: settings => {
      const s = resolve(settings);
      const { portalSections, ninjaCount, critterCount } = s;
      return { presetId: detectNinjaGardenPresetId(s), values: { portalSections, ninjaCount, critterCount } };
    },
    applyPreset: presetId => {
      const preset = NINJA_GARDEN_PRESETS[presetId as NinjaGardenPresetId];
      return preset ? values(normalizeNinjaGardenSettings(preset)) : null;
    },
    applyKnob: (settings, key, value) =>
      values(normalizeNinjaGardenSettings({ ...resolve(settings), presetId: undefined, [key]: value })),
    hasNinjaEyeStyle: true
  },
  summary: settings => {
    const s = resolve(settings);
    return { presetId: s.presetId, chips: [`⛩️ ${s.portalSections}`, `🥷 ${s.ninjaCount}`, `🦉 ${s.critterCount}`] };
  }
};
