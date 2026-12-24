import { useCallback, type Dispatch, type MutableRefObject, type RefObject, type SetStateAction } from 'react';
import { computeNavigationPath } from '../../logic/navigation.ts';
import { planWalk, type WalkEase } from '../../logic/walkPace.ts';
import { getDivingMoveDurationMs } from '../../logic/underwater.ts';
import { navigationWorldHeight, type NinjaGardenConfig, type SeaViewConfig } from '../../engine/index.ts';
import { GARDEN_SCREENS } from '../../levels/ninja_garden/data.ts';
import { computeGardenWalkPath, computeGardenWaypointDurations } from '../../levels/ninja_garden/logic.ts';
import { CAVE_WALL_VERTICES } from '../../levels/underground/components.tsx';
import type { WorldStageHandle } from './worldStage.ts';
import type {
  CollarBounds,
  LevelDefinition,
  ObstacleSegment,
  PathHistoryPoint,
  Point2D,
  PuzzleData,
  Waypoint
} from '../../types/index.ts';

/** Pace of cave moves that are not walks (Show Solution, the ending). */
const CAVE_GLIDE_MS = 600;

export interface UseHeroMovementParams {
  level: LevelDefinition;
  puzzle: PuzzleData | null;
  garden: NinjaGardenConfig | null;
  seaView: SeaViewConfig | null;
  pathHistory: PathHistoryPoint[];
  useIsotropic: boolean;
  worldWidth: number;
  worldHeight: number;
  yScale: number;
  obstacleSegments: ObstacleSegment[];
  obstaclePolygons: Point2D[][];
  inventoryRef: { readonly current: string[] };
  isTransformedRef: MutableRefObject<boolean>;
  walkSessionRef: MutableRefObject<number>;
  /** The level's own map and walk (`WorldStageComponent`), when it has one. */
  stageRef: RefObject<WorldStageHandle | null>;
  maybeTriggerWaterSplash: (fromPos: Point2D, toPos: Point2D) => void;
  scheduleTimeout: (fn: () => void, delayMs: number) => ReturnType<typeof setTimeout>;
  setIsAnimatingLoot: Dispatch<SetStateAction<boolean>>;
  setIsMultiWaypointWalk: Dispatch<SetStateAction<boolean>>;
  setIsNinjaHeroWalking: Dispatch<SetStateAction<boolean>>;
  setIsMidMultiWaypoint: Dispatch<SetStateAction<boolean>>;
  setMoveDurationMs: Dispatch<SetStateAction<number>>;
  /** The easing of the step to `to`, shared by the hero, the camera and the torch. */
  setWalkStep: Dispatch<SetStateAction<(WalkEase & { to: Point2D }) | null>>;
  setPathHistory: Dispatch<SetStateAction<PathHistoryPoint[]>>;
}

