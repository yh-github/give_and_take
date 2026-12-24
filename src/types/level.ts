import type {
  ObstacleSegment,
  Point2D,
  ProceduralGeometry
} from './geometry.ts';
import type {
  EntityTemplate,
  ItemDefinition,
  MapNode,
  PuzzleEntityArray,
  RequirementType,
  SceneryNode
} from './entities.ts';

/**
 * Level configuration, solver, and puzzle generation types.
 */

export type LevelId =
  | 'home_village'
  | 'home_island'
  | 'river_ride'
  | 'waterfall_cove'
  | 'underground'
  | 'underwater'
  | 'deep_cave'
  | 'shipwreck'
  | 'shipwreck_v2'
  | 'ninja_garden'
  | 'sweet_alien_planet'
  | (string & {});

export type DarknessType = 'horizontal' | 'radial';

export type CampChestTheme = 'raft' | 'tent' | 'anchor' | 'pavilion';

export interface CampChestOverride {
  icon?: string;
  titleKey?: string;
  fallbackTitle?: string;
  theme?: CampChestTheme;
}

export interface LevelMechanics {
  hasFish?: boolean;
  hasSchoolsOfFish?: boolean;
  gatekeeperId?: string;
  darknessType?: DarknessType;
  isCaveType?: boolean;
  hasPickaxe?: boolean;
  hasDarkness?: boolean;
  hasFog?: boolean;
  hasNinjas?: boolean;
  hasEyeAdaptation?: boolean;
  hasCampChest?: boolean;
  campChest?: CampChestOverride;
  isVertical?: boolean;
  useIsotropicCoords?: boolean;
  supportsProceduralWorker?: boolean;
  nextLevelId?: LevelId;
  hasTransformation?: boolean;
  startsTransformed?: boolean;
  hasAir?: boolean;
  maxAir?: number;
  hasWalls?: boolean;
  allowFreeMovement?: boolean;
  hasMurkyWater?: boolean;
  heroBobs?: boolean;
  screens?: number;
  screensX?: number;
  yScaleOverride?: number;
  /** How far the view may scroll past the bottom of a vertical map (percent of the map height). */
  bottomOverscrollPct?: number;
  /** Surface Y threshold below which the hero counts as already at camp (open-water levels). */
  campArrivalMaxY?: number;
  /** The hero walks over hills and round obstacles that the level's `WorldStageComponent` knows. */
  walksTerrain?: boolean;
  /** Uses the two-stage river crossing puzzle chain in the generic generator. */
  useRiverCrossingChain?: boolean;
  /** The first level a player meets: free items may lie next to whoever wants them. */
  isTutorial?: boolean;
  [key: string]: unknown;
}

export type DeepCavePresetId = 'easy' | 'normal' | 'hard' | 'expert' | 'custom';

export interface DeepCaveSettings {
  targetSteps: number;
  rows: number;
  cols: number;
  branchingFactor: number;
  spurCount: number;
  decoyCount: number;
  pickaxeSurplus: number;
  maxBacktracks: number;
  maxBacktrackRows: number;
  numDiggers: number;
  encounterCount: number;
  torchRadius: number;
  [key: string]: unknown;
}

export interface SolutionStep {
  entityId?: string;
  segmentIndex?: number;
  itemId?: string;
  usedItems?: string[];
  reqType?: RequirementType;
  isReturnTrip?: boolean;
  isEnvironmentAction?: boolean;
  isBoatTrade?: boolean;
  reqItem?: string;
  /** What to pick in the mini-game this step opens (Sweet Alien Planet: the buckets, in order). */
  picks?: string[];
}

export interface SolverResult {
  inv: string[];
  def: string[];
  path: SolutionStep[];
  steps: number;
  transformed: boolean;
  unlockedMerman?: boolean;
  hasTreasure: boolean;
}

export interface SolverOptions {
  boatOfferedItem?: string | null;
  boatOfferedItems?: string[];
  boatTradeMap?: Record<string, string>;
  maxStates?: number;
  initialDef?: string[];
  initialTransformed?: boolean;
  initialUnlockedMerman?: boolean;
  initialHasTreasure?: boolean;
  /** The rest of the level state to start from, e.g. the stones already placed in the Moon Gate. */
  initialLevelState?: Record<string, unknown>;
  mustPeekRockIds?: readonly string[];
  maxUnique?: number;
}

export type PuzzleDifficultyTier =
  | 'unsolvable'
  | 'trivial'
  | 'easy'
  | 'moderate'
  | 'challenging'
  | 'hard';

export interface PuzzleDifficultyReport {
  solvable: boolean;
  steps: number;
  score: number;
  tier: PuzzleDifficultyTier;
  greedySolvable: boolean;
  greedyTrapCount: number;
  fatalTrapCount: number;
  suboptimalTrapCount: number;
  choiceForkCount: number;
  backtrackCount: number;
  maxBacktrackRows: number;
  remoteDepCount: number;
  multiReqGateCount: number;
  peakInventory: number;
}

