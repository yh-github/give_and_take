/**
 * The design constraints every generated puzzle should satisfy, as data (docs/HEADLESS_ENGINE_PLAN.md §5.5).
 *
 * Each constraint has a check that lists its violations, and its own exemptions with the reason for each.
 * The Level Checker (`npm run level-check`) sweeps them over all levels; nothing here runs in the game.
 */
import { DEEP_CAVE_MIN_ENTITY_DIST, DEEP_CAVE_MIN_WALL_MARGIN } from '../constants.ts';
import { replaySolution, type ReplayResult } from '../engine/replay.ts';
import { navigationWorldHeight } from '../engine/selectors.ts';
import { SHIPWRECK_WALL_POLYLINES } from '../levels/shipwreck/geometry.ts';
import { CAVE_WALL_VERTICES } from '../levels/underground/geometry.ts';
import type {
  LevelDefinition,
  Point2D,
  PuzzleData,
  PuzzleEntity,
  WallPolyline
} from '../types/index.ts';
import {
  FREE_ITEM_SEPARATION_EXEMPTIONS,
  findSillyFreeItemPairs,
  type ConstraintExemption,
  type GenerationRequest
} from './antiSilliness.ts';
import { minDistToPolyline, normalizeWallPolyline } from './geometry.ts';
import { getTightCavePathConfig, resolveCaveNavigationConfig } from './navigation.ts';
import { checkBatchReachability } from './pathfinding.ts';
import { isSegmentedRock, isValidEntityTrade } from './rules.ts';

export type { ConstraintExemption, GenerationRequest };

export type ConstraintId =
  | 'free_item_separation'
  | 'valid_trades'
  | 'entity_spacing'
  | 'wall_margin'
  | 'reachability'
  | 'solvable'
  | 'step_band'
  | 'required_items_obtainable'
  | 'mandatory_entities_used';

export interface ConstraintViolation {
  message: string;
  /** Map coordinates involved. The same points failing on many seeds means the map data is at fault. */
  points: Point2D[];
}

export interface ConstraintContext {
  puzzle: PuzzleData;
  level: LevelDefinition;
  request: GenerationRequest;
  /** The puzzle's solution played through the engine (run once per context, only if a check asks for it). */
  replay: () => Pick<ReplayResult, 'won' | 'failure'> & { defeated: readonly string[] };
}

export interface LevelConstraint {
  id: ConstraintId;
  description: string;
  exemptions: readonly ConstraintExemption[];
  check: (ctx: ConstraintContext) => ConstraintViolation[];
}

// ─── Per-level parameters ───────────────────────────────────────────────────────

/** Minimum distance between two entities, in world units (100 = one screen width). */
const DEFAULT_MIN_ENTITY_DISTANCE = 8;
const MIN_ENTITY_DISTANCE: Record<string, number> = {
  deep_cave: DEEP_CAVE_MIN_ENTITY_DIST,
  shipwreck_v2: 12,
  // Hidden ninjas sit right behind scenery; the seat search in `ninja_garden/logic.ts` goes down to 6.
  ninja_garden: 6
};

/** Minimum distance from an entity to a wall in world units, on levels with cave or hull walls. */
interface WallMarginSpec {
  margin: number;
  /** Fixed walls in map coordinates. Without them, the walls come from the puzzle's own geometry. */
  walls?: readonly WallPolyline[];
}

const UNDERGROUND_WALLS: readonly WallPolyline[] = [
  { points: CAVE_WALL_VERTICES.leftWall ?? [], closed: false },
  { points: CAVE_WALL_VERTICES.rightWall ?? [], closed: false },
  { points: CAVE_WALL_VERTICES.centralPillar ?? [], closed: true }
];

const WALL_MARGINS: Record<string, WallMarginSpec> = {
  // The generator keeps 4.4 sideways, which is a little less at a right angle to a sloping wall.
  underground: { margin: 4, walls: UNDERGROUND_WALLS },
  deep_cave: { margin: DEEP_CAVE_MIN_WALL_MARGIN },
  shipwreck: { margin: 4.5, walls: SHIPWRECK_WALL_POLYLINES },
  shipwreck_v2: { margin: 4.5 }
};

/** How many steps over `targetSteps` a level may use (never fewer). */
const DEFAULT_STEPS_OVER = 1;
const STEPS_OVER: Record<string, number> = { ninja_garden: 2 };

