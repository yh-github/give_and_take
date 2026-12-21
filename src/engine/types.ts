/**
 * Headless game engine: public types (docs/HEADLESS_ENGINE_PLAN.md §2.1, §2.2, §2.4).
 *
 * Everything in `GameState` is plain JSON data (no functions, no class instances), so a state can be
 * serialized, diffed, snapshotted for undo and replayed. The engine never mutates a state it was given.
 */
import type {
  CampItemState,
  CaveWallVertices,
  LevelDefinition,
  PuzzleData,
  PuzzleEntity,
  TradeEvaluationState
} from '../types/index.ts';

// ─── State ──────────────────────────────────────────────────────────────────────

export type HeroForm = 'human' | 'merman';

export interface HeroState {
  x: number;
  y: number;
  zone: number;
  form: HeroForm;
}

export type GameStatus = 'playing' | 'won' | 'lost';

/** Engine-owned randomness (Mulberry32 state), part of `GameState` so replays are deterministic. */
export interface RngState {
  seed: number;
  state: number;
}

/** Per-level module state (air, boats, portal, ninjas…). Each level rules module owns its own keys. */
export type LevelState = Record<string, unknown>;

export interface GameState {
  levelId: string;
  seed: string | number | null;
  settings: Record<string, unknown>;
  /** Immutable after generation. */
  puzzle: PuzzleData;
  hero: HeroState;
  inventory: string[];
  /** Camp chest contents and items lying in the world (cave floor drops, sea drops). */
  campItems: CampItemState[];
  /** Entity ids plus progress tokens (`id#p1` phases, `id#s2` rock segments, `id#sec0` portal sockets). */
  defeated: string[];
  unlockedZones: number[];
  levelState: LevelState;
  rng: RngState;
  /** Source of deterministic uids for items the engine creates (floor drops…). */
  uidCounter: number;
  /** Simulated time for time-based mechanics (`tick`). */
  clockMs: number;
  status: GameStatus;
  /** Which ending was reached when a level has several (Waterfall Rapids: `'sea'` | `'cave'`). */
  outcome: string | null;
}

// ─── Actions ────────────────────────────────────────────────────────────────────

export interface InteractAction {
  type: 'interact';
  entityId: string;
  /** Item types selected in the backpack (empty / omitted = nothing selected). */
  offer?: string[];
  /** Segmented rock: which segment was clicked. */
  segment?: number;
  /**
   * The View asks to show the requirement bubble without walking (the entity is already selected, or it is
   * lit by a wild light). The engine also allows free inspection on its own rules (distance, level rules).
   */
  inspectInPlace?: boolean;
  /**
   * Where a moving entity is right now, when that differs from its puzzle position (Phase 1 bridge for the
   * Under the Sea dolphin, whose depth is still animated by the View; Phase 4 moves it into `levelState`).
   */
  entityPos?: { x: number; y: number };
  /**
   * Where the View's walk to the entity ends, when it computed one (Phase 2 bridge: paths are still found by the
   * View until Phase 3). The hero lands there and loot that does not fit is dropped around it.
   */
  arrivalPos?: HeroPos;
}

/** An action contributed by a level rules module (catchFish, boatTrade, catchNinja, …). */
export interface LevelAction {
  type: string;
  [key: string]: unknown;
}

/**
 * Walk back to camp (the camp click / the chest button). `offer[0]` is the selected item to stash in the chest
 * (or drop at camp where there is no chest); `openChest` = the chest button (nothing is stashed).
 */
export interface GoToCampAction {
  type: 'goToCamp';
  openChest?: boolean;
  offer?: string[];
}

/** Move 1 (or `all`) copies between the backpack and the camp chest. Only at camp. */
export interface ChestAction {
  type: 'chestStore' | 'chestTake';
  itemId: string;
  all?: boolean;
}

