import { DEEP_CAVE_HERO_RADIUS } from '../constants.ts';
import type {
  CaveWallVertices,
  CollarBounds,
  LevelDefinition,
  ObstacleSegment,
  PathfindingOptions,
  PathHistoryPoint,
  Point2D,
  PuzzleEntity,
  ProceduralGeometry,
  Waypoint
} from '../types/index.ts';
import { getCorridorBounds } from './geometry.ts';
import { checkPolygonCollision, findGlobalPath, isPointInPolygon } from './pathfinding.ts';
import { getBrokenRockSegmentIndices, isSegmentedRock, isSegmentedRockPassable } from './rules.ts';
import { checkCollision, getRockCollarExtent, getSegmentedRockSegmentCenter } from './visibility.ts';
import { isInShipwreckAirPocket } from '../levels/shipwreck/geometry.ts';

/**
 * Count unique values in an array.
 */
export const uniqueCount = <T>(arr: readonly T[]): number => new Set(arr).size;

/**
 * Compute waypoints for navigation between zones in the underground level.
 * Ensures the player moves through valid junction points when crossing
 * between left/right branches of the mine.
 */
export const computeWaypoints = (
  fromZone: number,
  toZone: number,
  startPos: Point2D | null = null,
  _endPos: Point2D | null = null
): Waypoint[] => {
  const waypoints: Waypoint[] = [];
  const leftZones = [2, 4];
  const rightZones = [3, 5];

  const leftX = 33;
  const rightX = 72;
  const topCrossingY = 10;    // Above pillar (visual range: y=20–76)
  const bottomCrossingY = 74; // Below pillar, but above rock_final_1

  const useTopY = (startPos && startPos.y > topCrossingY && startPos.y <= 20)
    ? startPos.y
    : topCrossingY;

  // Add corridor-centering waypoints to prevent clipping wall corners BEFORE crossing
  if (leftZones.includes(fromZone) && !leftZones.includes(toZone)) {
    waypoints.push({
      x: leftX,
      y: Math.max(fromZone, toZone) >= 6 ? bottomCrossingY : useTopY,
      depth: 3,
      zone: fromZone
    });
  } else if (rightZones.includes(fromZone) && !rightZones.includes(toZone)) {
    waypoints.push({
      x: rightX,
      y: Math.max(fromZone, toZone) >= 6 ? bottomCrossingY : useTopY,
      depth: 3,
      zone: fromZone
    });
  }

  // 1. Crossing between branches
  if (
    (leftZones.includes(fromZone) && rightZones.includes(toZone)) ||
    (rightZones.includes(fromZone) && leftZones.includes(toZone))
  ) {
    if (Math.max(fromZone, toZone) >= 6) {
      waypoints.push({ x: 50, y: bottomCrossingY, depth: 3, zone: 6 });
    } else {
      waypoints.push({ x: 50, y: useTopY, depth: 3, zone: 1 });
    }
  }
  // 2. Entering branches from top
  else if (fromZone === 1 && (leftZones.includes(toZone) || rightZones.includes(toZone))) {
    waypoints.push({ x: 50, y: useTopY, depth: 3, zone: 1 });
  }
  // 3. Exiting branches to top
  else if (toZone === 1 && (leftZones.includes(fromZone) || rightZones.includes(fromZone))) {
    waypoints.push({ x: 50, y: useTopY, depth: 3, zone: 1 });
  }
  // 4. Entering branches from bottom
  else if (fromZone >= 6 && (leftZones.includes(toZone) || rightZones.includes(toZone))) {
    waypoints.push({ x: 50, y: bottomCrossingY, depth: 3, zone: 6 });
  }
  // 5. Exiting branches to bottom
  else if (toZone >= 6 && (leftZones.includes(fromZone) || rightZones.includes(fromZone))) {
    waypoints.push({ x: 50, y: bottomCrossingY, depth: 3, zone: 6 });
  }

  // Add corridor-centering waypoints AFTER crossing
  if (leftZones.includes(toZone) && !leftZones.includes(fromZone)) {
    waypoints.push({
      x: leftX,
      y: Math.max(fromZone, toZone) >= 6 ? bottomCrossingY : useTopY,
      depth: 3,
      zone: toZone
    });
  } else if (rightZones.includes(toZone) && !rightZones.includes(fromZone)) {
    waypoints.push({
      x: rightX,
      y: Math.max(fromZone, toZone) >= 6 ? bottomCrossingY : useTopY,
      depth: 3,
      zone: toZone
    });
  }

  return waypoints;
};

