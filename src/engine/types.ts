/**
 * Headless game engine: public types (docs/HEADLESS_ENGINE_PLAN.md §2.1, §2.2, §2.4).
 *
 * Everything in `GameState` is plain JSON data (no functions, no class instances), so a state can be
 * serialized, diffed, snapshotted for undo and replayed. The engine never mutates a state it was given.
 */
import type {
  CampItemState,
  CaveWallVertices,
  ExtraLightPolygon,
  LevelDefinition,
  LightingSettings,
  PuzzleData,
  PuzzleEntity,
  SolutionStep,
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
   * Where a moving entity is right now, when that differs from its puzzle position (the Under the Sea dolphin,
   * whose depth the View animates; the engine's own copy is `levelState.dolphin`, advanced by `tick`).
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

/**
 * A walk the View routed and animated has brought the hero to `(x, y)`. Paths are found by the View, so this is how
 * the engine learns where the hero stands between actions. It costs nothing, triggers nothing and is not an undo
 * step; what a walk *does* (air, startled critters) belongs to the level's own actions.
 */
export interface HeroAtAction {
  type: 'heroAt';
  x: number;
  y: number;
  zone: number;
}

/** Core actions (§2.1). `moveTo` is a level action: levels where a walk has consequences define it. */
export type CoreAction =
  | InteractAction
  | HeroAtAction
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
  | 'on_cooldown'
  | 'impassable'
  | 'got_away'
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
  | { type: 'HeroMoved'; to: HeroPos; entityId?: string; /** Something carried the hero there: nothing to walk. */ isCarried?: true }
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
  /** Air changed (sea): an action's cost, or a refill at the surface / an air pocket / a vent. */
  | { type: 'AirChanged'; from: number; to: number; reason: 'cost' | 'refill' }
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

export interface StepOptions {
  /**
   * Geometry-free abstract mode (§2.5, used by the solver): skips movement geometry, air/adaptation/time
   * `afterAction`, and hidden-ninja locks; respects `maxUnique` for bag checks; enables abstract boat/portal rules.
   */
  abstract?: boolean;
  /** Override for maximum unique inventory items (default `MAX_UNIQUE_ITEMS`). */
  maxUnique?: number;
  /** Optional pre-indexed entity map to avoid linear scans during solver search. */
  entityById?: ReadonlyMap<string, PuzzleEntity>;
  /** Optional pre-resolved rules to avoid re-creating synthetic rules in hot loops. */
  rules?: LevelRules;
}

export interface LegalActionsOptions {
  abstract?: boolean;
  maxUnique?: number;
  boatOfferedItems?: readonly string[];
  boatTradeMap?: Readonly<Record<string, string>>;
  /** Optional pre-computed lookups / entity subset for fast solver expansion. */
  defeatedSet?: ReadonlySet<string>;
  unlockedZonesSet?: ReadonlySet<number>;
  entities?: readonly PuzzleEntity[];
  entityById?: ReadonlyMap<string, PuzzleEntity>;
  rules?: LevelRules;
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
  options?: StepOptions;
}

export interface ActionContext {
  level: LevelDefinition;
  rules: LevelRules;
  options?: StepOptions;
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
  canInteract?(state: GameState, entity: PuzzleEntity, level: LevelDefinition, options?: StepOptions): Rejection | null;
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
  /**
   * What `entity` accepts right now, when that is not a fixed list in the puzzle (an order that several cones fill, a
   * trash can that takes anything). Everything after that is the ordinary trade. `null`: the entity's own `requires`.
   * An entity without `requires` in the puzzle cannot be read by the generic checks, so name something even when
   * nothing in the backpack will do. `selection` is what the player holds out (empty when only looking); an offer that
   * is taken for nothing also sets `reward: null`.
   */
  tradeTerms?(
    state: GameState, entity: PuzzleEntity, selection: readonly string[]
  ): Pick<PuzzleEntity, 'requires' | 'reqType' | 'reward'> | null;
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
  /**
   * A level-wide refusal before any action is applied (sea: everything waits while the hero is drowning).
   * `null` lets the action through.
   */
  beforeAction?(state: GameState, action: Action, ctx: ActionContext): Rejection | null;
  /**
   * Runs after every action (core or level), accepted or refused, with the state before it: costs the action
   * implies (sea: air per swim, refills, drowning, the air-gated win). Returns the final result.
   */
  afterAction?(before: GameState, action: Action, result: StepResult, ctx: ActionContext): StepResult;
  /** Level-specific legal actions (catchFish, boatTrade, catchNinja, portal sockets…). */
  legalActions?(state: GameState, level: LevelDefinition, options?: LegalActionsOptions): Action[];
  /** Override for solver victory check (default: `state.defeated.includes(goalEntityId)`). */
  isSolverGoalReached?(state: GameState, level: LevelDefinition, goalEntityId: string): boolean;
  /** Time-based mechanics (Phases 4–5). `state.clockMs` is already advanced by `dtMs`. */
  tick?(state: GameState, dtMs: number, ctx: ActionContext): StepResult;
  /**
   * A saved game is opened again: what passes with time starts over on a new clock (boats, critters, lightning),
   * what the player earned stays.
   */
  resumeSaved?(state: GameState): GameState;
  /**
   * An undo returns to `restored`, but time does not run backwards: the clock and what sails or hops on its own
   * go on from `current`.
   */
  resumeUndone?(restored: GameState, current: GameState): GameState;
  /** Sea levels (§2.4 `sea_shared`): what the View and selectors ask about air, surface, hull and sea life. */
  sea?: SeaConfig;
  /** Ninja Garden (§2.4): timing, dimensions and portal geometry owned by the level module. */
  garden?: NinjaGardenConfig;
  /** Default lit lanterns/braziers on a fresh game or save without `litBraziers`. */
  defaultLitBraziers?: readonly string[];
  /** Level opens with the Waterfall Rapids intro mini-game when not loading a save. */
  hasIntroRapids?: boolean;
  /** Named victory cutscene played on winning (e.g. `'riverRaft'`). */
  victoryCinematic?: 'riverRaft';
  /** Gatekeeper entity id highlighted when clicking locked Zone 2 on the map. */
  zone2GatekeeperId?: string;
  /** Default CSS Y coordinate for the roaming river fish when no procedural layout is present. */
  defaultRiverFishY?: string;
  /** Declarative entity presentation hints read by `GameEntity.tsx`. */
  entityView?: EntityViewConfig;
  /** How many of its reward a free place has left to pick, for drawing it (`null`: it does not run out). */
  stockLeft?(state: GameState, entity: PuzzleEntity): number | null;
  /** `entity` is not on the map now, so it is not drawn. */
  isAbsent?(state: GameState, entity: PuzzleEntity): boolean;
  /** The last item `entity` took and did not like, for drawing it unhappy (`null`: it has no complaints). */
  dislikedItem?(state: GameState, entity: PuzzleEntity): string | null;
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
  /** Version of the generator, saved with the game. A compact save from another version cannot be rebuilt. */
  generatorVersion?: number;
  /** The oldest save version this level can be resumed from (default: any). */
  minSaveVersion?: number;
  /**
   * The player's actions for one step of a certified solution, when it takes more than `actions` (the plain
   * interaction). `before` is what the replay has done so far.
   */
  expandSolutionStep?(actions: Action[], entity: PuzzleEntity, step: SolutionStep, before: readonly Action[]): Action[];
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

/**
 * Sea levels (§2.4 `sea_shared`). Built by `src/levels/sea_shared/rules.ts`; the View reads it instead of asking
 * which sea level it is on. Feature flags name the mechanic, not the level.
 */
export interface SeaConfig {
  /** Open water under a surface (Under the Sea): surfacing refills air, boats pass, the dolphin shuttles. */
  hasSurface: boolean;
  /** A wreck's hull with an air pocket (Ship Wreck family): a merman cannot enter it, drowning floats there. */
  hull: SeaHullConfig | null;
  /** Roaming surface boats trade fish for trinkets. */
  hasBoats: boolean;
  /** The dolphin shuttles between the surface and the deep. */
  hasDolphin: boolean;
  /** Backpack items can be let go of in the water (dragged onto the sea). */
  canDropItems: boolean;
  /** The Sea Witch turns a human into a merman (`'merman'`) or gives the merman legs back (`'human'`). */
  witchTurnsInto: HeroForm;
  /** How fish schools appear: `'reef'` (mixed tiers in open water), `'trench'` (one lanternfish at a time). */
  fishSchools: 'reef' | 'trench' | null;
  /** Fish types the solver may catch via abstract `catchFish` actions. */
  solverFishTypes?: readonly string[];
  /** The puzzle's goal is fed as a human and plays the witch's cameo (the Giant Octopus). */
  goalWitchCameo: boolean;
  /** The goal sits in a locked strongroom: satisfying `guardianId` opens it and the chest click wins. */
  strongroom: { guardianId: string } | null;
  /** How the View presents this sea (light, fog, pacing, cutscene staging). Rules never read it. */
  view: SeaViewConfig;
}

/** A wreck's hull and air pocket (all positions in world coordinates). */
export interface SeaHullConfig {
  /** Inside the air pocket (refills air, human only). */
  isInAirPocket(x: number, y: number): boolean;
  /** Where the hero surfaces in the air pocket (swim to air, after drowning). */
  airPocketReturnPos: HeroPos;
  /** Where a merman bounces off the pocket's surface, and the surface's height. */
  airPocketBounce: HeroPos;
  airPocketY: number;
  /** A refused merman first swims up to the bounce point from `pos`. */
  approachesBounceFrom(pos: { x: number; y: number }): boolean;
  /** The x range where a splash on the pocket's surface can show. */
  airPocketSplashX: readonly [number, number];
}

/** A light in the dark (sunlight through a breach, a glowing creature). */
export interface SeaLight {
  id: string;
  x: number;
  y: number;
  radius: number;
  ambientColor?: string;
}

/** Presentation knobs of a sea level (`SeaConfig.view`). */
export interface SeaViewConfig {
  /** The hero's light in a dark hull (the debug lighting panel overrides it). */
  torchRadius?(heroPos: { x: number; y: number } | null, inventory: readonly string[]): number;
  /** Fog of war: explored places stay dimly visible (`'fog'` darkness) and explored creatures stay shown. */
  fogOfWar?: { exploreSampleDist: number; unlitDetectRadius: number };
  /** What the dark never hides (the witch outside the wreck). */
  isAlwaysVisible?(entity: PuzzleEntity): boolean;
  /** Fixed lights in the dark (sunlight through breaches, the strongroom guardian's glow until it is satisfied). */
  extraLightSources?(puzzle: PuzzleData, guardianSatisfied: boolean): SeaLight[];
  /** Lanternfish light up the water around them (drawn lights, not only murky-water reveals). */
  wildLights?: {
    syncMs: number;
    moveThreshold: number;
    /** Lights further left than this are off screen. */
    minX: number;
    bounds: { minX: number; maxX: number; minY: number; maxY: number };
  };
  /** The hero walks the path waypoint by waypoint at this pace (ms per unit of distance, clamped). */
  stepWalk?: { stepRate: number; minStepMs: number; maxStepMs: number; fishSwimRate: number };
  /** Map clicks on the hull's shell are invalid; inside the hull they need light, fog memory or nearness. */
  hullClicks?: { isInsideShell(x: number, y: number): boolean; isInsideHull(x: number, y: number): boolean };
  /** Where the hero and the witch stand while she gives the merman legs back. */
  legsCutsceneStage?(witch: { x: number; y: number }): { hero: HeroPos; witch: { x: number; y: number } };
  /** A crown bursts from the goal when it is opened. */
  goalCrownBurst?: boolean;
  /** The "merman cannot enter the air pocket" banner also says it in words. */
  airPocketBannerText?: boolean;
  /** The hero sees only by lanternfish light: the solution demo catches one first. */
  needsLanternfish?: boolean;
  /** Overrides radial cave lighting when debug mode is off. */
  hullLighting?(lighting: LightingSettings, lanternfishLightCount: number): LightingSettings;
  /** Filters extra light polygons to only those visible inside the wreck hull. */
  filterExtraLights?(lights: readonly ExtraLightPolygon[], blur: number): ExtraLightPolygon[];
  /** SVG clip polygon string restricting the darkness overlay to the wreck interior. */
  hullDarknessPolygon?: string;
  /** Always-lit polygon cutouts in the wreck's darkness mask. */
  alwaysLitPolygons?: ReadonlyArray<{ points: string; fill: string }>;
  /** Matches the viewport transition duration to the hero's swim duration during loot animations. */
  syncViewportDurationToHero?: boolean;
  /** Shows the guarded reward icon above octopus entities (Ship Wreck v2). */
  octopusShowsGuardedReward?: boolean;
}

/** Declarative per-level presentation tweaks read by `GameEntity.tsx`. */
export interface EntityViewConfig {
  /** Hide Zone 2 entities until Zone 2 is unlocked. */
  hideLockedZone2?: boolean;
  /** Entity IDs that disappear after defeat even if they are presets or special props. */
  hideDefeatedEntityIds?: readonly string[];
  /** Preset entity IDs that remain visible after defeat (e.g. an orchard apple tree). */
  persistentPresetIds?: readonly string[];
  /** Hide the generic EXIT label under the goal entity. */
  hideGenericExitBadge?: boolean;
  /** Per-entity Tailwind vertical offset applied to the guarded reward sprite. */
  guardedRewardOffsetIds?: Readonly<Record<string, string>>;
  /** Where to get rid of things when the backpack is full, on levels without a camp chest. */
  fullBagTip?: { icon: string; dictKey: 'inventoryFullTipTrash' };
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
  /** The debug lighting panel's radius never applies outside debug mode; the panel says so. */
  torchRadiusFixedBySettings?: boolean;
  /** Extra darkness mask units extending below the bottom of the corridor. */
  visibilityBottomExtension?: number;
  /** Skip per-zone fog hiding (entities are hidden purely by radial darkness). */
  skipZoneFog?: boolean;
}

/** Ninja Garden config (§2.4 `ninja_garden`). Built by `src/levels/ninja_garden/config.ts`. */
export interface NinjaGardenConfig {
  screens: number;
  playerZ: number;
  sweepDurationMs: number;
  sweepCooldownMs: number;
  gongRippleMs: number;
  gongCooldownMs: number;
  passiveAdaptIntervalMs: number;
  critterAutoHopIntervalMs: number;
  lightFleeHideMs: number;
  scatterHideMs: number;
  adaptSpookHideMs: number;
  peekGraceMs: number;
  portalApproachDist: number;
  portalApproachOffsetY: number;
}