/** Pick up an item lying in the world (a cave floor drop, a floating or sunken sea item). */
export interface PickUpItemAction {
  type: 'pickUpItem';
  uid: string | number;
}

/** Let go of one backpack item where the hero is (Under the Sea; the level module decides where it lands). */
export interface DropItemAction {
  type: 'dropItem';
  itemId: string;
}

/** Core actions (§2.1). `moveTo` arrives with Phase 3 and is rejected as `'unsupported'` until then. */
export type CoreAction =
  | InteractAction
  | { type: 'moveTo'; x: number; y: number }
  | GoToCampAction
  | ChestAction
  | PickUpItemAction
  | DropItemAction;

export type Action = CoreAction | LevelAction;

/** Why an action did nothing (or only moved the hero). */
export type RejectReason =
  | 'inventory_full'
  | 'zone_locked'
  | 'requirements_unmet'
  | 'requires_transformation'
  | 'requires_human'
  | 'already_done'
  | 'not_in_inventory'
  | 'not_at_camp'
  | 'chest_disabled'
  | 'chest_empty'
  | 'nothing_to_undo'
  | 'not_enough_air'
  | 'out_of_air_pending'
  | 'no_out_of_air'
  | 'hidden'
  | 'game_over'
  | 'unknown_entity'
  | 'unsupported';

export interface Rejection {
  reason: RejectReason;
  /** The entity the View should point at (the blocking gatekeeper, the Sea Witch, the clicked entity…). */
  entityId?: string;
}

// ─── Events (§2.2) ──────────────────────────────────────────────────────────────

export interface HeroPos {
  x: number;
  y: number;
  zone: number;
}

export type EngineEvent =
  /** The hero walked to `to` (the View computes and animates the actual path). */
  | { type: 'HeroMoved'; to: HeroPos; entityId?: string }
  /** Requirement bubble shown; `walked` = the hero walked up to read it (an undo step). */
  | { type: 'EntityInspected'; entityId: string; walked: boolean; segment?: number }
  /** Clicked an entity that is already done (or a vent with nothing selected). */
  | { type: 'EntityRevisited'; entityId: string }
  /** A crate / sand mound was searched (`revisit` = it was already empty). */
  | { type: 'ContainerOpened'; entityId: string; revisit: boolean; empty: boolean }
  | { type: 'ItemsConsumed'; entityId: string; items: string[] }
  /** Items added to the backpack. */
  | { type: 'ItemsGranted'; entityId: string; item: string; count: number }
  /**
   * Items landed in the world without passing through the backpack (a reward that did not fit, rapids
   * flotsam); `items` are the new world items (`campItems` entries).
   */
  | { type: 'ItemsDropped'; entityId: string; item: string; count: number; at: HeroPos; items: CampItemState[] }
  /** Backpack items went into the world (`items`, stored in the chest or lying around; fish swim away). */
  | { type: 'ItemsReleased'; item: string; count: number; items: CampItemState[] }
  /** World or chest items went into the backpack (`uids` leave `campItems`). */
  | { type: 'ItemsCollected'; item: string; count: number; uids: Array<string | number> }
  /** Defeat tokens were withdrawn (a Moon Gate stone moved out of its matching position). */
  | { type: 'DefeatsRevoked'; entityId: string; tokens: string[] }
  /** A defeat token was recorded; `final` = the entity itself is now done (not just a phase/segment). */
  | { type: 'EntityDefeated'; entityId: string; token: string; final: boolean }
  | { type: 'RockSegmentBroken'; entityId: string; index: number; opensGap: boolean }
  /** A cave treasure hoard: every treasure is collected at once. */
  | { type: 'TreasureHoardCollected'; entityIds: string[] }
  | { type: 'ZoneUnlocked'; zone: number; entityId: string }
  /** The hero changes form (Sea Witch). The View plays the cutscene and flips the form at its climax. */
  | { type: 'HeroTransformed'; form: HeroForm; entityId: string }
  | { type: 'Victory'; entityId?: string; outcome?: string }
  | { type: 'Defeat'; reason: string }
  /** Level-specific facts (`name` is owned by the level module, e.g. `'dolphinRide'`, `'portalInspected'`). */
  | { type: 'LevelEvent'; name: string; entityId?: string; data?: Record<string, unknown> };

