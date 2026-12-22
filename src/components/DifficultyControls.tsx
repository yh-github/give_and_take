import React, { useState, type ReactNode } from 'react';
import { getLevelSettingsSpec } from '../levels/settingsRegistry.ts';
import {
  readSavedNinjaEyeStyle,
  toggleNinjaEyeStyle,
  writeSavedNinjaEyeStyle,
  type EyeStyleId
} from '../levels/ninja_garden/eyeOverlays.tsx';
import type { ActiveGameSettings, TranslationDictionary } from '../types/index.ts';

export interface PresetOption {
  id: string;
  label: string;
  subtitle?: string;
}

export interface KnobItem {
  key: string;
  label: string;
  value: number;
  /** Shown instead of the number. */
  valueLabel?: string;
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
                <span className="text-amber-400 font-mono shrink-0">{knob.valueLabel ?? knob.value}</span>
              </span>
              <input
                type="range"
                min={knob.min}
                max={knob.max}
                step={knob.step}
                data-testid={knob.testId}
                value={knob.value}
                aria-valuetext={knob.valueLabel}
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
  return { ...settings, ...getLevelSettingsSpec(settings.levelId).resolveForSubmit?.(settings) };
}

interface NinjaEyeStyleControlProps {
  dict: TranslationDictionary;
  eyeStyle: EyeStyleId;
  onToggle: () => void;
}

function NinjaEyeStyleControl({ dict, eyeStyle, onToggle }: NinjaEyeStyleControlProps) {
  const isGoogly = eyeStyle === 'googly';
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
        data-eye-style={eyeStyle}
        aria-pressed={isGoogly}
        title={eyeStyleTooltip}
        aria-label={eyeStyleTooltip}
        onClick={onToggle}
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
}

export function LevelDifficultyEditor({
  settings,
  onChange,
  dict,
  ninjaEyeStyle,
  onToggleNinjaEyeStyle
}: LevelDifficultyEditorProps) {
  /** The levels whose advanced settings are open, by toggle. */
  const [openAdvanced, setOpenAdvanced] = useState<Record<string, boolean>>({});
  const [localNinjaEyeStyle, setLocalNinjaEyeStyle] = useState<EyeStyleId>(() => readSavedNinjaEyeStyle());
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

  const { editor } = getLevelSettingsSpec(settings.levelId);
  const { testIds } = editor;
  const { presetId: activePresetId, values } = editor.read(settings);

  const getKnobLabel = (knobKey: string): string => {
    if (knobKey === 'numDiggers') return dict.diggersMemory || dict.knobs?.[knobKey] || knobKey;
    if (knobKey === 'targetSteps') return dict.knobs?.[knobKey] || dict.minQuestChain || knobKey;
    return dict.knobs?.[knobKey as keyof typeof dict.knobs] || knobKey;
  };

  return (
    <div className="space-y-3">
      <StarDifficultyPicker
        label={dict.difficultyPreset || 'Difficulty:'}
        presets={editor.presets.map((preset) => ({
          ...preset,
          label: dict.presets?.[preset.id as keyof typeof dict.presets] || preset.id
        }))}
        activePresetId={activePresetId}
        customLabel={dict.presets?.custom || 'Custom'}
        testIdPrefix={testIds.preset}
        customBadgeTestId={testIds.customBadge}
        onSelectPreset={(presetId) => {
          const next = editor.applyPreset(presetId);
          if (next) onChange({ ...settings, ...next });
        }}
      />
      <AdvancedSettingsAccordion
        title={dict.advancedSettings || 'Advanced Settings'}
        isOpen={Boolean(openAdvanced[testIds.toggle])}
        onToggle={() => setOpenAdvanced((prev) => ({ ...prev, [testIds.toggle]: !prev[testIds.toggle] }))}
        toggleTestId={testIds.toggle}
        knobs={editor.knobs.map(({ key, min, max, step, choice }) => {
          const apply = (value: number) => onChange({ ...settings, ...editor.applyKnob(settings, key, value) });
          const testId = `${testIds.knob}-${key}`;
          if (choice) {
            // The slider moves between the options by position.
            const index = Math.max(0, choice.options.findIndex((o) => o.value === values[key]));
            const { presetId } = choice.options[index];
            return {
              key,
              label: getKnobLabel(choice.labelKey),
              value: index,
              valueLabel: dict.presets?.[presetId] || presetId,
              min: 0,
              max: choice.options.length - 1,
              step: 1,
              testId,
              onChange: (rawValue) => apply(choice.options[Number(rawValue)].value)
            };
          }
          return {
            key, label: getKnobLabel(key), value: values[key], min, max, step, testId,
            onChange: (rawValue) => apply(Number(rawValue))
          };
        })}
      >
        {editor.hasNinjaEyeStyle && (
          <NinjaEyeStyleControl
            dict={dict}
            eyeStyle={ninjaEyeStyle ?? localNinjaEyeStyle}
            onToggle={handleToggleNinjaEyeStyle}
          />
        )}
      </AdvancedSettingsAccordion>
    </div>
  );
}
