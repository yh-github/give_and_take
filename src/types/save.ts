import type { Point2D, ProceduralGeometry } from './geometry.ts';
import type { PortalStoneOrientation, PuzzleEntity } from './entities.ts';
import type { DeepCaveSettings, PuzzleData, SolutionStep } from './level.ts';
import type { CampaignNodeId, CampaignPresetId, GameMode } from './campaign.ts';

/**
 * Persistence, autosave, and export/import domain types.
 */

export interface CampItemState {
  uid: string | number;
  id: string;
  x: number;
  y: number;
  zone?: number;
  isFloating?: boolean;
  isSunken?: boolean;
  inChest?: boolean;
}

export interface LightingSettings {
  radius: number;
  blur: number;
  darknessColor: string;
  darknessOpacity: number;
  ambientColor: string;
  ambientOpacity: number;
  flicker?: number;
  flickerIntensity?: number;
  torchRadius?: number;
  [key: string]: unknown;
}

export interface PathHistoryPoint extends Point2D {
  zone?: number;
  depth?: number;
}

export interface HistoryEntryInput {
  inventory?: string[];
  defeated?: string[];
  pathHistory?: PathHistoryPoint[];
  envItemState?: string;
  unlockedZones?: number[];
  campItems?: CampItemState[];
  buriedEntities?: string[];
  litBraziers?: string[];
  ninjaFoundIds?: string[];
  ninjaPortalPlaced?: Record<number, string>;
  ninjaPortalOrientations?: Record<number, PortalStoneOrientation>;
  ninjaAdaptationMoves?: number;
  exploredPolygons?: string[];
  exploredEntityIds?: string[];
  exploredBrazierIds?: string[];
  air?: number;
  isTransformed?: boolean;
  hasUnlockedMerman?: boolean;
  hasDeepTreasure?: boolean;
  inkFogEntities?: Set<string> | string[];
  dolphinState?: string;
  dolphinYPos?: number;
  [key: string]: unknown;
}

/**
 * The View's part of a saved undo step. Saves from before the engine owned them also have `air`, `litBraziers`,
 * `dolphinState`, `dolphinYPos` and the garden's `ninjaAdaptationMoves`, `ninjaHidingSlots` and `ninjaCritters`
 * here, and in those saves these are the true values (`restoreSavedGame`).
 */
export interface SerializedHistoryEntry {
  inventory?: string[];
  defeated?: string[];
  pathHistory?: PathHistoryPoint[];
  envItemState?: string;
  unlockedZones?: number[];
  campItems?: CampItemState[];
  buriedEntities?: string[];
  litBraziers?: string[];
  ninjaFoundIds?: string[];
  ninjaPortalPlaced?: Record<number, string>;
  ninjaPortalOrientations?: Record<number, PortalStoneOrientation>;
  ninjaAdaptationMoves?: number;
  exploredPolygons?: string[];
  exploredEntityIds?: string[];
  exploredBrazierIds?: string[];
  air?: number;
  isTransformed?: boolean;
  hasUnlockedMerman?: boolean;
  hasDeepTreasure?: boolean;
  inkFogEntities: string[];
  dolphinState?: string;
  dolphinYPos?: number;
  [key: string]: unknown;
}

/**
 * The engine's `GameState` as stored in a save (v3+), without the puzzle, level id, seed and settings that
 * the payload already carries. Fields other than the four collections are optional so older saves can be
 * migrated (they default like a new game).
 */
export interface SavedGameState {
  inventory: string[];
  campItems: CampItemState[];
  defeated: string[];
  unlockedZones: number[];
  hero?: { x: number; y: number; zone: number; form?: 'human' | 'merman' };
  levelState?: Record<string, unknown>;
  rng?: { seed: number; state: number };
  uidCounter?: number;
  clockMs?: number;
  status?: 'playing' | 'won' | 'lost';
  outcome?: string | null;
}

/** One undo step in a save (v3+): the engine state plus what the View still owns. */
export interface SavedHistoryEntry {
  game: SavedGameState;
  view: SerializedHistoryEntry;
}

export interface SerializedPuzzleSnapshot {
  puzzleEntities: PuzzleEntity[];
  goalEntityId: string;
  startItems: string[];
  solution: SolutionStep[];
  levelId: string;
  seed?: string | number | null;
  settings?: DeepCaveSettings | Record<string, unknown> | null;
  generatorVersion?: number | null;
  geometry?: ProceduralGeometry;
  boatOfferedItem?: string;
  boatOfferedItems?: string[];
  boatTradeMap?: Record<string, string>;
  safeBoatItems?: string[];
}

