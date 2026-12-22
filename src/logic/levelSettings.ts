import { getLevelSettingsSpec } from '../levels/settingsRegistry.ts';
import type { ActiveGameSettings } from '../types/index.ts';

export const LEVEL_SETTINGS_STORAGE_KEY = 'give_and_take_level_settings_v1';

/**
 * Returns the canonical "normal" preset settings for a given level ID.
 */
export function getDefaultSettingsForLevel(levelId: string): ActiveGameSettings {
  return { levelId, ...getLevelSettingsSpec(levelId).defaults() };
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
  return { levelId, ...getLevelSettingsSpec(levelId).normalize(raw) };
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