const exemptLevels = (reason: string, ...levelIds: string[]): ConstraintExemption => ({
  reason,
  applies: level => levelIds.includes(level.id)
});

// ─── Helpers ────────────────────────────────────────────────────────────────────

const FISH_ITEMS = ['fish', 'gold_fish', 'blowfish'];

const pointOf = ({ x, y }: Point2D): Point2D => ({ x, y });

const at = (e: PuzzleEntity): string => `\`${e.id}\` at (${e.x},${e.y})`;

const describesBarrier = (e: PuzzleEntity): boolean => Boolean(e.isGatekeeper) || isSegmentedRock(e);

/** World units per coordinate unit on each axis (isotropic levels already use world units). */
function worldScale({ level, puzzle }: ConstraintContext): Point2D {
  if (level.mechanics.useIsotropicCoords) return { x: 1, y: 1 };
  return {
    x: level.mechanics.screensX ?? 1,
    y: puzzle.geometry?.screens ?? level.mechanics.screens ?? 1
  };
}

function itemsRequiredBy(e: PuzzleEntity): string[] {
  return [...(e.requires ?? []), ...(e.portalSections ?? []).map(s => s.requiredItem)];
}

/** Every item the level can hand out: start items, rewards, ore in rocks, boats and fishing. */
function obtainableItems({ puzzle, level }: ConstraintContext): Set<string> {
  const items = new Set<string>([...puzzle.startItems, ...(puzzle.boatOfferedItems ?? [])]);
  if (puzzle.boatOfferedItem) items.add(puzzle.boatOfferedItem);
  if (level.mechanics.hasFish || level.mechanics.hasSchoolsOfFish) FISH_ITEMS.forEach(f => items.add(f));
  for (const e of puzzle.puzzleEntities) {
    if (e.reward) items.add(e.reward);
    e.rockSegments?.forEach(s => s.reward && items.add(s.reward));
  }
  return items;
}

const INTERACTION_RANGE = 3.5;

/**
 * Entities the hero cannot walk (or swim) to with every gate open, using the game's own path settings.
 * An entity counts as reached from anywhere within the distance at which the hero stops to interact.
 */
function findUnreachableEntities({ puzzle, level }: ConstraintContext): PuzzleEntity[] {
  const { puzzleEntities, geometry } = puzzle;
  const { mechanics } = level;
  const isotropic = Boolean(mechanics.useIsotropicCoords);
  const screens = isotropic ? 1 : (geometry?.screens ?? mechanics.screens ?? 1);
  const yScale = isotropic ? 1 : (mechanics.yScaleOverride ?? screens);
  const width = isotropic ? (geometry?.worldWidth ?? 100) : 100;
  const height = navigationWorldHeight(level.id, isotropic ? (geometry?.worldHeight ?? 256) : 100 * yScale);

  const zones = new Set<number>([1]);
  for (const e of puzzleEntities) {
    zones.add(e.zone);
    if (e.unlocksZone !== undefined) zones.add(e.unlocksZone);
    e.unlocksZones?.forEach(z => zones.add(z));
  }
  // The human form passes everything the merman does, plus the air-pocket waterline.
  const isTransformed = false;
  const segments = level.getObstacleSegments?.(
    puzzleEntities, [...zones], puzzleEntities.map(e => e.id), screens, geometry, isTransformed
  ) ?? [];
  const polygons = level.getObstaclePolygons
    ? level.getObstaclePolygons(screens, geometry)
    : (geometry?.obstaclePolygons ?? []);

  const { res, pathOpts, pathBounds } = resolveCaveNavigationConfig(isotropic, width, height);
  const { tightRes, tightOpts } = getTightCavePathConfig(isotropic, height, res, pathOpts);
  const camp = geometry?.campPos ?? level.campPos;
  const start = { x: camp.x, y: camp.y * yScale };

  const spotsPerEntity = 9;
  const targets = puzzleEntities.flatMap(e => {
    const center = { x: e.x, y: e.y * yScale };
    const around = Array.from({ length: spotsPerEntity - 1 }, (_, i) => {
      const angle = (i * 2 * Math.PI) / (spotsPerEntity - 1);
      return { x: center.x + Math.cos(angle) * INTERACTION_RANGE, y: center.y + Math.sin(angle) * INTERACTION_RANGE };
    });
    return [center, ...around];
  });
  const reached = checkBatchReachability(start, targets, segments, pathBounds, polygons, tightRes, tightOpts);
  return puzzleEntities.filter(
    (_, i) => !reached.slice(i * spotsPerEntity, (i + 1) * spotsPerEntity).some(Boolean)
  );
}

