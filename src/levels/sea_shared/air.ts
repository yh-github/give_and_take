/**
 * Air on the sea levels (docs/HEADLESS_ENGINE_PLAN.md Phase 4): one rule implementation, used by the engine's
 * `sea_shared` rules module (every step that moves a diver) and by the View, which still decides *when* a charge
 * lands (at the end of the swim animation) and plays the drowning.
 *
 * Model: a human diver pays `1 + max(0, items - 3)` air per action (`getDivingAirCost`), a merman pays nothing;
 * ending an action in a refill zone (the surface, a Ship Wreck air pocket) or at an air vent refills to the max.
 * Reaching 0 leaves the hero drowning: everything is blocked until the player keeps one item
 * (`confirmOutOfAir`), unless the wreck's open water swallows the hero (lost at sea: the game restarts).
 *
 * Certification policy (Phase 4 Option 2): Under the Sea Expert is intentionally allowed to require one
 * surfacing trip (verified across 100/100 seeds, min air 3 after refill), while Easy/Normal/Hard and both
 * Ship Wrecks win literally in one breath. `certifyPuzzle` replays with `allowSurfacing: true` rather than
 * raising max air (which would trivialize air on every sea level) or making the solver air-aware (larger BFS
 * state space for no gameplay benefit). Trade-off: `puzzle.solution` represents quest order rather than a
 * guaranteed single-breath run on Expert.
 */
import type { HeroPos } from '../../engine/types.ts';
import {
  getDivingAirCost,
  getMaxAir,
  isAtAirRefillZone,
  isDivingLevel,
  resolveShipwreckDrowningTarget
} from '../../logic/underwater.ts';
import type { LevelDefinition, Point2D } from '../../types/index.ts';
import { SEA_CONFIGS, type SeaVariant } from './config.ts';

/** The drowning modal's data: what the hero carried, where air ran out, and whether the sea takes the hero. */
export interface OutOfAirPending {
  items: string[];
  dropPos: Point2D;
  lostAtSea: boolean;
}

export interface AirChargeInput {
  level: Pick<LevelDefinition, 'id' | 'campPos' | 'mechanics'>;
  air: number;
  isMerman: boolean;
  /** Where the action ends, for the refill-zone check (the View passes the walk's end x and the target's y). */
  at: Point2D;
  campPos: Point2D;
  /** The backpack the charge is computed from (and dropped from when air runs out). */
  inventory: readonly string[];
  /** Entity trades pay for the load carried *to* the entity (the backpack before the action). */
  preMoveItemCount?: number;
  /** An air vent: always refills. */
  isVent?: boolean;
  /** Where the hero is when air runs out (items float or sink around it). */
  dropPos: Point2D;
}

export interface AirChargeResult {
  air: number;
  /** Air was refilled because the action ended in a refill zone or at a vent. */
  refilled: boolean;
  /** The action ended in a refill zone without a vent (Under the Sea: the hero surfaced). */
  surfaced: boolean;
  /** Air ran out (the hero is drowning). */
  outOfAir: OutOfAirPending | null;
  cost: number;
}

/** What one action costs and leaves (`handlePostActionAir` in the View). */
export function chargeAir(input: AirChargeInput): AirChargeResult {
  const { level } = input;
  const maxAir = getMaxAir(level);
  if (!isDivingLevel(level)) return { air: input.air, refilled: false, surfaced: false, outOfAir: null, cost: 0 };
  const atRefill = isAtAirRefillZone(level, input.at, input.campPos);
  if (atRefill || input.isVent) {
    return { air: maxAir, refilled: true, surfaced: atRefill && !input.isVent, outOfAir: null, cost: 0 };
  }
  if (input.isMerman) return { air: input.air, refilled: false, surfaced: false, outOfAir: null, cost: 0 };
  const cost = getDivingAirCost(level, input.inventory, false, undefined, input.preMoveItemCount);
  const next = Math.max(0, input.air - cost);
  if (next > 0) return { air: next, refilled: false, surfaced: false, outOfAir: null, cost };
  return {
    air: 0,
    refilled: false,
    surfaced: false,
    outOfAir: { items: [...input.inventory], dropPos: { x: input.dropPos.x, y: input.dropPos.y }, lostAtSea: isLostAtSea(level, input.dropPos) },
    cost
  };
}

/** Ship Wreck: drowning outside the hull means the sea takes the hero (the game restarts). */
export function isLostAtSea(level: Pick<LevelDefinition, 'id'>, dropPos: Point2D): boolean {
  return Boolean(seaDrowning(level)) && resolveShipwreckDrowningTarget(dropPos, level.id).mode === 'lost_at_sea';
}

/**
 * Where a drowned hero floats back to: the wreck's air pocket, else the camp at the surface.
 * `null` on Under the Sea (the hero floats up to the camp).
 */
export function drowningReturnPos(level: Pick<LevelDefinition, 'id'>, dropPos: Point2D): HeroPos | null {
  if (!seaDrowning(level)) return null;
  const target = resolveShipwreckDrowningTarget(dropPos, level.id).targetPos;
  return target ? { x: target.x, y: target.y, zone: target.zone } : null;
}

/** Levels whose drowned hero floats to an air pocket inside a hull (`resolveShipwreckDrowningTarget`). */
const seaDrowning = (level: Pick<LevelDefinition, 'id'>) => Boolean(SEA_CONFIGS[level.id as SeaVariant]?.hull);

/** Under the Sea's goal: a human who would arrive on the last breath is refused (`air - cost <= 0`). */
export function arrivesOnLastBreath(
  level: Pick<LevelDefinition, 'id' | 'mechanics'>,
  air: number,
  inventory: readonly string[],
  preMoveItemCount: number
): boolean {
  return air - getDivingAirCost(level, inventory, false, undefined, preMoveItemCount) <= 0;
}
