import { MAX_AIR } from '../constants.ts';
import { getLevelRules } from '../levels/rulesRegistry.ts';
import { sanitizePuzzleEntities } from './rules.ts';
import type {
  AutoSaveStatus,
  CampItemState,
  CreateSavePayloadInput,
  HistoryEntryInput,
  ImportStateResult,
  LegacySavePayload,
  LevelRegistry,
  PathHistoryPoint,
  SavedGameState,
  SavedHistoryEntry,
  SavePayload,
  SaveValidationResult,
  SerializedHistoryEntry
} from '../types/index.ts';

export const AUTOSAVE_STORAGE_KEY = 'give_and_take_autosave';
/**
 * 5: Sweet Alien Planet became a trade puzzle (its older saves cannot be loaded: `minSaveVersion`).
 * 4: Sweet Alien Planet became the ice cream level.
 * 3: the engine state moved into `game` / `history` (docs/HEADLESS_ENGINE_PLAN.md Phase 2).
 * 2: Under the Sea's air and merman rules changed (older Under the Sea saves cannot be loaded: `minSaveVersion`).
 */
export const SAVE_STATE_VERSION = 5;

/** The engine's part of a v1/v2 save (or of one of its undo entries), which lived in flat fields. */
interface LegacyEngineFields {
  inventory?: string[];
  campItems?: CampItemState[];
  defeated?: string[];
  unlockedZones?: number[];
  pathHistory?: PathHistoryPoint[];
  isTransformed?: boolean;
  hasUnlockedMerman?: boolean;
  hasDeepTreasure?: boolean;
  ninjaFoundIds?: string[];
}

const ENGINE_FIELDS = ['inventory', 'campItems', 'defeated', 'unlockedZones'] as const;

/**
 * Builds the engine state of a v1/v2 save (or of one of its undo entries) from its flat fields. The hero, form
 * and level flags are informational here: the View still owns them and re-syncs them into the engine.
 */
export function gameStateFromLegacyFields(fields: LegacyEngineFields, startItems: readonly string[] = []): SavedGameState {
  const last = fields.pathHistory?.[fields.pathHistory.length - 1];
  const levelState: Record<string, unknown> = {
    hasUnlockedMerman: Boolean(fields.hasUnlockedMerman || fields.isTransformed),
    hasDeepTreasure: Boolean(fields.hasDeepTreasure)
  };
  if (Array.isArray(fields.ninjaFoundIds)) levelState.ninjaFoundIds = [...fields.ninjaFoundIds];
  return {
    inventory: Array.isArray(fields.inventory) ? [...fields.inventory] : [...startItems],
    campItems: Array.isArray(fields.campItems) ? fields.campItems.map(ci => ({ ...ci })) : [],
    defeated: Array.isArray(fields.defeated) ? [...fields.defeated] : [],
    unlockedZones: Array.isArray(fields.unlockedZones) ? [...fields.unlockedZones] : [1],
    ...(last ? { hero: { x: last.x, y: last.y, zone: last.zone ?? 1, form: fields.isTransformed ? 'merman' : 'human' } } : {}),
    levelState
  };
}

/** An undo entry's View part: everything but the engine's fields, with `inkFogEntities` as an array. */
function viewPartOf(entry: HistoryEntryInput | SerializedHistoryEntry): SerializedHistoryEntry {
  const view: Record<string, unknown> = { ...entry };
  for (const key of ENGINE_FIELDS) delete view[key];
  const fog = entry.inkFogEntities;
  view.inkFogEntities = Array.isArray(fog) ? [...fog] : fog instanceof Set ? Array.from(fog) : [];
  return view as SerializedHistoryEntry;
}

/** A v1/v2 `historyStack` entry as a v3 undo entry. */
function historyEntryFromLegacy(entry: HistoryEntryInput | SerializedHistoryEntry): SavedHistoryEntry {
  return { game: gameStateFromLegacyFields(entry as LegacyEngineFields), view: viewPartOf(entry) };
}

/**
 * Brings a save of any version to the current format. v1/v2 saves kept the backpack, camp items, defeated set
 * and zones (and the same in every undo entry) as flat fields; they move into `game` and `history`.
 * The payload is not modified; a current save is returned as is.
 */
