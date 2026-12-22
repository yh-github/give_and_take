/**
 * How a level's difficulty settings work: defaults, presets, clamping, and what the settings editor and the menu
 * show for them. Each level (or shared module) defines its own `settings.ts`; `settingsRegistry.ts` finds it by
 * level id. Pure data and functions: no React, and no imports from `src/logic/` or `src/engine/`.
 */
import type {
  ActiveGameSettings,
  CampaignPresetId,
  DeepCavePresetId,
  TranslationDictionary
} from '../types/index.ts';

/** `ActiveGameSettings` without the level it belongs to. */
export type SettingsValues = Omit<ActiveGameSettings, 'levelId'>;

export interface KnobRange {
  min: number;
  max: number;
  step: number;
}

/** A knob that picks one of a few named options, shown by preset name instead of as a number. */
export interface KnobChoice {
  /** The knob's label in `dict.knobs`. */
  labelKey: string;
  options: ReadonlyArray<{ value: number; presetId: CampaignPresetId }>;
}

/** What the settings editor (`DifficultyControls.tsx`) shows and what its controls change. */
export interface SettingsEditorSpec {
  testIds: { preset: string; customBadge: string; toggle: string; knob: string };
  presets: ReadonlyArray<{ id: string; subtitle?: string }>;
  knobs: ReadonlyArray<KnobRange & { key: string; choice?: KnobChoice }>;
  read(settings: SettingsValues): { presetId: string; values: Record<string, number> };
  /** The settings a preset changes, or `null` for an unknown preset. */
  applyPreset(presetId: string): Partial<SettingsValues> | null;
  applyKnob(settings: SettingsValues, key: string, value: number): Partial<SettingsValues>;
  /** The editor also offers the ninja eye style (a display preference, not a difficulty setting). */
  hasNinjaEyeStyle?: boolean;
}

/** What the menu knows besides the settings themselves. */
export interface SettingsSummaryContext {
  dict: TranslationDictionary;
  /** The settings stored with the current puzzle. */
  puzzleSettings: Record<string, unknown> | null;
  /** The cave darkness mode in play, when the menu is open over a game. */
  darknessMode: 'revealed' | 'fog' | 'darkness' | null;
}

export interface LevelSettingsSpec {
  /** The "normal" preset. */
  defaults(): SettingsValues;
  /** A campaign game on `presetId`. */
  fromPreset(presetId: CampaignPresetId): SettingsValues;
  /** Clamps partial or saved settings. */
  normalize(raw: Partial<SettingsValues>): SettingsValues;
  /** The final values when a game starts from the editor (default: the settings as they are). */
  resolveForSubmit?(settings: SettingsValues): SettingsValues;
  editor: SettingsEditorSpec;
  /** The menu's badge and chips describing the current game (default: none). */
  summary?(settings: SettingsValues, ctx: SettingsSummaryContext): { presetId: DeepCavePresetId; chips: string[] };
}

export const editorTestIds = (level: string): SettingsEditorSpec['testIds'] => ({
  preset: `${level}-preset`,
  customBadge: `${level}-custom-badge`,
  toggle: `toggle-${level}-advanced-settings`,
  knob: `${level}-knob`
});

export const knobList = (defs: Readonly<Record<string, KnobRange>>): SettingsEditorSpec['knobs'] =>
  Object.entries(defs).map(([key, { min, max, step }]) => ({ key, min, max, step }));

export const stepsChip = (dict: TranslationDictionary, steps: number): string => `${dict.stepsLabel || 'Steps'}: ${steps}`;

interface StepsAndDiggers {
  targetSteps: number;
  numDiggers: number;
}

/** Levels whose only settings are the step target and the number of diggers (river, rapids, sea). */
export function createStepsAndDiggersSpec({
  testIdPrefix, presets, knobDefs, detect, normalize, diggerIcon, stepsChoice
}: {
  testIdPrefix: string;
  presets: Record<CampaignPresetId, StepsAndDiggers>;
  knobDefs: Record<keyof StepsAndDiggers, KnobRange>;
  detect(settings: StepsAndDiggers): DeepCavePresetId;
  normalize(settings: Partial<StepsAndDiggers>): StepsAndDiggers;
  /** Shown next to the digger count in the menu; a level without one shows no summary. */
  diggerIcon?: string;
  /** The steps setting is a choice between recipes, not a length. */
  stepsChoice?: KnobChoice;
}): LevelSettingsSpec {
  const recipeChip = (dict: TranslationDictionary, steps: number): string => {
    const option = stepsChoice?.options.find(o => o.value === steps);
    return option ? `${dict.knobs[stepsChoice!.labelKey]} ${dict.presets[option.presetId]}` : stepsChip(dict, steps);
  };
  const resolve = (s: Partial<SettingsValues>) => normalize({ targetSteps: s.steps, numDiggers: s.diggers });
  const knobs = (s: StepsAndDiggers) => ({ steps: s.targetSteps, diggers: s.numDiggers });
  const full = (s: StepsAndDiggers): SettingsValues => ({ ...knobs(s), deepCaveSettings: null });
  return {
    defaults: () => full(presets.normal),
    fromPreset: presetId => full(presets[presetId]),
    normalize: raw => full(resolve(raw)),
    resolveForSubmit: settings => full(resolve(settings)),
    editor: {
      testIds: editorTestIds(testIdPrefix),
      presets: Object.keys(presets).map(id => ({ id })),
      knobs: knobList(knobDefs).map(knob => (
        knob.key === 'targetSteps' && stepsChoice ? { ...knob, choice: stepsChoice } : knob
      )),
      read: settings => {
        const { targetSteps, numDiggers } = resolve(settings);
        return { presetId: detect({ targetSteps, numDiggers }), values: { targetSteps, numDiggers } };
      },
      applyPreset: presetId => {
        const preset = presets[presetId as CampaignPresetId];
        return preset ? knobs(preset) : null;
      },
      applyKnob: (settings, key, value) => knobs(normalize({ ...resolve(settings), [key]: value }))
    },
    ...(diggerIcon
      ? {
          summary: (settings, { dict }) => {
            const s = resolve(settings);
            return {
              presetId: detect(s),
              chips: [recipeChip(dict, s.targetSteps), ...(s.numDiggers > 0 ? [`${diggerIcon} ${s.numDiggers}`] : [])]
            };
          }
        }
      : {})
  };
}