export type EngineEventType = EngineEvent['type'];

export interface StepResult {
  state: GameState;
  events: EngineEvent[];
  rejected?: Rejection;
  /**
   * True when the action is an undo step (the state *before* it should be pushed on the undo stack).
   * A step can be both rejected and undoable (re-searching an empty crate) or changed and not undoable
   * (a refused trade still walks the hero there).
   */
  undoable: boolean;
}

// ─── Level rules modules (§2.4) ─────────────────────────────────────────────────

/** Overrides for `createGameState` (a fresh game, a save, or the View's current state). */
export interface GameStateInit {
  seed?: string | number | null;
  settings?: Record<string, unknown> | null;
  inventory?: string[];
  defeated?: string[];
  unlockedZones?: number[];
  campItems?: CampItemState[];
  hero?: { x: number; y: number; zone?: number };
  form?: HeroForm;
  /** Raw per-level values (e.g. `hasUnlockedMerman`, `ninjaFoundIds`); each module picks its own keys. */
  levelState?: LevelState;
  status?: GameStatus;
  uidCounter?: number;
  clockMs?: number;
  /** A saved game's RNG (default: seeded from `seed`). */
  rng?: RngState;
  outcome?: string | null;
}

/** What `interact` hooks see. `state` is the engine's working copy: hooks may mutate it and push events. */
export interface InteractContext {
  level: LevelDefinition;
  rules: LevelRules;
  /** The state before the action (read-only). */
  before: GameState;
  /** The working copy that becomes `StepResult.state`. */
  state: GameState;
  events: EngineEvent[];
  entity: PuzzleEntity;
  selection: string[];
}

export interface ActionContext {
  level: LevelDefinition;
  rules: LevelRules;
}

export type ActionHandler = (state: GameState, action: LevelAction, ctx: ActionContext) => StepResult;