// ─── Registry ───────────────────────────────────────────────────────────────────

export const LEVEL_CONSTRAINTS: readonly LevelConstraint[] = [
  {
    id: 'free_item_separation',
    description: 'No free item lies next to a creature that wants it (rocks do not count; in caves, gates protect it)',
    exemptions: FREE_ITEM_SEPARATION_EXEMPTIONS,
    check: ({ puzzle, level }) => {
      const byId = new Map(puzzle.puzzleEntities.map(e => [e.id, e]));
      return findSillyFreeItemPairs(puzzle.puzzleEntities, level).map(pair => {
        const pickup = byId.get(pair.pickupId)!;
        const consumer = byId.get(pair.consumerId)!;
        return {
          message: `free \`${pair.itemId}\` ${at(pickup)} ← ${at(consumer)}, distance ${pair.distance}`,
          points: [pointOf(pickup), pointOf(consumer)]
        };
      });
    }
  },
  {
    id: 'valid_trades',
    description: 'Nobody asks for the item they give (except a declared false-profit trap that never pays more than it took)',
    exemptions: [],
    check: ({ puzzle }) =>
      puzzle.puzzleEntities
        .filter(e => !isValidEntityTrade(e))
        .map(e => ({ message: `${at(e)} both wants and gives \`${e.reward}\``, points: [pointOf(e)] }))
  },
  {
    id: 'entity_spacing',
    description: 'Entities do not overlap (gates and rock walls excluded)',
    exemptions: [],
    check: ctx => {
      const min = MIN_ENTITY_DISTANCE[ctx.level.id] ?? DEFAULT_MIN_ENTITY_DISTANCE;
      const scale = worldScale(ctx);
      const entities = ctx.puzzle.puzzleEntities.filter(e => !describesBarrier(e));
      const violations: ConstraintViolation[] = [];
      entities.forEach((a, i) => {
        for (const b of entities.slice(i + 1)) {
          const distance = Math.hypot((a.x - b.x) * scale.x, (a.y - b.y) * scale.y);
          if (distance >= min) continue;
          violations.push({
            message: `${at(a)} and ${at(b)} are ${distance.toFixed(1)} apart (minimum ${min})`,
            points: [pointOf(a), pointOf(b)]
          });
        }
      });
      return violations;
    }
  },
  {
    id: 'wall_margin',
    description: 'Entities keep clear of the walls',
    exemptions: [
      { reason: 'the level has no cave or hull walls', applies: level => !WALL_MARGINS[level.id] }
    ],
    check: ctx => {
      const { puzzle, level } = ctx;
      const { margin, walls } = WALL_MARGINS[level.id];
      const scale = worldScale(ctx);
      const toWorld = (p: Point2D): Point2D => ({ x: p.x * scale.x, y: p.y * scale.y });
      const polylines = (walls ?? puzzle.geometry?.wallPolylines ?? []).flatMap(wall => {
        const normalized = normalizeWallPolyline(wall);
        return normalized ? [{ points: normalized.points.map(toWorld), closed: normalized.closed }] : [];
      });
      return puzzle.puzzleEntities.filter(e => !describesBarrier(e)).flatMap(e => {
        const distance = Math.min(...polylines.map(w => minDistToPolyline(toWorld(e), w.points, w.closed)));
        if (distance >= margin) return [];
        return [{
          message: `${at(e)} is ${distance.toFixed(1)} from a wall (minimum ${margin})`,
          points: [pointOf(e)]
        }];
      });
    }
  },
  {
    id: 'reachability',
    description: 'The hero can get to every entity once all gates are open',
    exemptions: [
      {
        reason: 'nothing blocks movement',
        applies: ({ mechanics }) => !mechanics.hasWalls && !mechanics.isCaveType
      }
    ],
    check: ctx =>
      findUnreachableEntities(ctx).map(e => ({
        message: `no path from the camp to ${at(e)}`,
        points: [pointOf(e)]
      }))
  },
  {
    id: 'solvable',
    description: 'The solution wins when played through the engine',
    exemptions: [],
    check: ctx => {
      if (!ctx.puzzle.solution?.length) return [{ message: 'the puzzle has no solution', points: [] }];
      const { won, failure } = ctx.replay();
      return won ? [] : [{ message: `the solution does not win: ${failure}`, points: [] }];
    }
  },
  {
    id: 'step_band',
    description: 'The solution length matches the steps setting',
    exemptions: [
      exemptLevels(
        'the steps setting selects a difficulty tier, not a length (§6)',
        'underwater', 'shipwreck', 'shipwreck_v2'
      ),
      exemptLevels('the steps setting selects a difficulty tier; the presets set how many aliens must be traded with', 'sweet_alien_planet')
    ],
    check: ({ puzzle, level, request }) => {
      const target = Number(request.targetSteps);
      if (!Number.isFinite(target)) return [];
      const steps = puzzle.steps ?? puzzle.solution.length;
      const max = target + (STEPS_OVER[level.id] ?? DEFAULT_STEPS_OVER);
      if (steps >= target && steps <= max) return [];
      return [{ message: `${steps} steps, expected ${target} to ${max}`, points: [] }];
    }
  },
  {
    id: 'required_items_obtainable',
    description: 'Every item needed by the solution or the goal exists somewhere (decoys may ask for anything)',
    exemptions: [],
    check: ctx => {
      const needed = new Set(ctx.puzzle.solution.map(s => s.entityId));
      needed.add(ctx.puzzle.goalEntityId);
      const available = obtainableItems(ctx);
      return ctx.puzzle.puzzleEntities
        .filter(e => needed.has(e.id))
        .flatMap(e => {
          const items = itemsRequiredBy(e);
          const missing = items.filter(item => !available.has(item));
          // An OR trader is fine as long as one of its options exists.
          const blocked = e.reqType === 'OR' ? items.length > 0 && missing.length === items.length : missing.length > 0;
          return blocked
            ? [{ message: `${at(e)} needs \`${missing.join(', ')}\`, which nothing gives`, points: [pointOf(e)] }]
            : [];
        });
    }
  },
  {
    id: 'mandatory_entities_used',
    description: 'The solution uses the goal and every gate',
    exemptions: [
      exemptLevels('gates off the solution path are alternative routes by design', 'underground', 'deep_cave')
    ],
    check: ctx => {
      const used = new Set([
        ...ctx.puzzle.solution.map(s => s.entityId),
        ...ctx.replay().defeated
      ]);
      return ctx.puzzle.puzzleEntities
        .filter(e => (e.isGatekeeper || e.id === ctx.puzzle.goalEntityId) && !used.has(e.id))
        .map(e => ({ message: `the solution never uses ${at(e)}`, points: [pointOf(e)] }));
    }
  }
];

