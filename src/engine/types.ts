/**
 * Headless game engine: public types (docs/HEADLESS_ENGINE_PLAN.md §2.1, §2.2, §2.4).
 *
 * Everything in `GameState` is plain JSON data (no functions, no class instances), so a state can be
 * serialized, diffed, snapshotted for undo and replayed. The engine never mutates a state it was given.
 */
import type { CampItemState, LevelDefinition, PuzzleData, PuzzleEntity, TradeEvaluationState } from '../types/index.ts';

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
}

/** An action contributed by a level rules module (catchFish, boatTrade, catchNinja, …). */
export interface LevelAction {
  type: string;
  [key: string]: unknown;
}

/**
 * Core actions (§2.1). Phase 1 implements `interact`; the camp/chest/drop actions arrive with Phase 2 and are
 * rejected as `'unsupported'` until then.
 */
export type CoreAction =
  | InteractAction
  | { type: 'moveTo'; x: number; y: number }
  | { type: 'goToCamp'; openChest?: boolean; offer?: string[] }
  | { type: 'chestStore'; itemId: string; all?: boolean }
  | { type: 'chestTake'; itemId: string; all?: boolean }
  | { type: 'dropItem'; itemId: string };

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
  /** A reward that did not fit was dropped on the floor next to the hero. */
  | { type: 'ItemsDropped'; entityId: string; item: string; count: number; at: HeroPos }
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
  /** Where the hero stands to interact (default: the entity's position). */
  approachPoint?(state: GameState, entity: PuzzleEntity): { x: number; y: number } | null;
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
}
