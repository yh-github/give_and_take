import React, { useState, type ReactNode } from 'react';
import {
  DEEP_CAVE_PRESETS,
  DEEP_CAVE_KNOB_DEFS,
  DEFAULT_DEEP_CAVE_SETTINGS,
  detectDeepCavePresetId,
  normalizeDeepCaveSettings
} from '../levels/deep_cave/presets.ts';
import {
  UNDERGROUND_PRESETS,
  UNDERGROUND_KNOB_DEFS,
  DEFAULT_UNDERGROUND_SETTINGS,
  detectUndergroundPresetId,
  normalizeUndergroundSettings,
  type UndergroundKnobKey,
  type UndergroundSettings
} from '../levels/cave_shared/presets.ts';
import {
  SEA_PRESETS,
  SEA_KNOB_DEFS,
  detectSeaPresetId,
  normalizeSeaSettings,
  type SeaKnobKey
} from '../levels/sea_shared/presets.ts';
import {
  RIVER_PRESETS,
  RIVER_KNOB_DEFS,
  detectRiverPresetId,
  normalizeRiverSettings,
  type RiverKnobKey
} from '../levels/home_village/presets.ts';
import {
  WATERFALL_PRESETS,
  WATERFALL_KNOB_DEFS,
  detectWaterfallPresetId,
  normalizeWaterfallSettings,
  type WaterfallKnobKey
} from '../levels/waterfall_cove/presets.ts';
import {
  NINJA_GARDEN_PRESETS,
  NINJA_GARDEN_KNOB_DEFS,
  detectNinjaGardenPresetId,
  normalizeNinjaGardenSettings,
  resolveNinjaGardenSettings,
  type NinjaGardenKnobKey,
  type NinjaGardenPresetId
} from '../levels/ninja_garden/presets.ts';
import {
  readSavedNinjaEyeStyle,
  toggleNinjaEyeStyle,
  writeSavedNinjaEyeStyle,
  type EyeStyleId
} from '../levels/ninja_garden/eyeOverlays.tsx';
import type {
  ActiveGameSettings,
  DeepCaveKnobKey,
  DeepCavePresetId,
  DeepCaveSettings,
  TranslationDictionary
} from '../types/index.ts';

export interface PresetOption {
  id: string;
  label: string;
  subtitle?: string;
}

export interface KnobItem {
  key: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  testId: string;
  onChange: (rawValue: string) => void;
}

export interface StarDifficultyPickerProps {
  label: string;
  presets: PresetOption[];
  activePresetId: string;
  customLabel: string;
  testIdPrefix: string;
  customBadgeTestId?: string;
  onSelectPreset: (presetId: string) => void;
}