/**
 * Infers which zone a clicked (x, y) coordinate belongs to for vertical/cave levels.
 */
export const inferTargetZone = (
  level: Pick<LevelDefinition, 'id' | 'mechanics'> | null | undefined,
  targetX: number,
  targetY: number,
  currentZone = 1,
  geometry: ProceduralGeometry | null | undefined = null
): number => {
  if (level?.mechanics?.useIsotropicCoords) {
    return currentZone;
  }
  if (level?.mechanics?.isCaveType) {
    if (targetY < 20) return 1;
    if (targetY < 45) return targetX < 50 ? 2 : 3;
    if (targetY < 68) return targetX < 50 ? 4 : 5;
    if (targetY < 83) return 6;
    if (targetY < 90) return 7;
    if (targetY < 95) return 8;
    return 9;
  }
  if (level?.id === 'underwater') {
    if (targetY < 37) return 1;
    if (targetY < 61) return 2;
    return 3;
  }
  if (level?.id === 'shipwreck') {
    if (isInShipwreckAirPocket(targetX, targetY)) return 5;
    if (targetX >= 66 && targetY > 33 && targetY <= 64) return 4;
    if (targetX >= 52 && targetX < 66 && targetY <= 74) return 3;
    if (targetX >= 28 && targetX < 54 && targetY <= 80) return 2;
    return 1;
  }
  if (level?.id === 'home_village') {
    const splitY = typeof geometry?.zoneSplitY === 'number' ? geometry.zoneSplitY : 30;
    return targetY < splitY ? 2 : 1;
  }
  if (level?.id === 'shipwreck_v2') {
    return currentZone;
  }
  return currentZone;
};

export interface ComputeNavigationPathParams {
  lastPos: PathHistoryPoint | undefined;
  targetX: number;
  targetY: number;
  targetZone: number;
  targetDepth?: number;
  isInteract?: boolean;
  occluderType?: string | null;
  collarBounds?: CollarBounds | null;
  isCaveType: boolean;
  useIsotropic: boolean;
  worldWidth?: number;
  worldHeight: number;
  yScale: number;
  obstacleSegments: readonly ObstacleSegment[];
  obstaclePolygons: ReadonlyArray<readonly Point2D[]>;
  caveWallVertices?: CaveWallVertices | null;
}

const mapPathToWaypoints = (
  rawPath: readonly Point2D[],
  yScale: number,
  depth: number,
  zone: number
): Waypoint[] =>
  rawPath.map((p) => ({
    x: p.x,
    y: p.y / yScale,
    depth,
    zone
  }));

export function resolveCaveNavigationConfig(
  useIsotropic: boolean,
  worldWidth = 100,
  worldHeight = 250
): { res: number; pathOpts: PathfindingOptions; pathBounds: { width: number; height: number } } {
  const isCompact2DWorld = !useIsotropic && worldHeight <= 120;
  const res = useIsotropic ? 2.5 : (isCompact2DWorld ? 1.5 : 2.5);
  const pathOpts: PathfindingOptions = useIsotropic
    ? { radius: DEEP_CAVE_HERO_RADIUS, maxIters: 25000, cornerClearance: 1.5 }
    : isCompact2DWorld
      ? { radius: 1.4, maxIters: 20000, cornerClearance: 0.9 }
      : { radius: 2.2, maxIters: 25000, cornerClearance: 1.4 };
  return { res, pathOpts, pathBounds: { width: worldWidth, height: worldHeight } };
}

function getTightCavePathConfig(
  useIsotropic: boolean,
  worldHeight: number,
  res: number,
  pathOpts: PathfindingOptions
): { tightRes: number; tightOpts: PathfindingOptions } {
  const isCompact2DWorld = !useIsotropic && worldHeight <= 120;
  const tightRes = useIsotropic ? Math.min(res, 2.0) : res;
  const tightOpts: PathfindingOptions = {
    ...pathOpts,
    radius: useIsotropic ? Math.min(pathOpts.radius ?? DEEP_CAVE_HERO_RADIUS, 1.65) : (isCompact2DWorld ? 1.0 : 1.35),
    cornerClearance: useIsotropic ? Math.min(pathOpts.cornerClearance ?? 1.5, 0.85) : (isCompact2DWorld ? 0.5 : 0.7)
  };
  return { tightRes, tightOpts };
}