export function migrateSavePayload(payload: SavePayload | LegacySavePayload): SavePayload {
  const candidate = payload as Partial<SavePayload> & Partial<LegacySavePayload>;
  if (candidate.game && Array.isArray(candidate.history)) return payload as SavePayload;
  const legacy = payload as LegacySavePayload;
  const rest: Record<string, unknown> = { ...legacy };
  for (const key of [...ENGINE_FIELDS, 'historyStack'] as const) delete rest[key];
  return {
    ...(rest as Omit<SavePayload, 'game' | 'history'>),
    game: gameStateFromLegacyFields(legacy, legacy.puzzle?.startItems ?? []),
    history: (Array.isArray(legacy.historyStack) ? legacy.historyStack : []).map(historyEntryFromLegacy)
  };
}

/** A loaded (already validated) save in the current format, with its puzzle entities sanitized. */
function sanitizeLoadedSaveState(
  loaded: SavePayload | LegacySavePayload,
  levelDictionary: LevelRegistry | null = null
): SavePayload {
  const state = migrateSavePayload(loaded);
  if (state.puzzle && Array.isArray(state.puzzle.puzzleEntities)) {
    const levelItems = levelDictionary?.[state.levelId]?.items || [];
    state.puzzle.puzzleEntities = sanitizePuzzleEntities(state.puzzle.puzzleEntities, levelItems);
  }
  return state;
}

/**
 * Creates a clean, serializable game state payload.
 * When `compact` is true (used for procedural autosaves), bulky puzzle geometry
 * and entities are omitted and regenerated deterministically from seed + settings.
 */