export function StarDifficultyPicker({
  label,
  presets,
  activePresetId,
  customLabel,
  testIdPrefix,
  customBadgeTestId,
  onSelectPreset
}: StarDifficultyPickerProps) {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const activeIndex = presets.findIndex((p) => p.id === activePresetId);
  const displayIndex = hoveredIndex !== null ? hoveredIndex : activeIndex;
  const displayPreset = displayIndex >= 0 ? presets[displayIndex] : null;
  const isCustom = activePresetId === 'custom';

  return (
    <div className="flex items-center justify-between gap-3 bg-stone-900/65 border border-stone-700/80 rounded-xl px-3.5 py-2.5">
      <div className="flex items-center gap-2 min-w-0">
        <span className="font-bold text-sm sm:text-base text-stone-200 shrink-0">{label}</span>
        {isCustom && hoveredIndex === null ? (
          <span
            data-testid={customBadgeTestId}
            className="text-xs font-sans font-bold px-2 py-0.5 rounded-full bg-amber-950 border border-amber-500 text-amber-300 truncate"
          >
            {customLabel}
          </span>
        ) : displayPreset ? (
          <span className="text-xs font-sans font-semibold px-2 py-0.5 rounded-full bg-stone-800 border border-stone-600/80 text-amber-300 truncate">
            {displayPreset.label}
            {displayPreset.subtitle ? ` · ${displayPreset.subtitle}` : ''}
          </span>
        ) : null}
      </div>
      <div
        className="flex items-center gap-0.5 shrink-0"
        role="radiogroup"
        aria-label={label}
        onMouseLeave={() => setHoveredIndex(null)}
      >
        {presets.map((preset, idx) => {
          const isFilled = idx <= displayIndex;
          const isSelected = activePresetId === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              role="radio"
              aria-checked={isSelected}
              aria-label={preset.label}
              title={preset.subtitle ? `${preset.label} (${preset.subtitle})` : preset.label}
              data-testid={`${testIdPrefix}-${preset.id}`}
              data-star={idx + 1}
              data-filled={isFilled ? 'true' : 'false'}
              onClick={() => onSelectPreset(preset.id)}
              onMouseEnter={() => setHoveredIndex(idx)}
              className={`p-1 rounded-lg transition-transform duration-150 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                isFilled
                  ? 'text-amber-400 hover:scale-110 drop-shadow-[0_0_6px_rgba(251,191,36,0.35)]'
                  : 'text-stone-600 hover:text-amber-300/70 hover:scale-110'
              }`}
            >
              <svg viewBox="0 0 24 24" className="w-6 h-6" fill="currentColor" aria-hidden="true">
                <path d="M12 2.25l2.92 5.92 6.53.95-4.72 4.6 1.11 6.5L12 17.15l-5.84 3.07 1.11-6.5-4.72-4.6 6.53-.95L12 2.25z" />
              </svg>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export interface AdvancedSettingsAccordionProps {
  title: string;
  isOpen: boolean;
  onToggle: () => void;
  toggleTestId: string;
  knobs: KnobItem[];
  children?: ReactNode;
}

export function AdvancedSettingsAccordion({
  title,
  isOpen,
  onToggle,
  toggleTestId,
  knobs,
  children
}: AdvancedSettingsAccordionProps) {
  return (
    <div className="border-t border-stone-700/80 pt-2">
      <button
        type="button"
        data-testid={toggleTestId}
        onClick={onToggle}
        className="w-full flex items-center justify-between text-sm font-bold text-amber-300 hover:text-amber-200 py-1 cursor-pointer"
      >
        <span>{title}</span>
        <span className="font-mono">{isOpen ? '▾' : '▸'}</span>
      </button>

      {isOpen && (
        <div className="mt-2 bg-stone-900/70 border border-stone-700 rounded-xl p-3 grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-3">
          {knobs.map((knob) => (
            <label key={knob.key} className="flex flex-col gap-1 text-xs font-bold min-w-0">
              <span className="flex items-center justify-between gap-2 text-stone-300 min-w-0">
                <span className="truncate" title={knob.label}>{knob.label}</span>
                <span className="text-amber-400 font-mono shrink-0">{knob.value}</span>
              </span>
              <input
                type="range"
                min={knob.min}
                max={knob.max}
                step={knob.step}
                data-testid={knob.testId}
                value={knob.value}
                onChange={(e) => knob.onChange(e.target.value)}
                className="menu-range w-full min-w-0 cursor-pointer"
              />
            </label>
          ))}
          {children}
        </div>
      )}
    </div>
  );
}

export interface LevelDifficultyEditorProps {
  settings: ActiveGameSettings;
  onChange: (next: ActiveGameSettings) => void;
  dict: TranslationDictionary;
  ninjaEyeStyle?: EyeStyleId;
  onToggleNinjaEyeStyle?: () => void;
}

export function resolveFinalSettingsForSubmit(settings: ActiveGameSettings): ActiveGameSettings {
  const { levelId } = settings;
  if (levelId === 'deep_cave') {
    const dc = normalizeDeepCaveSettings(settings.deepCaveSettings || DEFAULT_DEEP_CAVE_SETTINGS);
    return { ...settings, steps: dc.targetSteps, diggers: dc.numDiggers, deepCaveSettings: dc };
  }
  if (levelId === 'underground') {
    const ug = normalizeUndergroundSettings(
      settings.deepCaveSettings || { targetSteps: settings.steps, numDiggers: settings.diggers }
    );
    return { ...settings, steps: ug.targetSteps, diggers: ug.numDiggers, deepCaveSettings: ug };
  }
  if (levelId === 'underwater' || levelId === 'shipwreck' || levelId === 'shipwreck_v2') {
    const sea = normalizeSeaSettings({ targetSteps: settings.steps, numDiggers: settings.diggers });
    return { ...settings, steps: sea.targetSteps, diggers: sea.numDiggers, deepCaveSettings: null };
  }
  if (levelId === 'home_village') {
    const river = normalizeRiverSettings({ targetSteps: settings.steps, numDiggers: settings.diggers });
    return { ...settings, steps: river.targetSteps, diggers: river.numDiggers, deepCaveSettings: null };
  }
  if (levelId === 'ninja_garden') {
    const ng = resolveNinjaGardenSettings(settings.steps, settings.deepCaveSettings || null);
    return {
      ...settings,
      steps: ng.targetSteps,
      diggers: ng.critterCount,
      deepCaveSettings: ng as unknown as Record<string, any>
    };
  }
  return settings;
}

export function LevelDifficultyEditor({
  settings,
  onChange,
  dict,
  ninjaEyeStyle,
  onToggleNinjaEyeStyle
}: LevelDifficultyEditorProps) {
  const [showAdvancedDeepCave, setShowAdvancedDeepCave] = useState(false);
  const [showAdvancedUnderground, setShowAdvancedUnderground] = useState(false);
  const [showAdvancedSea, setShowAdvancedSea] = useState(false);
  const [showAdvancedRiver, setShowAdvancedRiver] = useState(false);
  const [showAdvancedNinja, setShowAdvancedNinja] = useState(false);
  const [localNinjaEyeStyle, setLocalNinjaEyeStyle] = useState<EyeStyleId>(() => readSavedNinjaEyeStyle());
  const effectiveNinjaEyeStyle = ninjaEyeStyle ?? localNinjaEyeStyle;
  const handleToggleNinjaEyeStyle = () => {
    if (onToggleNinjaEyeStyle) {
      onToggleNinjaEyeStyle();
      return;
    }
    setLocalNinjaEyeStyle((prev) => {
      const next = toggleNinjaEyeStyle(prev);
      writeSavedNinjaEyeStyle(next);
      return next;
    });
  };

  const fourTierPresetOptions = (ids: string[]): PresetOption[] =>
    ids.map((id) => ({ id, label: dict.presets?.[id] || id }));

  const getKnobLabel = (knobKey: string): string => {
    if (knobKey === 'numDiggers') return dict.diggersMemory || dict.knobs?.[knobKey] || knobKey;
    if (knobKey === 'targetSteps') return dict.knobs?.[knobKey] || dict.minQuestChain || knobKey;
    return dict.knobs?.[knobKey] || knobKey;
  };

  if (settings.levelId === 'deep_cave') {
    const resolvedDeepCaveSettings: DeepCaveSettings = normalizeDeepCaveSettings(
      settings.deepCaveSettings || DEFAULT_DEEP_CAVE_SETTINGS
    );
    const activePresetId = detectDeepCavePresetId(resolvedDeepCaveSettings);
    return (
      <div className="space-y-3">
        <StarDifficultyPicker
          label={dict.difficultyPreset || 'Difficulty:'}
          presets={fourTierPresetOptions(Object.keys(DEEP_CAVE_PRESETS))}
          activePresetId={activePresetId}
          customLabel={dict.presets?.custom || 'Custom'}
          testIdPrefix="preset-btn"
          customBadgeTestId="deep-cave-custom-badge"
          onSelectPreset={(presetId) => {
            const preset = DEEP_CAVE_PRESETS[presetId as Exclude<DeepCavePresetId, 'custom'>];
            if (!preset) return;
            const normalized = normalizeDeepCaveSettings(preset);
            onChange({
              ...settings,
              steps: normalized.targetSteps,
              diggers: normalized.numDiggers,
              deepCaveSettings: normalized
            });
          }}
        />
        <AdvancedSettingsAccordion
          title={dict.advancedSettings || 'Advanced Settings'}
          isOpen={showAdvancedDeepCave}
          onToggle={() => setShowAdvancedDeepCave((prev) => !prev)}
          toggleTestId="toggle-advanced-settings"
          knobs={Object.entries(DEEP_CAVE_KNOB_DEFS).map(([key, def]) => {
            const knobKey = key as DeepCaveKnobKey;
            return {
              key,
              label: dict.knobs?.[knobKey] || key,
              value: resolvedDeepCaveSettings[knobKey],
              min: def.min,
              max: def.max,
              step: def.step,
              testId: `knob-${key}`,
              onChange: (rawValue) => {
                const nextDeep = normalizeDeepCaveSettings({
                  ...resolvedDeepCaveSettings,
                  preset: undefined,
                  id: undefined,
                  [knobKey]: Number(rawValue)
                });
                onChange({
                  ...settings,
                  steps: nextDeep.targetSteps,
                  diggers: nextDeep.numDiggers,
                  deepCaveSettings: nextDeep
                });
              }
            };
          })}
        />
      </div>
    );
  }

  if (settings.levelId === 'underground') {
    const resolvedUndergroundSettings: UndergroundSettings = normalizeUndergroundSettings(
      settings.deepCaveSettings || { targetSteps: settings.steps, numDiggers: settings.diggers }
    );
    const activeUndergroundPresetId = detectUndergroundPresetId(resolvedUndergroundSettings);
    return (
      <div className="space-y-3">
        <StarDifficultyPicker
          label={dict.difficultyPreset || 'Difficulty:'}
          presets={fourTierPresetOptions(Object.keys(UNDERGROUND_PRESETS))}
          activePresetId={activeUndergroundPresetId}
          customLabel={dict.presets?.custom || 'Custom'}
          testIdPrefix="underground-preset"
          customBadgeTestId="underground-custom-badge"
          onSelectPreset={(presetId) => {
            const preset = UNDERGROUND_PRESETS[presetId as Exclude<DeepCavePresetId, 'custom'>];
            if (!preset) return;
            const normalized = normalizeUndergroundSettings(preset);
            onChange({
              ...settings,
              steps: normalized.targetSteps,
              diggers: normalized.numDiggers,
              deepCaveSettings: normalized
            });
          }}
        />
        <AdvancedSettingsAccordion
          title={dict.advancedSettings || 'Advanced Settings'}
          isOpen={showAdvancedUnderground}
          onToggle={() => setShowAdvancedUnderground((prev) => !prev)}
          toggleTestId="toggle-underground-advanced-settings"
          knobs={(Object.entries(UNDERGROUND_KNOB_DEFS) as Array<[UndergroundKnobKey, { min: number; max: number; step: number }]>).map(
            ([knobKey, def]) => ({
              key: knobKey,
              label: getKnobLabel(knobKey),
              value: Number(resolvedUndergroundSettings[knobKey]),
              min: def.min,
              max: def.max,
              step: def.step,
              testId: `underground-knob-${knobKey}`,
              onChange: (rawValue) => {
                const nextUg = normalizeUndergroundSettings({
                  ...resolvedUndergroundSettings,
                  preset: undefined,
                  id: undefined,
                  [knobKey]: Number(rawValue)
                });
                onChange({
                  ...settings,
                  steps: nextUg.targetSteps,
                  diggers: nextUg.numDiggers,
                  deepCaveSettings: nextUg
                });
              }
            })
          )}
        />
      </div>
    );
  }

  if (
    settings.levelId === 'underwater' ||
    settings.levelId === 'shipwreck' ||
    settings.levelId === 'shipwreck_v2'
  ) {
    const resolvedSeaSettings = normalizeSeaSettings({
      targetSteps: settings.steps,
      numDiggers: settings.diggers
    });
    const activeSeaPresetId = detectSeaPresetId(resolvedSeaSettings);
    return (
      <div className="space-y-3">
        <StarDifficultyPicker
          label={dict.difficultyPreset || 'Difficulty:'}
          presets={fourTierPresetOptions(Object.keys(SEA_PRESETS))}
          activePresetId={activeSeaPresetId}
          customLabel={dict.presets?.custom || 'Custom'}
          testIdPrefix="sea-preset"
          customBadgeTestId="sea-custom-badge"
          onSelectPreset={(presetId) => {
            const preset = SEA_PRESETS[presetId as Exclude<DeepCavePresetId, 'custom'>];
            if (!preset) return;
            onChange({
              ...settings,
              steps: preset.targetSteps,
              diggers: preset.numDiggers
            });
          }}
        />
        <AdvancedSettingsAccordion
          title={dict.advancedSettings || 'Advanced Settings'}
          isOpen={showAdvancedSea}
          onToggle={() => setShowAdvancedSea((prev) => !prev)}
          toggleTestId="toggle-sea-advanced-settings"
          knobs={(Object.entries(SEA_KNOB_DEFS) as Array<[SeaKnobKey, { min: number; max: number; step: number }]>).map(
            ([knobKey, def]) => ({
              key: knobKey,
              label: getKnobLabel(knobKey),
              value: resolvedSeaSettings[knobKey],
              min: def.min,
              max: def.max,
              step: def.step,
              testId: `sea-knob-${knobKey}`,
              onChange: (rawValue) => {
                const nextSea = normalizeSeaSettings({
                  ...resolvedSeaSettings,
                  [knobKey]: Number(rawValue)
                });
                onChange({
                  ...settings,
                  steps: nextSea.targetSteps,
                  diggers: nextSea.numDiggers
                });
              }
            })
          )}
        />
      </div>
    );
  }

  if (settings.levelId === 'ninja_garden') {
    const resolvedNinja = resolveNinjaGardenSettings(settings.steps, settings.deepCaveSettings || null);
    const activeNinjaPresetId = detectNinjaGardenPresetId(resolvedNinja);
    return (
      <div className="space-y-3">
        <StarDifficultyPicker
          label={dict.difficultyPreset || 'Difficulty:'}
          presets={(Object.keys(NINJA_GARDEN_PRESETS) as NinjaGardenPresetId[]).map((presetId) => ({
            id: presetId,
            label: dict.presets?.[presetId] || presetId,
            subtitle: `⛩️ ${NINJA_GARDEN_PRESETS[presetId].portalSections} · 🥷 ${NINJA_GARDEN_PRESETS[presetId].ninjaCount}`
          }))}
          activePresetId={activeNinjaPresetId}
          customLabel={dict.presets?.custom || 'Custom'}
          testIdPrefix="ninja-preset"
          customBadgeTestId="ninja-custom-badge"
          onSelectPreset={(presetId) => {
            const preset = NINJA_GARDEN_PRESETS[presetId as NinjaGardenPresetId];
            if (!preset) return;
            const normalized = normalizeNinjaGardenSettings(preset);
            onChange({
              ...settings,
              steps: normalized.targetSteps,
              diggers: normalized.critterCount,
              deepCaveSettings: normalized as unknown as Record<string, any>
            });
          }}
        />
        <AdvancedSettingsAccordion
          title={dict.advancedSettings || 'Advanced Settings'}
          isOpen={showAdvancedNinja}
          onToggle={() => setShowAdvancedNinja((prev) => !prev)}
          toggleTestId="toggle-ninja-advanced-settings"
          knobs={(Object.entries(NINJA_GARDEN_KNOB_DEFS) as Array<[NinjaGardenKnobKey, { min: number; max: number; step: number }]>).map(
            ([knobKey, def]) => ({
              key: knobKey,
              label: getKnobLabel(knobKey),
              value: resolvedNinja[knobKey],
              min: def.min,
              max: def.max,
              step: def.step,
              testId: `ninja-knob-${knobKey}`,
              onChange: (rawValue) => {
                const nextNinja = normalizeNinjaGardenSettings({
                  ...resolvedNinja,
                  presetId: undefined,
                  [knobKey]: Number(rawValue)
                });
                onChange({
                  ...settings,
                  steps: nextNinja.targetSteps,
                  diggers: nextNinja.critterCount,
                  deepCaveSettings: nextNinja as unknown as Record<string, any>
                });
              }
            })
          )}
        >
          {(() => {
            const isGoogly = effectiveNinjaEyeStyle === 'googly';
            const eyeStyleTooltip = isGoogly
              ? (dict.gardenEyeStyleGoogly || 'Eye style: Googly eyes (tap for realistic glint)')
              : (dict.gardenEyeStyleGlint || 'Eye style: Realistic glint (tap for googly eyes)');
            return (
              <div className="sm:col-span-2 pt-2 border-t border-stone-700/70 flex items-center justify-between gap-3">
                <span className="text-xs font-bold text-stone-300">
                  {eyeStyleTooltip}
                </span>
                <button
                  type="button"
                  data-testid="ninja-eye-style-toggle"
                  data-eye-style={effectiveNinjaEyeStyle}
                  aria-pressed={isGoogly}
                  title={eyeStyleTooltip}
                  aria-label={eyeStyleTooltip}
                  onClick={handleToggleNinjaEyeStyle}
                  className={`shrink-0 min-w-[44px] min-h-[32px] px-2.5 py-1.5 rounded-full border text-xs font-bold shadow-md flex items-center justify-center transition-colors cursor-pointer ${
                    isGoogly
                      ? 'bg-cyan-950/90 hover:bg-cyan-900/90 border-cyan-300/80 text-cyan-100'
                      : 'bg-slate-900/85 hover:bg-slate-800/90 border-slate-600 text-amber-200'
                  }`}
                >
                  <svg
                    viewBox="0 0 24 12"
                    width="20"
                    height="10"
                    className="pointer-events-none"
                    aria-hidden="true"
                  >
                    {isGoogly ? (
                      <>
                        <circle cx="6.5" cy="6" r="5" fill="#ffffff" stroke="#0f172a" strokeWidth="1.2" />
                        <circle cx="7.8" cy="5.4" r="2.2" fill="#090d16" />
                        <circle cx="7.0" cy="4.6" r="0.7" fill="#ffffff" />
                        <circle cx="17.5" cy="6" r="5" fill="#ffffff" stroke="#0f172a" strokeWidth="1.2" />
                        <circle cx="18.8" cy="5.4" r="2.2" fill="#090d16" />
                        <circle cx="18.0" cy="4.6" r="0.7" fill="#ffffff" />
                      </>
                    ) : (
                      <>
                        <ellipse cx="6.5" cy="6" rx="5.2" ry="2.6" fill="rgba(251, 191, 36, 0.35)" />
                        <path d="M2 6 Q6.5 3.3 11 6 Q6.5 8.4 2 6 Z" fill="#fef9c3" />
                        <circle cx="7.3" cy="5.4" r="0.7" fill="#ffffff" />
                        <ellipse cx="17.5" cy="6" rx="5.2" ry="2.6" fill="rgba(251, 191, 36, 0.35)" />
                        <path d="M13 6 Q17.5 3.3 22 6 Q17.5 8.4 13 6 Z" fill="#fef9c3" />
                        <circle cx="18.3" cy="5.4" r="0.7" fill="#ffffff" />
                      </>
                    )}
                  </svg>
                </button>
              </div>
            );
          })()}
        </AdvancedSettingsAccordion>
      </div>
    );
  }

  if (settings.levelId === 'waterfall_cove') {
    const resolvedWaterfallSettings = normalizeWaterfallSettings({
      targetSteps: settings.steps,
      numDiggers: settings.diggers
    });
    const activeWaterfallPresetId = detectWaterfallPresetId(resolvedWaterfallSettings);
    return (
      <div className="space-y-3">
        <StarDifficultyPicker
          label={dict.difficultyPreset || 'Difficulty:'}
          presets={fourTierPresetOptions(Object.keys(WATERFALL_PRESETS))}
          activePresetId={activeWaterfallPresetId}
          customLabel={dict.presets?.custom || 'Custom'}
          testIdPrefix="waterfall-preset"
          customBadgeTestId="waterfall-custom-badge"
          onSelectPreset={(presetId) => {
            const preset = WATERFALL_PRESETS[presetId as Exclude<DeepCavePresetId, 'custom'>];
            if (!preset) return;
            onChange({
              ...settings,
              steps: preset.targetSteps,
              diggers: preset.numDiggers
            });
          }}
        />
        <AdvancedSettingsAccordion
          title={dict.advancedSettings || 'Advanced Settings'}
          isOpen={showAdvancedRiver}
          onToggle={() => setShowAdvancedRiver((prev) => !prev)}
          toggleTestId="toggle-waterfall-advanced-settings"
          knobs={(Object.entries(WATERFALL_KNOB_DEFS) as Array<[WaterfallKnobKey, { min: number; max: number; step: number }]>).map(
            ([knobKey, def]) => ({
              key: knobKey,
              label: getKnobLabel(knobKey),
              value: resolvedWaterfallSettings[knobKey],
              min: def.min,
              max: def.max,
              step: def.step,
              testId: `waterfall-knob-${knobKey}`,
              onChange: (rawValue) => {
                const nextWf = normalizeWaterfallSettings({
                  ...resolvedWaterfallSettings,
                  [knobKey]: Number(rawValue)
                });
                onChange({
                  ...settings,
                  steps: nextWf.targetSteps,
                  diggers: nextWf.numDiggers
                });
              }
            })
          )}
        />
      </div>
    );
  }

  const resolvedRiverSettings = normalizeRiverSettings({
    targetSteps: settings.steps,
    numDiggers: settings.diggers
  });
  const activeRiverPresetId = detectRiverPresetId(resolvedRiverSettings);
  return (
    <div className="space-y-3">
      <StarDifficultyPicker
        label={dict.difficultyPreset || 'Difficulty:'}
        presets={fourTierPresetOptions(Object.keys(RIVER_PRESETS))}
        activePresetId={activeRiverPresetId}
        customLabel={dict.presets?.custom || 'Custom'}
        testIdPrefix="river-preset"
        customBadgeTestId="river-custom-badge"
        onSelectPreset={(presetId) => {
          const preset = RIVER_PRESETS[presetId as Exclude<DeepCavePresetId, 'custom'>];
          if (!preset) return;
          onChange({
            ...settings,
            steps: preset.targetSteps,
            diggers: preset.numDiggers
          });
        }}
      />
      <AdvancedSettingsAccordion
        title={dict.advancedSettings || 'Advanced Settings'}
        isOpen={showAdvancedRiver}
        onToggle={() => setShowAdvancedRiver((prev) => !prev)}
        toggleTestId="toggle-river-advanced-settings"
        knobs={(Object.entries(RIVER_KNOB_DEFS) as Array<[RiverKnobKey, { min: number; max: number; step: number }]>).map(
          ([knobKey, def]) => ({
            key: knobKey,
            label: getKnobLabel(knobKey),
            value: resolvedRiverSettings[knobKey],
            min: def.min,
            max: def.max,
            step: def.step,
            testId: `river-knob-${knobKey}`,
            onChange: (rawValue) => {
              const nextRiver = normalizeRiverSettings({
                ...resolvedRiverSettings,
                [knobKey]: Number(rawValue)
              });
              onChange({
                ...settings,
                steps: nextRiver.targetSteps,
                diggers: nextRiver.numDiggers
              });
            }
          })
        )}
      />
    </div>
  );
}
