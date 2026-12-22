/** Settings of the cave levels: a full settings object (`deepCaveSettings`), mirrored in the steps and diggers. */
import type { CampaignPresetId, DeepCavePresetId } from '../../types/index.ts';
import {
  knobList,
  stepsChip,
  type KnobRange,
  type LevelSettingsSpec,
  type SettingsEditorSpec,
  type SettingsValues
} from '../settingsSpec.ts';
import { resolveCaveDarknessMode } from './presets.ts';

interface CaveSettings {
  targetSteps: number;
  numDiggers: number;
  [key: string]: unknown;
}

export function createCaveSettingsSpec<S extends CaveSettings>(cave: {
  levelId: string;
  testIds: SettingsEditorSpec['testIds'];
  presets: Record<CampaignPresetId, S>;
  knobDefs: Record<string, KnobRange>;
  detect(settings: S): DeepCavePresetId;
  normalize(settings: Record<string, unknown>): S;
  /** Settings for a save or a form that only has the steps and diggers. */
  fromKnobs(raw: Partial<SettingsValues>): S;
  /** What the editor starts from when the form has no settings object. */
  editorFallback(settings: SettingsValues): Record<string, unknown>;
  /** Chips between the steps and the diggers. */
  sizeChips?(settings: S): string[];
}): LevelSettingsSpec {
  const values = (s: S): SettingsValues => ({ steps: s.targetSteps, diggers: s.numDiggers, deepCaveSettings: s });
  const resolve = (settings: SettingsValues) => cave.normalize(settings.deepCaveSettings || cave.editorFallback(settings));
  return {
    defaults: () => values({ ...cave.presets.normal }),
    fromPreset: presetId => values(cave.normalize(cave.presets[presetId])),
    normalize: raw => values(raw.deepCaveSettings ? cave.normalize(raw.deepCaveSettings) : cave.fromKnobs(raw)),
    resolveForSubmit: settings => values(resolve(settings)),
    editor: {
      testIds: cave.testIds,
      presets: Object.keys(cave.presets).map(id => ({ id })),
      knobs: knobList(cave.knobDefs),
      read: settings => {
        const s = resolve(settings);
        return {
          presetId: cave.detect(s),
          values: Object.fromEntries(Object.keys(cave.knobDefs).map(key => [key, Number(s[key])]))
        };
      },
      applyPreset: presetId => {
        const preset = cave.presets[presetId as CampaignPresetId];
        return preset ? values(cave.normalize(preset)) : null;
      },
      applyKnob: (settings, key, value) =>
        values(cave.normalize({ ...resolve(settings), preset: undefined, id: undefined, [key]: value }))
    },
    summary: (settings, { dict, puzzleSettings, darknessMode }) => {
      const s = cave.normalize(
        settings.deepCaveSettings || puzzleSettings || { targetSteps: settings.steps, numDiggers: settings.diggers }
      );
      const darkness = dict.darknessModes?.[darknessMode || resolveCaveDarknessMode(cave.levelId, s)];
      return {
        presetId: cave.detect(s),
        chips: [
          stepsChip(dict, s.targetSteps),
          ...(cave.sizeChips?.(s) ?? []),
          ...(s.numDiggers > 0 ? [`🐭 ${s.numDiggers}`] : []),
          ...(darkness ? [darkness] : [])
        ]
      };
    }
  };
}