export function createSavePayload({
  levelId,
  targetSteps,
  numDiggers,
  puzzle,
  seed = null,
  settings = null,
  generatorVersion = null,
  compact = false,
  game,
  history,
  inventory = [],
  unlockedZones = [1],
  defeated = [],
  pathHistory = [],
  historyStack = [],
  campItems = [],
  buriedEntities = [],
  litBraziers = [],
  ninjaFoundIds = [],
  ninjaPortalPlaced = {},
  ninjaPortalOrientations = {},
  ninjaAdaptationMoves = 0,
  exploredPolygons = [],
  exploredEntityIds = [],
  exploredBrazierIds = [],
  air = MAX_AIR,
  isTransformed = false,
  hasUnlockedMerman = false,
  hasDeepTreasure = false,
  envItemState = 'active',
  envItemCaughtPos = { x: 50, y: 50 },
  dolphinState = 'idle_surface',
  dolphinYPos = 16,
  lightingSettings = null,
  debugMode = false,
  inkFogEntities = [],
  gameMode,
  campaignNodeId = null,
  campaignDifficulty = null
}: CreateSavePayloadInput): SavePayload {
  const savedGame: SavedGameState =
    game ??
    gameStateFromLegacyFields({
      inventory: Array.isArray(inventory) ? inventory : [],
      campItems: Array.isArray(campItems) ? campItems : [],
      defeated: Array.isArray(defeated) ? defeated : [],
      unlockedZones: Array.isArray(unlockedZones) ? unlockedZones : [1],
      pathHistory,
      isTransformed,
      hasUnlockedMerman,
      hasDeepTreasure,
      ninjaFoundIds
    });
  const savedHistory: SavedHistoryEntry[] = (history ?? (historyStack || []).map(historyEntryFromLegacy))
    .slice(-30)
    .map(entry => ({ game: entry.game, view: viewPartOf(entry.view) }));

  const sanitizedInkFog = Array.isArray(inkFogEntities)
    ? inkFogEntities
    : inkFogEntities instanceof Set
      ? Array.from(inkFogEntities)
      : [];

  const resolvedSeed = seed ?? puzzle?.seed ?? null;
  const resolvedSettings = settings ?? puzzle?.settings ?? null;
  const resolvedGenVersion =
    generatorVersion ??
    puzzle?.generatorVersion ??
    getLevelRules(levelId).generatorVersion ??
    null;

  return {
    version: SAVE_STATE_VERSION,
    savedAt: new Date().toISOString(),
    levelId,
    targetSteps: Number(targetSteps) || 5,
    numDiggers: Number(numDiggers) || 0,
    ...(resolvedSeed !== null && resolvedSeed !== undefined ? { seed: resolvedSeed } : {}),
    ...(resolvedSettings ? { settings: resolvedSettings } : {}),
    ...(resolvedGenVersion !== null && resolvedGenVersion !== undefined
      ? { generatorVersion: resolvedGenVersion }
      : {}),
    puzzle: (!compact && puzzle)
      ? {
          puzzleEntities: puzzle.puzzleEntities || [],
          goalEntityId: puzzle.goalEntityId,
          startItems: puzzle.startItems || [],
          solution: puzzle.solution || [],
          levelId: puzzle.levelId || levelId,
          ...(puzzle.seed !== undefined ? { seed: puzzle.seed } : {}),
          ...(puzzle.settings ? { settings: puzzle.settings } : {}),
          ...(puzzle.generatorVersion !== undefined ? { generatorVersion: puzzle.generatorVersion } : {}),
          ...(puzzle.geometry ? { geometry: puzzle.geometry } : {}),
          ...(puzzle.boatOfferedItem ? { boatOfferedItem: puzzle.boatOfferedItem } : {}),
          ...(puzzle.boatOfferedItems ? { boatOfferedItems: puzzle.boatOfferedItems } : {}),
          ...(puzzle.boatTradeMap ? { boatTradeMap: puzzle.boatTradeMap } : {}),
          ...(puzzle.safeBoatItems ? { safeBoatItems: puzzle.safeBoatItems } : {})
        }
      : null,
    game: savedGame,
    history: savedHistory,
    pathHistory: Array.isArray(pathHistory) ? [...pathHistory] : [],
    buriedEntities: Array.isArray(buriedEntities) ? [...buriedEntities] : [],
    litBraziers: Array.isArray(litBraziers) ? [...litBraziers] : [],
    ...(Array.isArray(ninjaFoundIds) && ninjaFoundIds.length > 0 ? { ninjaFoundIds: [...ninjaFoundIds] } : {}),
    ...(ninjaPortalPlaced && Object.keys(ninjaPortalPlaced).length > 0 ? { ninjaPortalPlaced: { ...ninjaPortalPlaced } } : {}),
    ...(ninjaPortalOrientations && Object.keys(ninjaPortalOrientations).length > 0 ? { ninjaPortalOrientations: { ...ninjaPortalOrientations } } : {}),
    ...(ninjaAdaptationMoves ? { ninjaAdaptationMoves } : {}),
    ...(Array.isArray(exploredPolygons) && exploredPolygons.length > 0 ? { exploredPolygons: [...exploredPolygons] } : {}),
    ...(Array.isArray(exploredEntityIds) && exploredEntityIds.length > 0 ? { exploredEntityIds: [...exploredEntityIds] } : {}),
    ...(Array.isArray(exploredBrazierIds) && exploredBrazierIds.length > 0 ? { exploredBrazierIds: [...exploredBrazierIds] } : {}),
    air: air ?? MAX_AIR,
    isTransformed: Boolean(isTransformed),
    hasUnlockedMerman: Boolean(hasUnlockedMerman || isTransformed),
    hasDeepTreasure: Boolean(hasDeepTreasure),
    envItemState: envItemState || 'active',
    envItemCaughtPos: envItemCaughtPos || { x: 50, y: 50 },
    dolphinState: dolphinState || 'idle_surface',
    dolphinYPos: typeof dolphinYPos === 'number' ? dolphinYPos : 16,
    lightingSettings: lightingSettings ? { ...lightingSettings } : null,
    debugMode: Boolean(debugMode),
    inkFogEntities: sanitizedInkFog,
    ...(gameMode ? { gameMode } : {}),
    ...(campaignNodeId ? { campaignNodeId } : {}),
    ...(campaignDifficulty ? { campaignDifficulty } : {})
  };
}

/**
 * Validates a loaded save state object.
 */