export interface CreateSavePayloadInput {
  levelId: string;
  targetSteps?: number;
  numDiggers?: number;
  puzzle?: PuzzleData | null;
  seed?: string | number | null;
  settings?: DeepCaveSettings | Record<string, unknown> | null;
  generatorVersion?: number | null;
  compact?: boolean;
  /** The engine state (the game passes this). Without it, one is built from the fields below. */
  game?: SavedGameState;
  /** The undo stack, oldest first (the game passes this). Without it, one is built from `historyStack`. */
  history?: SavedHistoryEntry[];
  inventory?: string[];
  unlockedZones?: number[];
  defeated?: string[];
  pathHistory?: PathHistoryPoint[];
  historyStack?: HistoryEntryInput[];
  campItems?: CampItemState[];
  buriedEntities?: string[];
  litBraziers?: string[];
  ninjaFoundIds?: string[];
  ninjaPortalPlaced?: Record<number, string>;
  ninjaPortalOrientations?: Record<number, PortalStoneOrientation>;
  ninjaAdaptationMoves?: number;
  exploredPolygons?: string[];
  exploredEntityIds?: string[];
  exploredBrazierIds?: string[];
  air?: number;
  isTransformed?: boolean;
  hasUnlockedMerman?: boolean;
  hasDeepTreasure?: boolean;
  envItemState?: string;
  envItemCaughtPos?: Point2D;
  dolphinState?: string;
  dolphinYPos?: number;
  lightingSettings?: LightingSettings | null;
  debugMode?: boolean;
  inkFogEntities?: string[] | Set<string>;
  gameMode?: GameMode;
  campaignNodeId?: CampaignNodeId | null;
  campaignDifficulty?: CampaignPresetId | null;
}

export interface SavePayload {
  version: number;
  savedAt: string;
  levelId: string;
  targetSteps: number;
  numDiggers: number;
  seed?: string | number;
  settings?: DeepCaveSettings | Record<string, unknown>;
  generatorVersion?: number;
  puzzle: SerializedPuzzleSnapshot | null;
  /** The engine state: backpack, camp chest and world items, progress, zones (v3+). */
  game: SavedGameState;
  /** The undo stack, oldest first, at most the last 30 steps (v3+). */
  history: SavedHistoryEntry[];
  // ─── What the View still owns (moves into `game` with Phases 3–5) ───
  pathHistory: PathHistoryPoint[];
  buriedEntities: string[];
  litBraziers?: string[];
  ninjaFoundIds?: string[];
  ninjaPortalPlaced?: Record<number, string>;
  ninjaPortalOrientations?: Record<number, PortalStoneOrientation>;
  ninjaAdaptationMoves?: number;
  exploredPolygons?: string[];
  exploredEntityIds?: string[];
  exploredBrazierIds?: string[];
  air: number;
  isTransformed: boolean;
  hasUnlockedMerman?: boolean;
  hasDeepTreasure: boolean;
  envItemState: string;
  envItemCaughtPos: Point2D;
  dolphinState: string;
  dolphinYPos: number;
  lightingSettings: LightingSettings | null;
  debugMode: boolean;
  inkFogEntities: string[];
  gameMode?: GameMode;
  campaignNodeId?: CampaignNodeId | null;
  campaignDifficulty?: CampaignPresetId | null;
}

/**
 * A v1/v2 save: the engine's fields lived at the top level and in each `historyStack` entry. Loading migrates
 * it to the current `SavePayload` (`migrateSavePayload`).
 */
export interface LegacySavePayload extends Omit<SavePayload, 'game' | 'history'> {
  inventory: string[];
  unlockedZones: number[];
  defeated: string[];
  campItems: CampItemState[];
  historyStack: SerializedHistoryEntry[];
}

export interface SaveValidationResult {
  valid: boolean;
  error?: string;
  versionMismatch?: boolean;
}

export interface AutoSaveStatus {
  state: SavePayload | null;
  versionMismatch: boolean;
}

export interface ImportStateResult {
  success: boolean;
  state?: SavePayload;
  error?: string;
  versionMismatch?: boolean;
}