function findPathWithTightFallback(
  startPt: Point2D,
  goalPt: Point2D,
  obstacleSegments: readonly ObstacleSegment[],
  pathBounds: { width: number; height: number },
  obstaclePolygons: readonly (readonly Point2D[])[],
  res: number,
  pathOpts: PathfindingOptions,
  tightRes: number,
  tightOpts: PathfindingOptions
): Point2D[] {
  const primary = findGlobalPath(startPt, goalPt, obstacleSegments, pathBounds, obstaclePolygons, res, pathOpts);
  if (primary.length > 0) return primary;
  return findGlobalPath(startPt, goalPt, obstacleSegments, pathBounds, obstaclePolygons, tightRes, tightOpts);
}

function nudgeGoalOffWallLip(
  startPt: Point2D,
  goalPt: Point2D,
  obstacleSegments: readonly ObstacleSegment[],
  pathBounds: { width: number; height: number },
  obstaclePolygons: readonly (readonly Point2D[])[],
  res: number,
  pathOpts: PathfindingOptions,
  tightRes: number,
  tightOpts: PathfindingOptions
): Point2D[] {
  if (obstaclePolygons.length === 0) return [];
  const dx = startPt.x - goalPt.x;
  const dy = startPt.y - goalPt.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 2.2) return [];

  const ux = dx / dist;
  const uy = dy / dist;
  const goalInPoly = obstaclePolygons.some(poly => isPointInPolygon(goalPt, poly));
  const blockingSegs = goalInPoly ? obstacleSegments.filter(s => s.isRock) : obstacleSegments;
  const stepDistances = goalInPoly ? [2.0, 3.8, 6.0] : [2.0];

  for (const d of stepDistances) {
    if (d >= dist - 0.5) continue;
    const cand: Point2D = { x: goalPt.x + ux * d, y: goalPt.y + uy * d };
    if (obstaclePolygons.some(poly => isPointInPolygon(cand, poly))) continue;
    if (blockingSegs.length > 0 && checkCollision(cand, goalPt, blockingSegs)) continue;
    const nudgedPath = findPathWithTightFallback(
      startPt,
      cand,
      obstacleSegments,
      pathBounds,
      obstaclePolygons,
      res,
      pathOpts,
      tightRes,
      tightOpts
    );
    if (nudgedPath.length > 0) return nudgedPath;
  }

  return [];
}

/**
 * Clamp a sequence of world-space waypoints to a maximum cumulative distance
 * measured in visibility-scaled space `(x, y * yScale)`.
 */
export function clampCaveWaypointsToLightRadius(
  startPos: Point2D,
  waypoints: readonly Waypoint[],
  maxScaledDist: number,
  yScale: number
): { waypoints: Waypoint[]; clamped: boolean } {
  if (waypoints.length === 0 || maxScaledDist <= 0) {
    return { waypoints: [], clamped: waypoints.length > 0 };
  }

  const out: Waypoint[] = [];
  let prev: Point2D = { x: startPos.x, y: startPos.y };
  let remaining = maxScaledDist;

  for (const wp of waypoints) {
    const dx = wp.x - prev.x;
    const dyScaled = (wp.y - prev.y) * yScale;
    const segLen = Math.hypot(dx, dyScaled);
    if (segLen <= remaining + 1e-6) {
      out.push(wp);
      remaining = Math.max(0, remaining - segLen);
      prev = { x: wp.x, y: wp.y };
    } else {
      const ratio = segLen > 1e-6 ? remaining / segLen : 0;
      if (ratio > 1e-4) {
        out.push({
          ...wp,
          x: prev.x + dx * ratio,
          y: prev.y + (wp.y - prev.y) * ratio
        });
      }
      return { waypoints: out, clamped: true };
    }
  }

  return { waypoints: out, clamped: false };
}

export interface SegmentedRockBreachTarget {
  rock: PuzzleEntity;
  segmentIndex: number;
  intent: 'peek' | 'squeeze';
  breachCenter: Point2D;
  peepPoint: Point2D;
  nudgePoint: Point2D;
  path: Waypoint[];
}

