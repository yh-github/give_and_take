/**
 * Reachability and visibility selectors (docs/HEADLESS_ENGINE_PLAN.md Phase 3). Pure queries the View asks
 * instead of computing rules itself; the View still renders the light and shadow.
 *
 * They read a `SceneState` (the parts of a `GameState` the light and walls depend on) plus what the View
 * still animates: the hero's on-screen position (`from`, mid-walk), the obstacle segments it already built
 * for the frame, and `yScale`. Cave specifics come from the level's `LevelRules.cave` config (`cave_shared`).
 */
import { findSegmentedRockBreachTarget, type SegmentedRockBreachTarget } from '../logic/navigation.ts';
import { computeVisibleEntitiesSet, getVisibilityPolygon, isPointInVisibilityPolygon } from '../logic/visibility.ts';
import { getLevelRules } from '../levels/rulesRegistry.ts';
import type {
  CampItemState,
  LevelDefinition,
  ObstacleSegment,
  Point2D,
  PathHistoryPoint,
  PuzzleEntity
} from '../types/index.ts';
import type { CaveConfig, GameState } from './types.ts';

/** What the light depends on (besides the View's frame inputs in `LightQuery`). */
export type SceneState = Pick<GameState, 'levelId' | 'puzzle'>;

export interface LightSource {
  id: string;
  x: number;
  y: number;
  radius: number;
  ambientColor?: string;
}

/** The level's cave geometry/light config, or `null` (not a cave). */
export function caveConfigOf(levelId: string): CaveConfig | null {
  return getLevelRules(levelId).cave ?? null;
}

/** Height of the walkable world for path finding (the Underground corridor reaches below the last screen). */
export function navigationWorldHeight(levelId: string, worldHeight: number): number {
  const min = caveConfigOf(levelId)?.minWorldHeight;
  return min ? Math.max(worldHeight, min) : worldHeight;
}

/**
 * The hero's light radius: the puzzle's `torchRadius` on levels that take it from the settings, unless the light
 * radius was changed in the debug lighting panel (`lightingChanged`). `null` = the View's own default applies.
 */
export function settingsTorchRadius(state: Pick<GameState, 'levelId' | 'puzzle'>, lightingChanged: boolean): number | null {
  const torch = state.puzzle.settings?.torchRadius;
  if (typeof torch !== 'number' || !torch) return null;
  return caveConfigOf(state.levelId)?.torchRadiusFromSettings && !lightingChanged ? torch : null;
}

/** Lit cave braziers (`levelState.litBraziers`, owned by `cave_shared`). */
export function selectLitBraziers(state: Pick<GameState, 'levelState'>): string[] {
  const lit = state.levelState.litBraziers;
  return Array.isArray(lit) ? (lit as string[]) : [];
}

/** Fixed lights in a cave: the camp fire and every lit brazier. */
export function selectCaveLightSources(state: Pick<GameState, 'levelId' | 'puzzle' | 'levelState'>, campPos: Point2D): LightSource[] {
  const sources: LightSource[] = [];
  const cave = caveConfigOf(state.levelId);
  if (cave) {
    sources.push({ id: 'camp_fire', x: campPos.x, y: campPos.y, radius: cave.campFireRadius, ambientColor: '#fde68a' });
  }
  const lit = selectLitBraziers(state);
  for (const b of state.puzzle.geometry?.braziers || []) {
    if (lit.includes(b.id)) sources.push({ id: b.id, x: b.x, y: b.y, radius: b.radius || 46, ambientColor: '#fbbf24' });
  }
  return sources;
}

export interface LightQuery {
  /** Where the hero (the torch) is on screen right now. */
  from: Point2D;
  segments: readonly ObstacleSegment[];
  radius: number;
  yScale: number;
  extraLightSources?: ReadonlyArray<{ x: number; y: number; radius: number }>;
}

/** The hero's light as a polygon (in segment space). */
export function selectLightPolygon(query: Pick<LightQuery, 'from' | 'segments' | 'radius' | 'yScale'>) {
  return getVisibilityPolygon(query.from, query.segments, query.radius, query.yScale);
}

type Lightable = Pick<PuzzleEntity, 'id' | 'x' | 'y' | 'zone'> & Partial<PuzzleEntity>;

/** Plain points to light (braziers, world items) as minimal entities. */
const asLightables = (things: Lightable[]): PuzzleEntity[] =>
  things.map(t => ({ ...t, requires: [] as string[], reqType: 'AND' as const, reward: null })) as PuzzleEntity[];