/** Why `constraint` does not apply to this level and these settings, or `null` when it does. */
export function getExemptionReason(
  constraint: LevelConstraint,
  level: LevelDefinition,
  request: GenerationRequest
): string | null {
  return constraint.exemptions.find(e => e.applies(level, request))?.reason ?? null;
}

/** Violations of every constraint that applies; exempt constraints are left out of the map. */
export function checkConstraints(
  puzzle: PuzzleData,
  level: LevelDefinition,
  request: GenerationRequest
): Map<ConstraintId, ConstraintViolation[]> {
  let replayed: ReturnType<ConstraintContext['replay']> | null = null;
  const replay: ConstraintContext['replay'] = () => {
    if (!replayed) {
      try {
        const { won, failure, state } = replaySolution(level, puzzle, { allowSurfacing: true });
        replayed = { won, failure, defeated: state.defeated };
      } catch (err: unknown) {
        // A solution step that names a missing entity throws; for a checker that is a finding too.
        replayed = { won: false, failure: err instanceof Error ? err.message : String(err), defeated: [] };
      }
    }
    return replayed;
  };
  const ctx: ConstraintContext = { puzzle, level, request, replay };
  const applicable = LEVEL_CONSTRAINTS.filter(c => getExemptionReason(c, level, request) === null);
  return new Map(applicable.map(c => [c.id, c.check(ctx)]));
}