export interface FindSegmentedRockBreachParams {
  lastPos: PathHistoryPoint | undefined;
  targetX: number;
  targetY: number;
  puzzleEntities: readonly PuzzleEntity[];
  defeated: readonly string[];
  caveWallVertices?: CaveWallVertices | null;
  obstacleSegments: readonly ObstacleSegment[];
  obstaclePolygons: ReadonlyArray<readonly Point2D[]>;
  worldWidth?: number;
  worldHeight: number;
  yScale: number;
  useIsotropic: boolean;
  levelId?: string;
}

/**
 * Resolves clicks inside a broken rock gap (`peek`) or blocked clicks trying to cross
 * an impassable segmented rock barrier (`squeeze`), snapping the hero cleanly in front
 * of the broken breach on their current reachable side.
 */
export const findSegmentedRockBreachTarget = ({
  lastPos,
  targetX,
  targetY,
  puzzleEntities,
  defeated,
  caveWallVertices,
  obstacleSegments,
  obstaclePolygons,
  worldWidth = 100,
  worldHeight,
  yScale,
  useIsotropic,
  levelId
}: FindSegmentedRockBreachParams): SegmentedRockBreachTarget | null => {
  if (!lastPos) return null;
  const { res, pathOpts, pathBounds } = resolveCaveNavigationConfig(useIsotropic, worldWidth, worldHeight);
  const startPt: Point2D = { x: lastPos.x, y: lastPos.y * yScale };

  interface CandidateMatch {
    rock: PuzzleEntity;
    segmentIndex: number;
    intent: 'peek' | 'squeeze';
    breachCenter: Point2D;
    peepPoint: Point2D;
    nudgePoint: Point2D;
    scoreDist: number;
  }

  const candidates: CandidateMatch[] = [];

  for (const rock of puzzleEntities) {
    if (!isSegmentedRock(rock) || defeated.includes(rock.id) || isSegmentedRockPassable(rock, defeated)) {
      continue;
    }
    const broken = getBrokenRockSegmentIndices(rock, defeated);
    if (broken.length === 0) continue;

    const cb = getRockCollarExtent(rock, caveWallVertices);
    const isVertical = cb.orientation === 'vertical';
    const segCount = Math.max(1, rock.rockSegments!.length);

    const minCross = isVertical ? cb.xLeft : cb.yTop;
    const maxCross = isVertical ? cb.xRight : cb.yBottom;
    const midCross = (minCross + maxCross) * 0.5;
    const spanCross = maxCross - minCross;

    const minAlong = isVertical ? cb.yTop : cb.xLeft;
    const maxAlong = isVertical ? cb.yBottom : cb.xRight;
    const segLen = (maxAlong - minAlong) / segCount;

    const heroCross = isVertical ? lastPos.x : lastPos.y;
    const targetCross = isVertical ? targetX : targetY;
    const targetAlong = isVertical ? targetY : targetX;
    const heroAlong = isVertical ? lastPos.y : lastPos.x;
    const heroSide = heroCross <= midCross ? -1 : 1;

    // 1. Direct click in/around a broken boulder gap => 'peek'
    const nearCrossLip = Math.abs(targetCross - midCross) <= spanCross * 0.65 + (useIsotropic ? 2.2 : 1.3);
    const insideAlongCorridor = targetAlong >= minAlong - 1.2 && targetAlong <= maxAlong + 1.2;

    let intent: 'peek' | 'squeeze' | null = null;
    let aimAlong = targetAlong;

    if (nearCrossLip && insideAlongCorridor) {
      const clickBroken = broken.find(idx => {
        const c = minAlong + (idx + 0.5) * segLen;
        return Math.abs(targetAlong - c) <= segLen * 0.85;
      });
      if (clickBroken !== undefined) {
        intent = 'peek';
        aimAlong = targetAlong;
      }
    }

    // 2. Click on the opposite side of the rock from the hero => 'squeeze'
    if (!intent) {
      const oppositeSides = (heroCross - midCross) * (targetCross - midCross) < 0;
      if (oppositeSides) {
        const denom = targetCross - heroCross;
        const t = Math.abs(denom) > 1e-6 ? (midCross - heroCross) / denom : 0.5;
        const crossAtMid = heroAlong + t * (targetAlong - heroAlong);
        if (crossAtMid >= minAlong - 4.0 && crossAtMid <= maxAlong + 4.0) {
          intent = 'squeeze';
          aimAlong = crossAtMid;
        }
      }
    }

    if (!intent) continue;

    // Pick closest broken segment to the click/crossing coordinate
    let bestSeg = broken[0];
    let bestSegDist = Infinity;
    for (const idx of broken) {
      const center = minAlong + (idx + 0.5) * segLen;
      const d = Math.abs(center - aimAlong);
      if (d < bestSegDist) {
        bestSegDist = d;
        bestSeg = idx;
      }
    }

    const breachCenter = getSegmentedRockSegmentCenter(rock, bestSeg, caveWallVertices);
    const centerAlong = isVertical ? breachCenter.y : breachCenter.x;
    const wallMargin = useIsotropic ? DEEP_CAVE_HERO_RADIUS * 0.85 : 2.1;
    const alignedAlong = Math.max(minAlong + wallMargin, Math.min(maxAlong - wallMargin, centerAlong));

    const facingEdge = heroSide < 0 ? minCross : maxCross;
    const nudgeCross = heroSide < 0 ? minCross + (yScale > 1 ? 0.12 : 0.35) : maxCross - (yScale > 1 ? 0.12 : 0.35);

    const offsets = isVertical
      ? [1.2, 2.0, 2.8, 3.6]
      : yScale > 1
        ? [0.55, 0.95, 1.4, 2.0]
        : [1.2, 2.0, 2.8, 3.6];

    let chosenPeep: Point2D | null = null;
    for (const d of offsets) {
      const cross = facingEdge + heroSide * d;
      const cand: Point2D = isVertical ? { x: cross, y: alignedAlong } : { x: alignedAlong, y: cross };
      if (obstaclePolygons.some(poly => isPointInPolygon({ x: cand.x, y: cand.y * yScale }, poly))) {
        continue;
      }
      const alreadyClose = Math.hypot(cand.x - lastPos.x, (cand.y - lastPos.y) * yScale) <= 0.45;
      if (alreadyClose) {
        chosenPeep = cand;
        break;
      }
      const tryPath = findGlobalPath(
        startPt,
        { x: cand.x, y: cand.y * yScale },
        obstacleSegments,
        pathBounds,
        obstaclePolygons,
        res,
        pathOpts
      );
      if (tryPath.length > 0) {
        chosenPeep = cand;
        break;
      }
    }

    if (!chosenPeep) continue;

    const nudgePoint: Point2D = isVertical ? { x: nudgeCross, y: alignedAlong } : { x: alignedAlong, y: nudgeCross };
    candidates.push({
      rock,
      segmentIndex: bestSeg,
      intent,
      breachCenter,
      peepPoint: chosenPeep,
      nudgePoint,
      scoreDist: Math.hypot(chosenPeep.x - lastPos.x, (chosenPeep.y - lastPos.y) * yScale)
    });
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => a.scoreDist - b.scoreDist);
  const picked = candidates[0];

  const zone = inferTargetZone({ id: levelId || 'underground', mechanics: { isCaveType: true, useIsotropicCoords: useIsotropic } }, picked.peepPoint.x, picked.peepPoint.y, lastPos.zone || 1);
  const alreadyThere = Math.hypot(picked.peepPoint.x - lastPos.x, (picked.peepPoint.y - lastPos.y) * yScale) <= 0.45;
  const rawPath = alreadyThere
    ? []
    : findGlobalPath(
        startPt,
        { x: picked.peepPoint.x, y: picked.peepPoint.y * yScale },
        obstacleSegments,
        pathBounds,
        obstaclePolygons,
        res,
        pathOpts
      );

  return {
    ...picked,
    path: rawPath.length > 0 ? mapPathToWaypoints(rawPath, yScale, 3, zone) : []
  };
};