export function useHeroMovement({
  level,
  puzzle,
  garden,
  seaView,
  pathHistory,
  useIsotropic,
  worldWidth,
  worldHeight,
  yScale,
  obstacleSegments,
  obstaclePolygons,
  inventoryRef,
  isTransformedRef,
  walkSessionRef,
  stageRef,
  maybeTriggerWaterSplash,
  scheduleTimeout,
  setIsAnimatingLoot,
  setIsMultiWaypointWalk,
  setIsNinjaHeroWalking,
  setIsMidMultiWaypoint,
  setMoveDurationMs,
  setWalkStep,
  setPathHistory
}: UseHeroMovementParams) {
  const navigateTo = useCallback((
    targetX: number,
    targetY: number,
    targetZone: number,
    targetDepth?: number,
    isInteract = false,
    occluderType: string | null = null,
    collarBounds: CollarBounds | null = null
  ): Waypoint[] => {
    if (!puzzle) return [];
    if (level.WorldStageComponent) {
      const end = stageRef.current?.routeTo({ x: targetX, y: targetY }, isInteract);
      return end ? [{ ...end, depth: targetDepth || 3, zone: targetZone }] : [];
    }
    const lastPos = pathHistory[pathHistory.length - 1];
    const primary = computeNavigationPath({
      lastPos,
      targetX,
      targetY,
      targetZone,
      targetDepth,
      isInteract,
      occluderType,
      collarBounds,
      isCaveType: Boolean(level.mechanics.isCaveType || level.mechanics.hasWalls),
      useIsotropic,
      worldWidth,
      worldHeight: navigationWorldHeight(level.id, worldHeight),
      yScale,
      obstacleSegments,
      obstaclePolygons,
      caveWallVertices: CAVE_WALL_VERTICES
    });
    if (primary.length > 0 || !garden || !lastPos) return primary;
    // Garden rescue: escape a statue/lantern blocker the hero is wedged in, and/or stop at
    // the nearest standable point when the target itself sits inside a blocker.
    const rescue = computeGardenWalkPath(lastPos, { x: targetX, y: targetY }, GARDEN_SCREENS);
    return rescue.map(p => ({ x: p.x, y: p.y, depth: targetDepth || 3, zone: targetZone }));
  }, [puzzle, pathHistory, level.id, level.WorldStageComponent, level.mechanics.isCaveType, level.mechanics.hasWalls, garden, obstacleSegments, obstaclePolygons, useIsotropic, worldWidth, worldHeight, yScale]);

  const walkWaypointsStepByStep = useCallback((
    waypoints: readonly Waypoint[],
    startPos: Point2D,
    wasFullBeforeMove: boolean,
    onArriveSync?: () => void
  ): Promise<boolean> => {
    if (waypoints.length === 0) {
      if (onArriveSync) onArriveSync();
      return Promise.resolve(true);
    }
    setIsAnimatingLoot(true);
    let lastP: Point2D = startPos;
    const sessionId = ++walkSessionRef.current;
    const stage = stageRef.current;
    if (stage) {
      const end = waypoints[waypoints.length - 1];
      return stage.walkTo(end).then((arrived) => {
        // The game was reset meanwhile
        if (walkSessionRef.current !== sessionId) return false;
        setPathHistory(prev => [...prev, arrived ? end : { ...end, ...stage.position(), zone: prev[prev.length - 1]?.zone ?? 1 }]);
        if (arrived) onArriveSync?.();
        else setIsAnimatingLoot(false);
        return arrived;
      });
    }
    setIsMultiWaypointWalk(waypoints.length > 1);
    if (garden) setIsNinjaHeroWalking(true);
    const gardenDurations = garden
      ? computeGardenWaypointDurations(startPos, waypoints, GARDEN_SCREENS)
      : null;

    const caveSteps = level.mechanics.isCaveType ? planWalk(startPos, waypoints, yScale) : null;

    return new Promise<boolean>((resolve) => {
      const runStep = (idx: number) => {
        if (walkSessionRef.current !== sessionId) {
          setIsMidMultiWaypoint(false);
          setIsMultiWaypointWalk(false);
          setIsNinjaHeroWalking(false);
          resolve(false);
          return;
        }
        const wp = waypoints[idx];
        const dx = wp.x - lastP.x;
        const dy = wp.y - lastP.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const pace = seaView?.stepWalk;
        const stepRate = pace ? pace.stepRate : (useIsotropic ? 14 : 35);
        const minStepMs = pace ? pace.minStepMs : (useIsotropic ? 180 : 250);
        const maxStepMs = pace ? pace.maxStepMs : 800;
        const baseDuration = gardenDurations
          ? gardenDurations[idx]
          : Math.min(maxStepMs, Math.max(minStepMs, Math.round(dist * stepRate)));
        const duration = caveSteps ? caveSteps[idx].durationMs : getDivingMoveDurationMs(
          level,
          baseDuration,
          inventoryRef.current,
          isTransformedRef.current,
          wasFullBeforeMove
        );

        maybeTriggerWaterSplash(lastP, wp);
        if (waypoints.length > 1) {
          setIsMidMultiWaypoint(idx < waypoints.length - 1);
        }
        setMoveDurationMs(duration);
        if (caveSteps) setWalkStep({ ...caveSteps[idx], to: wp });
        setPathHistory(prev => [...prev, wp]);
        lastP = wp;

        scheduleTimeout(() => {
          if (walkSessionRef.current !== sessionId) {
            setIsMidMultiWaypoint(false);
            setIsMultiWaypointWalk(false);
            setIsNinjaHeroWalking(false);
            resolve(false);
            return;
          }
          if (idx + 1 < waypoints.length) {
            runStep(idx + 1);
          } else {
            setIsMidMultiWaypoint(false);
            setIsMultiWaypointWalk(false);
            setIsNinjaHeroWalking(false);
            if (caveSteps) setMoveDurationMs(CAVE_GLIDE_MS);
            if (onArriveSync) onArriveSync();
            resolve(true);
          }
        }, duration);
      };

      runStep(0);
    });
  }, [level, garden, seaView, useIsotropic, yScale, maybeTriggerWaterSplash, scheduleTimeout]);

  return { navigateTo, walkWaypointsStepByStep };
}