export interface LevelRules {
  id: string;
  /** Per-level module state for a new game (or from saved values in `init`). */
  initLevelState?(puzzle: PuzzleData, level: LevelDefinition, init: LevelState): LevelState;
  /** Level actions (catchFish, boatTrade, catchNinja, …). */
  actions?: Record<string, ActionHandler>;
  /** Zones are not enforced on this level (open water, the garden). */
  ignoresZones?: boolean;
  /** A level-specific refusal before the zone check (air pocket, hidden ninja, transformation gate). */
  canInteract?(state: GameState, entity: PuzzleEntity, level: LevelDefinition): Rejection | null;
  /**
   * Where the hero stands to interact (default: the entity's position). `segment` is the rock segment being hit
   * (cave rocks: the hero walks to that segment).
   */
  approachPoint?(state: GameState, entity: PuzzleEntity, segment?: number): { x: number; y: number } | null;
  /**
   * Peeking across a barrier: a locked entity's requirement bubble can be read from the other side. The step is
   * still refused as `zone_locked`, with an `EntityInspected{walked: false}` event (caves).
   */
  inspectsAcrossBarrier?(state: GameState, entity: PuzzleEntity, selection: readonly string[]): boolean;
  /** A rock the pickaxe breaks: loot that does not fit drops on the floor (caves). */
  isBreakableRock?(entity: PuzzleEntity): boolean;
  /** What the hero walks around to reach `entity` (`'rock'`, `'chasm'`, `'guardian'`), for the walk. */
  occluderType?(entity: PuzzleEntity): string | null;
  /** Clicking a treasure collects the whole hoard and wins (caves). */
  collectsTreasureHoard?: boolean;
  /** The entity's requirement bubble can always be read without walking there. */
  allowsFreeInspect?(state: GameState, entity: PuzzleEntity): boolean;
  /** Extra inputs for `evaluateEntityTrade` (sea witch: transformed / merman unlocked / deep treasure). */
  tradeState?(state: GameState): Partial<TradeEvaluationState>;
  /**
   * Replaces the generic interaction (after the zone and segment checks, before the trade is evaluated).
   * Return `null` to continue with the generic rules.
   */
  onInteract?(ctx: InteractContext): StepResult | null;
  /** Last word on an accepted trade before anything changes (e.g. the Sea Witch refuses a merman). */
  beforeTrade?(ctx: InteractContext): Rejection | null;
  /** An accepted trade is being applied (consumption already recorded): transformations, flags, events. */
  onTradeAccepted?(ctx: InteractContext): void;
  /** The entity stays undefeated after a completed trade (repeatable services such as the dolphin). */
  keepsEntityAfterTrade?(state: GameState, entity: PuzzleEntity): boolean;
  /** Overrides whether completing a trade with `entity` wins (`defaultWin`: it is the puzzle goal). */
  isVictory?(state: GameState, entity: PuzzleEntity, defaultWin: boolean): boolean;
  /** The ending reached by winning on `entity` (levels with several endings). */
  victoryOutcome?(state: GameState, entity: PuzzleEntity): string | undefined;
  /** Runs after a completed trade's reward (or after the trade if there is none). */
  afterTrade?(ctx: InteractContext): void;
  /** Time-based mechanics (Phases 4–5). */
  tick?(state: GameState, dtMs: number, ctx: ActionContext): StepResult;
  /**
   * Where a backpack item let go of at the hero's position lands (`dropItem`): a world item (without uid), or
   * `null` when it is gone (a fish swims away). Levels without this hook refuse `dropItem`.
   */
  dropItemAt?(state: GameState, itemId: string, level: LevelDefinition): Omit<CampItemState, 'uid'> | null;
  /** Cave corridor walls that floor drops are kept inside (Underground). */
  floorDropCorridor?: CaveWallVertices;
  /** Cave geometry and light (`cave_shared`); read by the selectors in `selectors.ts`. */
  cave?: CaveConfig;
  /**
   * The generator settings for a new game: from a save, the menu's explicit settings, or the step/digger knobs
   * (levels with their own settings shape, e.g. the caves' presets).
   */
  resolveSettings?(input: SettingsInput): Record<string, unknown>;
  /** A complete, normalized copy of `settings` (shown in the menu, saved with the game). */
  normalizeSettings?(settings: Record<string, unknown>): Record<string, unknown>;
  /** The puzzle is rebuilt from `seed + settings` on load, so autosaves leave it out (compact saves). */
  regeneratesFromSeed?: boolean;
  /** How the next level (`mechanics.nextLevelId`) starts after a win, from this game's settings. */
  nextLevelStart?(settings: Record<string, unknown>): NextLevelStart;
}

/** Inputs for `LevelRules.resolveSettings`. */
export interface SettingsInput {
  saved?: Record<string, unknown> | null;
  explicit?: Record<string, unknown> | null;
  targetSteps: number;
  numDiggers: number;
}

export interface NextLevelStart {
  levelId: string;
  steps: number;
  diggers: number;
  settings: Record<string, unknown> | null;
}

/** Cave geometry and light (§2.4 `cave_shared`). */
export interface CaveConfig {
  /** Fixed corridor walls (rock collars and segment centres are fitted to them); `null` = procedural geometry. */
  walls: CaveWallVertices | null;
  /** Light radius of the camp fire. */
  campFireRadius: number;
  /** The walkable world is at least this tall (the corridor reaches below the last screen). */
  minWorldHeight?: number;
  /**
   * The puzzle's `settings.torchRadius` is the hero's light unless the player changed the light radius in the
   * debug lighting panel.
   */
  torchRadiusFromSettings?: boolean;
}