/**
 * Computes a walkable waypoint sequence from `lastPos` to `(targetX, targetY)`,
 * handling cave A* pathfinding, obstacle collar approach standoffs, and open-level hops.
 */
export const computeNavigationPath = ({
  lastPos,
  targetX,
  targetY,
  targetZone,
  targetDepth = 3,
  isInteract = false,
  occluderType = null,
  collarBounds = null,
  isCaveType,
  useIsotropic,
  worldWidth = 100,
  worldHeight,
  yScale,
  obstacleSegments,
  obstaclePolygons,
  caveWallVertices
}: ComputeNavigationPathParams): Waypoint[] => {
  const depth = targetDepth || 3;

  if (isCaveType && lastPos) {
    const { res, pathOpts, pathBounds } = resolveCaveNavigationConfig(useIsotropic, worldWidth, worldHeight);
    const { tightRes, tightOpts } = getTightCavePathConfig(useIsotropic, worldHeight, res, pathOpts);
    const startPt: Point2D = { x: lastPos.x, y: lastPos.y * yScale };
    let finalTargetX = targetX;
    let finalTargetY = targetY;

    if (occluderType === 'rock' || occluderType === 'chasm' || occluderType === 'guardian') {
      let isAlreadyInRange = false;
      let altTargetX: number | null = null;
      let altTargetY: number | null = null;

      if (collarBounds) {
        if (collarBounds.orientation === 'vertical') {
          finalTargetY = Math.max(collarBounds.yTop + 3, Math.min(collarBounds.yBottom - 3, lastPos.y));
          const isLeft = lastPos.x <= targetX;
          finalTargetX = isLeft ? collarBounds.xLeft - 4.0 : collarBounds.xRight + 4.0;
          altTargetX = isLeft ? collarBounds.xRight + 4.0 : collarBounds.xLeft - 4.0;
          altTargetY = finalTargetY;
          const yDist = Math.max(0, Math.max(collarBounds.yTop - lastPos.y, lastPos.y - collarBounds.yBottom));
          isAlreadyInRange = yDist <= 2 && Math.abs(lastPos.x - targetX) <= 7.0;
          if (!isAlreadyInRange) {
            finalTargetY = Math.max(collarBounds.yTop + 3, Math.min(collarBounds.yBottom - 3, targetY));
            altTargetY = finalTargetY;
          }
        } else {
          const isAbove = lastPos.y <= targetY;
          const yStandoff = 4.0 / yScale;
          finalTargetY = isAbove ? collarBounds.yTop - yStandoff : collarBounds.yBottom + yStandoff;
          altTargetY = isAbove ? collarBounds.yBottom + yStandoff : collarBounds.yTop - yStandoff;
          const xDist = Math.max(0, Math.max(collarBounds.xLeft - lastPos.x, lastPos.x - collarBounds.xRight));
          isAlreadyInRange = xDist <= 2 && Math.abs(lastPos.y - targetY) <= (7.0 / yScale);
          finalTargetX = Math.max(collarBounds.xLeft + 3, Math.min(collarBounds.xRight - 3, isAlreadyInRange ? lastPos.x : targetX));
          altTargetX = finalTargetX;
        }
      } else {
        const bounds = getCorridorBounds(targetY, caveWallVertices ?? undefined, targetX >= 50);
        const isAbove = lastPos.y <= targetY;
        finalTargetY = isAbove ? targetY - 1.5 - 1.2 : targetY + 1.5 + 1.2;
        altTargetY = isAbove ? targetY + 1.5 + 1.2 : targetY - 1.5 - 1.2;

        const xDist = Math.max(0, Math.max(bounds.xLeft - lastPos.x, lastPos.x - bounds.xRight));
        const yDist = Math.abs(lastPos.y - targetY);
        isAlreadyInRange = xDist <= 2 && yDist <= 3.8;
        finalTargetX = Math.max(bounds.xLeft + 3, Math.min(bounds.xRight - 3, isAlreadyInRange ? lastPos.x : targetX));
        altTargetX = finalTargetX;
      }

      if (isAlreadyInRange) {
        const wallOnlySegs = obstacleSegments.filter(s => !s.isRock);
        if (checkCollision(startPt, { x: targetX, y: targetY * yScale }, wallOnlySegs)) {
          isAlreadyInRange = false;
        }
      }

      let rawPath = findGlobalPath(
        startPt,
        { x: finalTargetX, y: finalTargetY * yScale },
        obstacleSegments,
        pathBounds,
        obstaclePolygons,
        res,
        pathOpts
      );

      if (rawPath.length === 0 && altTargetX !== null && altTargetY !== null) {
        rawPath = findGlobalPath(
          startPt,
          { x: altTargetX, y: altTargetY * yScale },
          obstacleSegments,
          pathBounds,
          obstaclePolygons,
          res,
          pathOpts
        );
      }

      if (rawPath.length === 0) {
        rawPath = findGlobalPath(
          startPt,
          { x: finalTargetX, y: finalTargetY * yScale },
          obstacleSegments,
          pathBounds,
          obstaclePolygons,
          tightRes,
          tightOpts
        );
      }

      if (rawPath.length === 0 && altTargetX !== null && altTargetY !== null) {
        rawPath = findGlobalPath(
          startPt,
          { x: altTargetX, y: altTargetY * yScale },
          obstacleSegments,
          pathBounds,
          obstaclePolygons,
          tightRes,
          tightOpts
        );
      }

      if (rawPath.length > 0) {
        return mapPathToWaypoints(rawPath, yScale, depth, targetZone);
      }
      if (isAlreadyInRange) {
        return [{ x: lastPos.x, y: lastPos.y, depth, zone: targetZone }];
      }
      return [];
    }

    let appliedStopOffset = 0;
    if (isInteract) {
      const stopOffset = useIsotropic ? DEEP_CAVE_HERO_RADIUS + 1.5 : 3.5;
      const dx = finalTargetX - lastPos.x;
      const dy = finalTargetY - lastPos.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist > stopOffset) {
        finalTargetX = finalTargetX - (dx / dist) * stopOffset;
        finalTargetY = finalTargetY - (dy / dist) * stopOffset;
        appliedStopOffset = stopOffset;
      } else if (dist > 0) {
        finalTargetX = lastPos.x;
        finalTargetY = lastPos.y;
      }
    }

    const goalPt: Point2D = { x: finalTargetX, y: finalTargetY * yScale };
    let rawPath = findPathWithTightFallback(
      startPt,
      goalPt,
      obstacleSegments,
      pathBounds,
      obstaclePolygons,
      res,
      pathOpts,
      tightRes,
      tightOpts
    );

    // If the naive straight-line backoff landed inside a wall/obstacle, path directly
    // to the entity and back off along the final unobstructed approach segment instead.
    if (rawPath.length === 0 && appliedStopOffset > 0) {
      const directPath = findPathWithTightFallback(
        startPt,
        { x: targetX, y: targetY * yScale },
        obstacleSegments,
        pathBounds,
        obstaclePolygons,
        res,
        pathOpts,
        tightRes,
        tightOpts
      );
      if (directPath.length > 0) {
        const lastIdx = directPath.length - 1;
        const prevPt = lastIdx > 0 ? directPath[lastIdx - 1] : startPt;
        const endPt = directPath[lastIdx];
        const sdx = endPt.x - prevPt.x;
        const sdy = endPt.y - prevPt.y;
        const sDist = Math.hypot(sdx, sdy);
        if (sDist > appliedStopOffset) {
          const backedOff: Point2D = {
            x: endPt.x - (sdx / sDist) * appliedStopOffset,
            y: endPt.y - (sdy / sDist) * appliedStopOffset
          };
          const inSolidPoly = obstaclePolygons.some(poly => isPointInPolygon(backedOff, poly));
          const hitsSeg = checkCollision(prevPt, backedOff, obstacleSegments);
          const hitsPoly = checkPolygonCollision(prevPt, backedOff, obstaclePolygons);
          if (!inSolidPoly && !hitsSeg && !hitsPoly) {
            directPath[lastIdx] = backedOff;
          }
        }
        rawPath = directPath;
      }
    }

    if (rawPath.length === 0 && !isInteract) {
      rawPath = nudgeGoalOffWallLip(
        startPt,
        goalPt,
        obstacleSegments,
        pathBounds,
        obstaclePolygons,
        res,
        pathOpts,
        tightRes,
        tightOpts
      );
    }

    return mapPathToWaypoints(rawPath, yScale, depth, targetZone);
  }

  const waypoints = computeWaypoints(lastPos?.zone || 1, targetZone);
  const path = waypoints.map((wp) => ({ x: wp.x, y: wp.y, depth, zone: wp.zone }));

  let finalX = targetX;
  let finalY = targetY;

  if (isInteract) {
    const prevPoint = path.length > 0 ? path[path.length - 1] : lastPos;
    if (prevPoint) {
      const dx = finalX - prevPoint.x;
      const dy = finalY - prevPoint.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist > 0) {
        finalX = finalX - (dx / dist) * 3.5;
        finalY = finalY - (dy / dist) * 3.5;
      }
    }
  }

  return [{ x: finalX, y: finalY, depth, zone: targetZone }];
};