export function validateSaveState(
  data: unknown,
  levelDictionary: LevelRegistry | null = null
): SaveValidationResult {
  if (!data || typeof data !== 'object') {
    return { valid: false, error: 'Save data is empty or invalid.' };
  }

  const candidate = data as Record<string, any>;

  if (!candidate.levelId || typeof candidate.levelId !== 'string') {
    return { valid: false, error: 'Missing or invalid level identifier.' };
  }

  if (levelDictionary && !levelDictionary[candidate.levelId]) {
    return { valid: false, error: `Unknown realm: ${candidate.levelId}` };
  }

  const rules = getLevelRules(candidate.levelId);
  if ((candidate.version ?? 1) < (rules.minSaveVersion ?? 0)) {
    return {
      valid: false,
      versionMismatch: true,
      error: `${levelDictionary?.[candidate.levelId]?.name ?? candidate.levelId} save version mismatch (save: ${candidate.version ?? 1}, current: ${SAVE_STATE_VERSION}).`
    };
  }

  const isCompactProceduralSave = Boolean(
    !candidate.puzzle &&
    rules.regeneratesFromSeed &&
    candidate.seed !== undefined &&
    candidate.seed !== null &&
    candidate.settings
  );

  if (isCompactProceduralSave) {
    if (candidate.generatorVersion !== rules.generatorVersion) {
      return {
        valid: false,
        versionMismatch: true,
        error: `Procedural generator version mismatch (save: ${candidate.generatorVersion}, current: ${rules.generatorVersion}).`
      };
    }
  } else {
    if (!candidate.puzzle || typeof candidate.puzzle !== 'object') {
      return { valid: false, error: 'Missing puzzle structure in save data.' };
    }

    if (!Array.isArray(candidate.puzzle.puzzleEntities) || candidate.puzzle.puzzleEntities.length === 0) {
      return { valid: false, error: 'Save data has no puzzle entities.' };
    }

    if (!candidate.puzzle.goalEntityId) {
      return { valid: false, error: 'Save data is missing goal entity.' };
    }
  }

  // v3+ keeps the backpack in `game`; v1/v2 kept it at the top level (migrated on load).
  const inventory = candidate.game && typeof candidate.game === 'object' ? candidate.game.inventory : candidate.inventory;
  if (!Array.isArray(inventory)) {
    return { valid: false, error: 'Inventory data is not an array.' };
  }

  if (!Array.isArray(candidate.pathHistory) || candidate.pathHistory.length === 0) {
    return { valid: false, error: 'Missing player path history.' };
  }

  return { valid: true };
}

/**
 * Saves payload to localStorage under the autosave key.
 */
export function saveToAutoSave(payload: SavePayload): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    const json = JSON.stringify(payload);
    window.localStorage.setItem(AUTOSAVE_STORAGE_KEY, json);
    return true;
  } catch (err) {
    console.warn('Failed to write autosave to localStorage:', err);
    return false;
  }
}

/**
 * Reads and validates autosave from localStorage, returning both the parsed state
 * and whether a generator version mismatch invalidated a procedural cave save.
 */
export function getAutoSaveWithStatus(levelDictionary: LevelRegistry | null = null): AutoSaveStatus {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { state: null, versionMismatch: false };
    }
    const raw = window.localStorage.getItem(AUTOSAVE_STORAGE_KEY);
    if (!raw) return { state: null, versionMismatch: false };

    const parsed = JSON.parse(raw) as SavePayload;
    const validation = validateSaveState(parsed, levelDictionary);
    if (!validation.valid) {
      console.warn('Invalid autosave in storage:', validation.error);
      return { state: null, versionMismatch: Boolean(validation.versionMismatch) };
    }
    return { state: sanitizeLoadedSaveState(parsed, levelDictionary), versionMismatch: false };
  } catch (err) {
    console.warn('Failed to read autosave from localStorage:', err);
    return { state: null, versionMismatch: false };
  }
}

/**
 * Reads and validates autosave from localStorage.
 */
export function getAutoSave(levelDictionary: LevelRegistry | null = null): SavePayload | null {
  return getAutoSaveWithStatus(levelDictionary).state;
}

/**
 * Clears autosave from localStorage.
 */
export function clearAutoSave(): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.removeItem(AUTOSAVE_STORAGE_KEY);
  } catch (err) {
    console.warn('Failed to clear autosave from localStorage:', err);
  }
}

/**
 * Converts a save payload to formatted JSON string for export.
 */
export function exportStateToString(payload: SavePayload): string {
  return JSON.stringify(payload, null, 2);
}

/**
 * Parses and validates an exported string.
 */
export function importStateFromString(
  rawString: string,
  levelDictionary: LevelRegistry | null = null
): ImportStateResult {
  if (!rawString || typeof rawString !== 'string') {
    return { success: false, error: 'Input must be a non-empty string.' };
  }

  try {
    const parsed = JSON.parse(rawString.trim()) as SavePayload;
    const validation = validateSaveState(parsed, levelDictionary);
    if (!validation.valid) {
      return {
        success: false,
        versionMismatch: Boolean(validation.versionMismatch),
        error: validation.error
      };
    }
    return { success: true, state: sanitizeLoadedSaveState(parsed, levelDictionary) };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { success: false, error: `JSON Parse error: ${message}` };
  }
}
