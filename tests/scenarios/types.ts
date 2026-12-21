/**
 * Characterization scenario format (HEADLESS_ENGINE_PLAN.md, Phase 0).
 *
 * A scenario is plain data: `{ fixture, settings, actions[], expect }`. A `ScenarioDriver` turns it into
 * game state transitions. Phase 0 ships one driver (`legacyDriver.ts`) that reproduces what
 * `GameInstance.tsx` does today using only the pure helpers in `src/logic/`. When `src/engine/` exists,
 * add an engine driver (`init` → initial `GameState`, `step` → `step(state, action)`, `observe` → selectors)
 * and run the same scenario catalog against it; the scenarios themselves must not change.
 */
import type { RejectReason } from '../../src/engine/types.ts';
import type { CampItemState, PuzzleData } from '../../src/types/index.ts';

// ─── Fixture ────────────────────────────────────────────────────────────────────

/** Where a scenario starts. `puzzle: 'frozen'` loads `tests/fixtures/puzzles/<level>.json`. */
export interface ScenarioFixture {
  level: string;
  puzzle: 'frozen' | PuzzleData;
  /** Overrides applied to the fresh-game state (same fields a `SavePayload` can carry). */
  start?: ScenarioStartState;
}

export interface ScenarioStartState {
  inventory?: string[];
  defeated?: string[];
  unlockedZones?: number[];
  campItems?: CampItemState[];
  hero?: { x: number; y: number; zone?: number };
  air?: number;
  isTransformed?: boolean;
  hasUnlockedMerman?: boolean;
  ninjaFoundIds?: string[];
}

/** Level settings as the app passes them (difficulty knobs). Opaque to the legacy driver. */
export interface ScenarioSettings {
  targetSteps?: number;
  numDiggers?: number;
  [key: string]: unknown;
}

// ─── Actions (mirror the planned engine `Action` union, §2.1) ───────────────────

export type ScenarioAction =
  /** Click an entity. `offer` = the item types selected in the backpack (empty/omitted = nothing selected). */
  | { type: 'interact'; entityId: string; offer?: string[]; segment?: number }
  /** Click the camp. `offer[0]` (if any) is the selected item to stash; `openChest` = the chest button. */
  | { type: 'goToCamp'; openChest?: boolean; offer?: string[] }
  | { type: 'chestStore'; itemId: string; all?: boolean }
  | { type: 'chestTake'; itemId: string; all?: boolean }
  /** Under the Sea: drop one item from the backpack into the water where the hero is. */
  | { type: 'dropItem'; itemId: string }
  | { type: 'undo' }
  /** Resolve the out-of-air modal by keeping one item (or `null` = default). */
  | { type: 'confirmOutOfAir'; keep: string | null }
  // Level actions (future `LevelAction`s contributed by level modules)
  /** River fish (home_village) or a school fish (sea levels) caught at depth `y`. */
  | { type: 'catchFish'; fishType: string; y?: number }
  /** Under the Sea surface boat: give `reqItem`, get `itemId`. */
  | { type: 'boatTrade'; itemId: string; reqItem: string }
  /** Sea levels: the air button (swim up to the surface / the wreck's air pocket and refill). */
  | { type: 'swimToSurface' }
  /** Ship Wreck v2: click the strongroom chest (the third click opens it). */
  | { type: 'openStrongroom' }
  /** Ninja Garden: catch a hidden ninja (catchability by light/time is abstracted away until Phase 5). */
  | { type: 'catchNinja'; entityId: string }
  | { type: 'placePortalStone'; entityId: string; section: number; itemId: string }
  | { type: 'rotatePortalStone'; entityId: string; section: number };

export type ScenarioActionType = ScenarioAction['type'];

/** Why an action did nothing (or only moved the hero): the engine's `RejectReason`. */
export type { RejectReason };

// ─── Observation (driver-neutral view of the state) ─────────────────────────────

export interface ObservedState {
  inventory: string[];
  defeated: string[];
  unlockedZones: number[];
  /** Item ids stored in the camp chest. */
  chest: string[];
  /** Item ids lying in the world (cave floor drops, floating/sunken sea drops). */
  worldItems: string[];
  /** `null` on levels without air. */
  air: number | null;
  isTransformed: boolean;
  hasUnlockedMerman: boolean;
  status: 'playing' | 'won' | 'lost';
  /** The out-of-air modal is waiting for `confirmOutOfAir`. */
  outOfAir: boolean;
  hero: { x: number; y: number; zone: number };
  atCamp: boolean;
  /** Number of undoable steps. */
  historyDepth: number;
  ninjaFoundIds: string[];
  portalPlaced: Record<number, string>;
}

export interface StepOutcome<S> {
  state: S;
  rejected?: RejectReason;
}

/** What a scenario runner needs from a rules implementation. */
export interface ScenarioDriver<S = unknown> {
  name: string;
  /**
   * `null` when the driver can run `scenario`, else why not (a mechanic it does not model yet). Drivers
   * without it run every scenario.
   */
  supports?(scenario: Scenario): string | null;
  init(fixture: ScenarioFixture, settings: ScenarioSettings): S;
  step(state: S, action: ScenarioAction): StepOutcome<S>;
  observe(state: S): ObservedState;
}

// ─── Expectations ───────────────────────────────────────────────────────────────

/** Every field is optional; only listed fields are checked. */
export interface StateExpectation {
  /** Exact, in order. */
  inventory?: string[];
  /** Same multiset, any order. */
  inventorySorted?: string[];
  inventoryIncludes?: string[];
  inventoryExcludes?: string[];
  /** Same multiset, any order. */
  defeated?: string[];
  defeatedIncludes?: string[];
  defeatedExcludes?: string[];
  /** Same set, any order. */
  unlockedZones?: number[];
  /** Same multiset, any order. */
  chest?: string[];
  worldItems?: string[];
  air?: number | null;
  isTransformed?: boolean;
  hasUnlockedMerman?: boolean;
  status?: ObservedState['status'];
  outOfAir?: boolean;
  heroZone?: number;
  atCamp?: boolean;
  historyDepth?: number;
  ninjaFoundIds?: string[];
  portalPlaced?: Record<number, string>;
}

export interface StepExpectation extends StateExpectation {
  /** Expected rejection; `null` asserts the action was accepted. Omitted = not checked. */
  rejected?: RejectReason | null;
}

/** An action, optionally followed by checks on the state right after it (`then`). */
export type ScenarioStep = ScenarioAction & { then?: StepExpectation };

export interface Scenario {
  name: string;
  /** Short note on which UI rule / source this characterizes. */
  covers?: string;
  fixture: ScenarioFixture;
  settings?: ScenarioSettings;
  actions: ScenarioStep[];
  expect: StateExpectation;
  /**
   * Default for every step without an explicit `then.rejected`: `true` (default) asserts no step is rejected
   * unless it says so.
   */
  strictRejections?: boolean;
}