function visibleIds(state: SceneState, level: LevelDefinition, things: readonly PuzzleEntity[], query: LightQuery, rocks: boolean) {
  return computeVisibleEntitiesSet({
    puzzleEntities: things as PuzzleEntity[],
    playerPos: query.from,
    obstacleSegments: query.segments as ObstacleSegment[],
    torchRadius: query.radius,
    yScale: query.yScale,
    hasPickaxe: rocks && Boolean(level.mechanics.hasPickaxe),
    caveWallVertices: caveConfigOf(state.levelId)?.walls ?? null,
    extraLightSources: (query.extraLightSources ?? []) as LightSource[],
    isAlwaysVisible: getLevelRules(state.levelId).sea?.view.isAlwaysVisible
  });
}

/** Entities the hero's torch (or another light) reaches. */
export function selectVisibleEntityIds(state: SceneState, level: LevelDefinition, query: LightQuery): Set<string> {
  return visibleIds(state, level, state.puzzle.puzzleEntities, query, true);
}

/** Cave braziers the light reaches (`null` when the level has none). */
export function selectVisibleBrazierIds(state: SceneState, level: LevelDefinition, query: LightQuery): Set<string> | null {
  const braziers = state.puzzle.geometry?.braziers;
  if (!braziers || braziers.length === 0) return null;
  return visibleIds(state, level, asLightables(braziers.map(b => ({ id: b.id, x: b.x, y: b.y, zone: b.zone }))), query, false);
}

/** World items (not in the chest) the light reaches, by uid (`null` when there are none). */
export function selectVisibleWorldItemIds(
  state: SceneState,
  level: LevelDefinition,
  worldItems: readonly CampItemState[],
  query: LightQuery
): Set<string> | null {
  if (worldItems.length === 0) return null;
  return visibleIds(
    state,
    level,
    asLightables(worldItems.map(ci => ({ id: String(ci.uid), x: ci.x, y: ci.y, zone: ci.zone ?? 1 }))),
    query,
    false
  );
}

/** Whether a point (in segment space) is lit now or was explored, under the cave's darkness mode. */
export function isPointRevealed(
  point: Point2D,
  light: {
    polygon: readonly Point2D[] | null;
    extraPolygons: ReadonlyArray<readonly Point2D[]>;
    explored: ReadonlyArray<readonly Point2D[]>;
    mode: 'revealed' | 'fog' | 'darkness';
  }
): boolean {
  if (light.mode === 'revealed') return true;
  if (isPointInVisibilityPolygon(point, light.polygon) || light.extraPolygons.some(p => isPointInVisibilityPolygon(point, p))) {
    return true;
  }
  return light.mode === 'fog' && light.explored.some(pts => pts.length >= 3 && isPointInVisibilityPolygon(point, pts));
}

export interface WalkGeometry {
  segments: readonly ObstacleSegment[];
  polygons: ReadonlyArray<readonly Point2D[]>;
  worldWidth: number;
  worldHeight: number;
  yScale: number;
  isotropic: boolean;
}

/**
 * A click into (`peek`) or across (`squeeze`) a partly broken segmented rock: where the hero stands in front of
 * the breach on its own side. `null` when the click has nothing to do with a breach (or the level is no cave).
 */
export function findCaveBreach(
  state: Pick<GameState, 'levelId' | 'puzzle' | 'defeated'>,
  from: PathHistoryPoint | undefined,
  target: Point2D,
  geo: WalkGeometry
): SegmentedRockBreachTarget | null {
  const cave = caveConfigOf(state.levelId);
  if (!cave) return null;
  return findSegmentedRockBreachTarget({
    lastPos: from,
    targetX: target.x,
    targetY: target.y,
    puzzleEntities: state.puzzle.puzzleEntities,
    defeated: state.defeated,
    caveWallVertices: cave.walls,
    obstacleSegments: geo.segments as ObstacleSegment[],
    obstaclePolygons: geo.polygons as Point2D[][],
    worldWidth: geo.worldWidth,
    worldHeight: navigationWorldHeight(state.levelId, geo.worldHeight),
    yScale: geo.yScale,
    useIsotropic: geo.isotropic,
    levelId: state.levelId
  });
}

/** What the walk to `entity` goes around (`'rock'`, `'chasm'`, `'guardian'`), or `null`. */
export function selectOccluderType(levelId: string, entity: PuzzleEntity): string | null {
  return getLevelRules(levelId).occluderType?.(entity) ?? null;
}