export interface AssessDifficultyOptions extends SolverOptions {
  solution?: SolverResult | null;
  campPos?: Point2D;
  rowHeight?: number;
  maxProbeStates?: number;
  skipTrapProbes?: boolean;
}

/** What it took to generate a puzzle (recorded by `src/logic/generationDiagnostics.ts`). */
export interface GenerationDiagnostics {
  /** Candidates the level generator started building, over all wrapper retries. */
  attempts: number;
  solverCalls: number;
  /** Solver calls that found no solution. */
  rejectedSolves: number;
  /** Finished puzzles `generateLevelPuzzle` replaced because a free item lay next to its consumer. */
  wrapperRetries: number;
  repairs: Array<{ id: string; count: number }>;
}

/** Level-specific generator notes plus the common `generation` block. */
export type PuzzleDiagnostics = Record<string, unknown> & { generation?: GenerationDiagnostics };

export interface PuzzleData {
  startItems: string[];
  puzzleEntities: PuzzleEntityArray;
  goalEntityId: string;
  solution: SolutionStep[];
  steps?: number;
  levelId?: string;
  seed?: string | number | null;
  settings?: DeepCaveSettings | Record<string, unknown> | null;
  generatorVersion?: number | null;
  geometry?: ProceduralGeometry | null;
  boatOfferedItem?: string | null;
  boatOfferedItems?: string[];
  boatTradeMap?: Record<string, string>;
  safeBoatItems?: string[];
  difficulty?: PuzzleDifficultyReport;
  diagnostics?: PuzzleDiagnostics;
}

export interface LevelPrototype {
  id: string;
  icon: string;
  label: { he: string; en: string };
  Game: any;
}

export interface LevelDefinition {
  id: LevelId;
  name: string;
  /** Its picture in the level menu. */
  icon: string;
  /** Replaced by a newer level: still playable, from the menu's sub-menu for older levels. */
  isLegacy?: boolean;
  /** Small games that were tried out before they became part of this level. The legacy sub-menu offers them. */
  prototypes?: readonly LevelPrototype[];
  items: ItemDefinition[];
  entities: EntityTemplate[];
  mapNodes: MapNode[];
  sceneryNodes?: SceneryNode[];
  campPos: Point2D & { depth?: number };
  mechanics: LevelMechanics;
  specialEntityTemplate?: string;
  presets?: Record<string, Record<string, any>>;
  defaultSettings?: Record<string, any>;
  generatePuzzle?: (
    level: LevelDefinition,
    targetSteps?: any,
    numDiggers?: any,
    seed?: any,
    explicitSettings?: any
  ) => PuzzleData | null;
  /**
   * Generates the puzzle off the main thread (a Web Worker) instead of `generatePuzzle`; `seed` rebuilds a saved
   * game's puzzle. Attached by the level's `index.ts` (View side), never by `definition.ts`.
   */
  generatePuzzleAsync?: (
    settings: Record<string, unknown>,
    options: { seed?: string | number | null; signal?: AbortSignal }
  ) => Promise<{ puzzle: PuzzleData | null } | null>;
  getObstacleSegments?: (...args: any[]) => ObstacleSegment[];
  getObstaclePolygons?: (screens?: number, geometry?: ProceduralGeometry | null) => Point2D[][];
  /** Infers which zone a clicked (x, y) coordinate belongs to (non-cave, non-isotropic levels). */
  inferZone?: (x: number, y: number, currentZone: number, geometry?: ProceduralGeometry | null) => number;
  BackgroundComponent?: any;
  WaterOverlayComponent?: any;
  ForegroundOverlayComponent?: any;
  RockComponent?: any;
  ChasmComponent?: any;
  GatekeeperPropComponent?: any;
  CampIcon?: any;
  renderEntitySprite?: (ctx: any) => any;
  renderEntityOverlay?: (ctx: any) => any;
  /** What the entity's speech bubble says, instead of the icons of its `requires` (`null`: those). */
  renderEntityBubble?: (ctx: any) => any;
  /**
   * The level's own map and camera (`components/game/worldStage.ts`), in place of the scrolling one. The usual people,
   * items and hero stand on it.
   */
  WorldStageComponent?: any;
  /** Drawn over the map (not over the backpack) with the engine's state: a mini-game played inside the level. */
  LevelOverlayComponent?: any;
  /** Optional level-specific live visual tuning panel opened from the menu / Advanced Debug. */
  DebugVisualPanel?: { label: string; Component: any };
  [key: string]: unknown;
}

export type LevelRegistry = Record<string, LevelDefinition>;
