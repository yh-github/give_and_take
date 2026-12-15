import {
  DEEP_CAVE_PRESETS,
  normalizeDeepCaveSettings
} from '../levels/deep_cave/presets.ts';
import {
  UNDERGROUND_PRESETS,
  deriveUndergroundSettingsFromSteps,
  normalizeUndergroundSettings
} from '../levels/cave_shared/presets.ts';
import {
  SEA_PRESETS,
  normalizeSeaSettings
} from '../levels/sea_shared/presets.ts';
import {
  RIVER_PRESETS,
  normalizeRiverSettings
} from '../levels/river_crossing/presets.ts';
import {
  WATERFALL_PRESETS,
  normalizeWaterfallSettings
} from '../levels/waterfall_cove/presets.ts';
import {
  NINJA_GARDEN_PRESETS,
  normalizeNinjaGardenSettings,
  resolveNinjaGardenSettings
} from '../levels/ninja_garden/presets.ts';
import type { ActiveGameSettings } from '../types/index.ts';

export const LEVEL_SETTINGS_STORAGE_KEY = 'give_and_take_level_settings_v1';

const SEA_LEVEL_IDS = new Set(['underwater', 'shipwreck', 'shipwreck_v2']);

/**
 * Returns the canonical "normal" preset settings for a given level ID.
 */
export function getDefaultSettingsForLevel(levelId: string): ActiveGameSettings {
  if (levelId === 'deep_cave') {
    const preset = { ...DEEP_CAVE_PRESETS.normal };
    return {
      levelId,
      steps: preset.targetSteps,
      diggers: preset.numDiggers,
      deepCaveSettings: preset
    };
  }
  if (levelId === 'underground') {
    const preset = { ...UNDERGROUND_PRESETS.normal };
    return {
      levelId,
      steps: preset.targetSteps,
      diggers: preset.numDiggers,
      deepCaveSettings: preset
    };
  }
  if (SEA_LEVEL_IDS.has(levelId)) {
    return {
      levelId,
      steps: SEA_PRESETS.normal.targetSteps,
      diggers: SEA_PRESETS.normal.numDiggers,
      deepCaveSettings: null
    };
  }
  if (levelId === 'river_crossing') {
    return {
      levelId,
      steps: RIVER_PRESETS.normal.targetSteps,
      diggers: RIVER_PRESETS.normal.numDiggers,
      deepCaveSettings: null
    };
  }
  if (levelId === 'waterfall_cove') {
    return {
      levelId,
      steps: WATERFALL_PRESETS.normal.targetSteps,
      diggers: WATERFALL_PRESETS.normal.numDiggers,
      deepCaveSettings: null
    };
  }
  if (levelId === 'ninja_garden') {
    const preset = { ...NINJA_GARDEN_PRESETS.normal };
    return {
      levelId,
      steps: preset.targetSteps,
      diggers: preset.critterCount,
      deepCaveSettings: preset as unknown as Record<string, any>
    };
  }
  return {
    levelId,
    steps: 5,
    diggers: 0,
    deepCaveSettings: null
  };
}

/**
 * Sanitizes and clamps a partial or saved settings object for a specific level.
 */
export function normalizeSettingsForLevel(
  levelId: string,
  raw?: Partial<ActiveGameSettings> | null
): ActiveGameSettings {
  if (!raw || typeof raw !== 'object') {
    return getDefaultSettingsForLevel(levelId);
  }
  if (levelId === 'deep_cave') {
    const normalized = raw.deepCaveSettings
      ? normalizeDeepCaveSettings(raw.deepCaveSettings)
      : normalizeDeepCaveSettings(DEEP_CAVE_PRESETS.normal, {
          ...(raw.steps !== undefined ? { targetSteps: raw.steps } : {}),
          ...(raw.diggers !== undefined ? { numDiggers: raw.diggers } : {})
        });
    return {
      levelId,
      steps: normalized.targetSteps,
      diggers: normalized.numDiggers,
      deepCaveSettings: normalized
    };
  }
  if (levelId === 'underground') {
    const normalized = raw.deepCaveSettings
      ? normalizeUndergroundSettings(raw.deepCaveSettings)
      : deriveUndergroundSettingsFromSteps(raw.steps, raw.diggers ?? null);
    return {
      levelId,
      steps: normalized.targetSteps,
      diggers: normalized.numDiggers,
      deepCaveSettings: normalized
    };
  }
  if (SEA_LEVEL_IDS.has(levelId)) {
    const normalized = normalizeSeaSettings({
      targetSteps: raw.steps,
      numDiggers: raw.diggers
    });
    return {
      levelId,
      steps: normalized.targetSteps,
      diggers: normalized.numDiggers,
      deepCaveSettings: null
    };
  }
  if (levelId === 'river_crossing') {
    const normalized = normalizeRiverSettings({
      targetSteps: raw.steps,
      numDiggers: raw.diggers
    });
    return {
      levelId,
      steps: normalized.targetSteps,
      diggers: normalized.numDiggers,
      deepCaveSettings: null
    };
  }
  if (levelId === 'waterfall_cove') {
    const normalized = normalizeWaterfallSettings({
      targetSteps: raw.steps,
      numDiggers: raw.diggers
    });
    return {
      levelId,
      steps: normalized.targetSteps,
      diggers: normalized.numDiggers,
      deepCaveSettings: null
    };
  }
  if (levelId === 'ninja_garden') {
    const normalized = raw.deepCaveSettings
      ? normalizeNinjaGardenSettings(raw.deepCaveSettings as Record<string, any>)
      : resolveNinjaGardenSettings(raw.steps, null);
    return {
      levelId,
      steps: normalized.targetSteps,
      diggers: normalized.critterCount,
      deepCaveSettings: normalized as unknown as Record<string, any>
    };
  }
  return {
    levelId,
    steps: Number.isFinite(Number(raw.steps)) ? Number(raw.steps) : 5,
    diggers: Number.isFinite(Number(raw.diggers)) ? Number(raw.diggers) : 0,
    deepCaveSettings: null
  };
}

/**
 * Reads all per-level remembered settings from localStorage.
 */
export function loadSavedLevelSettingsMap(): Record<string, Partial<ActiveGameSettings>> {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return {};
    const raw = window.localStorage.getItem(LEVEL_SETTINGS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

/**
 * Returns the last settings used for `levelId`, or the level's "normal" preset if never configured.
 */
export function getSavedSettingsForLevel(levelId: string): ActiveGameSettings {
  const map = loadSavedLevelSettingsMap();
  const saved = map[levelId];
  return saved ? normalizeSettingsForLevel(levelId, saved) : getDefaultSettingsForLevel(levelId);
}

/**
 * Persists the settings used for `settings.levelId` to localStorage.
 */
export function saveSettingsForLevel(settings: ActiveGameSettings): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage || !settings?.levelId) return false;
    const normalized = normalizeSettingsForLevel(settings.levelId, settings);
    const map = loadSavedLevelSettingsMap();
    map[settings.levelId] = normalized;
    window.localStorage.setItem(LEVEL_SETTINGS_STORAGE_KEY, JSON.stringify(map));
    return true;
  } catch {
    return false;
  }
}
