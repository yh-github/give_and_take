import {
  getCorridorBounds,
  isPointInPolygon,
  normalizeWallPolyline
} from './geometry.ts';
import {
  getBrokenRockSegmentIndices,
  isEntityCracked,
  isSegmentedRock,
  isSegmentedRockPassable
} from './rules.ts';
import type {
  CaveWallVertices,
  CollarBounds,
  MapNode,
  ObstacleSegment,
  Point2D,
  ProceduralGeometry,
  PuzzleEntity,
  RayIntersection,
  Segment2D
} from '../types/index.ts';

/**
 * Visibility Engine: Raycasting and Obstacle Management
 */

type RockBoxMeta = Omit<ObstacleSegment, 'a' | 'b'>;

interface ChamferInsets {
  left?: number;
  right?: number;
  top?: number;
  bottom?: number;
  chamferFrac?: number;
}

function pushClosedPolygonSegments(
  segments: ObstacleSegment[],
  pts: readonly Point2D[],
  meta: RockBoxMeta
): void {
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    if (Math.abs(a.x - b.x) < 1e-6 && Math.abs(a.y - b.y) < 1e-6) continue;
    segments.push({ a, b, ...meta });
  }
}

function pushBoxSegments(
  segments: ObstacleSegment[],
  minX: number,
  maxX: number,
  yTop: number,
  yBottom: number,
  meta: RockBoxMeta
): void {
  pushClosedPolygonSegments(
    segments,
    [
      { x: minX, y: yTop },
      { x: maxX, y: yTop },
      { x: maxX, y: yBottom },
      { x: minX, y: yBottom }
    ],
    meta
  );
}

/**
 * Pushes an inset chamfered-octagon hull inside `[minX, maxX] x [yTop, yBottom]`
 * so sight-blocking shadows wrap organically around boulders instead of forming a rectangular halo.
 */
const ROCK_CROSS_INSET = 0.24;
const ROCK_SEGMENTED_CROSS_INSET = 0.15;
const ROCK_END_INSET = 0.04;

function pushChamferedOctagonSegments(
  segments: ObstacleSegment[],
  minX: number,
  maxX: number,
  yTop: number,
  yBottom: number,
  meta: RockBoxMeta,
  insets: ChamferInsets = {}
): void {
  const w = Math.max(0.2, maxX - minX);
  const h = Math.max(0.2, yBottom - yTop);
  const leftInset = insets.left ?? 0.06;
  const rightInset = insets.right ?? 0.06;
  const topInset = insets.top ?? ROCK_CROSS_INSET;
  const botInset = insets.bottom ?? ROCK_CROSS_INSET;
  const x0 = minX + w * leftInset;
  const x3 = maxX - w * rightInset;
  const y0 = yTop + h * topInset;
  const y3 = yBottom - h * botInset;
  const frac = insets.chamferFrac ?? 0.14;
  const cwLeft = leftInset > 0 ? Math.max(0, (x3 - x0) * frac) : 0;
  const cwRight = rightInset > 0 ? Math.max(0, (x3 - x0) * frac) : 0;
  const chTop = topInset > 0 ? Math.max(0, (y3 - y0) * frac) : 0;
  const chBot = botInset > 0 ? Math.max(0, (y3 - y0) * frac) : 0;

  pushClosedPolygonSegments(
    segments,
    [
      { x: x0 + cwLeft, y: y0 },
      { x: x3 - cwRight, y: y0 },
      { x: x3, y: y0 + chTop },
      { x: x3, y: y3 - chBot },
      { x: x3 - cwRight, y: y3 },
      { x: x0 + cwLeft, y: y3 },
      { x: x0, y: y3 - chBot },
      { x: x0, y: y0 + chTop }
    ],
    meta
  );
}

/**
 * Single source of truth for non-segmented rock/gatekeeper obstacle segments:
 * sight-blocking rocks use an inset chamfered hull while non-sight barriers use the movement box.
 */
function pushRockObstacle(
  segments: ObstacleSegment[],
  minX: number,
  maxX: number,
  yTop: number,
  yBottom: number,
  meta: Omit<RockBoxMeta, 'blocksSight' | 'minX' | 'maxX' | 'yTop' | 'yBottom'>,
  isBlockingSight: boolean,
  insets?: ChamferInsets
): void {
  const fullMeta: RockBoxMeta = {
    ...meta,
    blocksSight: isBlockingSight,
    minX,
    maxX,
    yTop,
    yBottom
  };
  if (isBlockingSight) {
    pushChamferedOctagonSegments(segments, minX, maxX, yTop, yBottom, fullMeta, insets);
  } else {
    pushBoxSegments(segments, minX, maxX, yTop, yBottom, fullMeta);
  }
}

function pushSegmentedRockObstacles(
  segments: ObstacleSegment[],
  node: PuzzleEntity,
  defeated: readonly string[],
  minX: number,
  maxX: number,
  yTop: number,
  yBottom: number,
  isVertical: boolean
): void {
  const totalSegs = node.rockSegments!.length;
  const brokenSet = new Set(getBrokenRockSegmentIndices(node, defeated));
  const passable = isSegmentedRockPassable(node, defeated);

  for (let k = 0; k < totalSegs; k++) {
    if (brokenSet.has(k)) continue;
    const startExposed = k === 0 || brokenSet.has(k - 1);
    const endExposed = k === totalSegs - 1 || brokenSet.has(k + 1);
    if (isVertical) {
      const segH = (yBottom - yTop) / totalSegs;
      const segMinY = k === 0 ? yTop : Math.max(yTop, yTop + k * segH - 0.04);
      const segMaxY = k === totalSegs - 1 ? yBottom : Math.min(yBottom, yTop + (k + 1) * segH + 0.04);
      pushChamferedOctagonSegments(
        segments,
        minX,
        maxX,
        segMinY,
        segMaxY,
        {
          isRock: true,
          blocksSight: true,
          gateType: 'rock',
          rockId: node.id,
          yNode: node.y,
          minX,
          maxX,
          yTop: segMinY,
          yBottom: segMaxY
        },
        {
          left: ROCK_SEGMENTED_CROSS_INSET,
          right: ROCK_SEGMENTED_CROSS_INSET,
          top: startExposed ? ROCK_END_INSET : 0,
          bottom: endExposed ? ROCK_END_INSET : 0
        }
      );
    } else {
      const segW = (maxX - minX) / totalSegs;
      const segMinX = k === 0 ? minX : Math.max(minX, minX + k * segW - 0.04);
      const segMaxX = k === totalSegs - 1 ? maxX : Math.min(maxX, minX + (k + 1) * segW + 0.04);
      pushChamferedOctagonSegments(
        segments,
        segMinX,
        segMaxX,
        yTop,
        yBottom,
        {
          isRock: true,
          blocksSight: true,
          gateType: 'rock',
          rockId: node.id,
          yNode: node.y,
          minX: segMinX,
          maxX: segMaxX,
          yTop,
          yBottom
        },
        {
          left: startExposed ? ROCK_END_INSET : 0,
          right: endExposed ? ROCK_END_INSET : 0,
          top: ROCK_SEGMENTED_CROSS_INSET,
          bottom: ROCK_SEGMENTED_CROSS_INSET
        }
      );
    }
  }

  // Until required adjacent rocks are broken, full-width movement barrier stays solid (blocksSight: false)
  if (!passable) {
    pushBoxSegments(segments, minX, maxX, yTop, yBottom, {
      isRock: true,
      blocksSight: false,
      gateType: 'rock',
      rockId: node.id,
      yNode: node.y,
      minX,
      maxX,
      yTop,
      yBottom
    });
  }
}

function resolveCorridorXBounds(
  node: Pick<MapNode, 'x' | 'y'>,
  caveWallVertices: CaveWallVertices | null | undefined
): { minX: number; maxX: number } {
  if (caveWallVertices) {
    const bounds = getCorridorBounds(node.y, caveWallVertices, node.x >= 50);
    return { minX: bounds.xLeft, maxX: bounds.xRight };
  }
  if (node.y < 72) {
    return node.x < 50 ? { minX: 16, maxX: 49 } : { minX: 51, maxX: 82 };
  }
  return { minX: 31, maxX: 69 };
}

/**
 * Single source of truth for a gatekeeper/rock barrier's logical bounding box.
 */
export function getRockCollarExtent(
  node: Pick<MapNode, 'x' | 'y'> & { collarBounds?: CollarBounds | null },
  caveWallVertices?: CaveWallVertices | null
): CollarBounds {
  if (node.collarBounds) {
    return node.collarBounds;
  }
  const { minX, maxX } = resolveCorridorXBounds(node, caveWallVertices);
  return {
    orientation: 'horizontal',
    xLeft: minX,
    xRight: maxX,
    yTop: node.y - 1.5,
    yBottom: node.y + 1.5
  };
}

/**
 * Computes the logical center point of segment `segmentIndex` in a segmented rock barrier.
 */
export function getSegmentedRockSegmentCenter(
  node: Pick<MapNode, 'x' | 'y'> & Pick<PuzzleEntity, 'collarBounds' | 'rockSegments'>,
  segmentIndex: number,
  caveWallVertices?: CaveWallVertices | null
): Point2D {
  const cb = getRockCollarExtent(node, caveWallVertices);
  const segCount = Math.max(1, node.rockSegments?.length || 4);
  const idx = Math.max(0, Math.min(segCount - 1, segmentIndex));
  if (cb.orientation === 'vertical') {
    return {
      x: (cb.xLeft + cb.xRight) * 0.5,
      y: cb.yTop + ((idx + 0.5) / segCount) * (cb.yBottom - cb.yTop)
    };
  }
  return {
    x: cb.xLeft + ((idx + 0.5) / segCount) * (cb.xRight - cb.xLeft),
    y: (cb.yTop + cb.yBottom) * 0.5
  };
}

/**
 * Converts game state into a set of line segments for the raycaster.
 */
export function getObstacleSegments(
  mapNodes: ReadonlyArray<MapNode | PuzzleEntity> | null | undefined,
  caveWallVertices: CaveWallVertices | null | undefined,
  _unlockedZones: readonly number[] | null | undefined = undefined,
  defeated: readonly string[] = [],
  screens = 2.5
): ObstacleSegment[] {
  const segments: ObstacleSegment[] = [];
  const baseHeight = screens * 100;
  let maxBottomY = baseHeight;
  if (mapNodes) {
    for (const node of mapNodes) {
      if (typeof node.y === 'number') {
        const nodeBottom = (node.y + 1.5) * screens;
        if (nodeBottom > baseHeight) {
          maxBottomY = Math.max(maxBottomY, Math.ceil(nodeBottom + 4));
        }
      }
    }
  }
  const height = maxBottomY;

  // 1. Map Boundaries (bottom boundary lets torchlight shine onto decorative lower rocks while blocking movement)
  segments.push({ a: { x: 0, y: 0 }, b: { x: 100, y: 0 } });
  segments.push({ a: { x: 100, y: 0 }, b: { x: 100, y: height } });
  segments.push({ a: { x: 100, y: height }, b: { x: 0, y: height }, blocksSight: false });
  segments.push({ a: { x: 0, y: height }, b: { x: 0, y: 0 } });

  // 2. Cave Walls (Scaled to fit map height)
  const processPath = (vertices: readonly Point2D[], isPillar = false) => {
    for (let i = 0; i < vertices.length - 1; i++) {
      segments.push({
        a: { x: vertices[i].x, y: vertices[i].y * screens },
        b: { x: vertices[i + 1].x, y: vertices[i + 1].y * screens },
        isPillar,
        isOuterWall: !isPillar
      });
    }
  };

  if (caveWallVertices) {
    if (caveWallVertices.leftWall) processPath(caveWallVertices.leftWall, false);
    if (caveWallVertices.rightWall) processPath(caveWallVertices.rightWall, false);
    if (caveWallVertices.centralPillar && caveWallVertices.centralPillar.length > 0) {
      processPath(caveWallVertices.centralPillar, true);
      const p = caveWallVertices.centralPillar;
      segments.push({
        a: { x: p[p.length - 1].x, y: p[p.length - 1].y * screens },
        b: { x: p[0].x, y: p[0].y * screens },
        isPillar: true,
        isOuterWall: false
      });
    }
  }

  // 3. Rocks (Gatekeepers and Extra)
  if (mapNodes) {
    mapNodes.forEach(node => {
      const nodeId = node.id ?? '';
      const puzzleEnt = node as PuzzleEntity;
      const segmented = Boolean((node.isGatekeeper || node.isExtraRock) && isSegmentedRock(puzzleEnt));
      if (segmented) {
        const yTop = (node.y - 1.5) * screens;
        const yBottom = (node.y + 1.5) * screens;
        const { minX, maxX } = resolveCorridorXBounds(node, caveWallVertices);
        pushSegmentedRockObstacles(segments, puzzleEnt, defeated, minX, maxX, yTop, yBottom, false);
      } else if (node.isGatekeeper && !defeated.includes(nodeId)) {
        const yTop = (node.y - 1.5) * screens;
        const yBottom = (node.y + 1.5) * screens;
        const { minX, maxX } = resolveCorridorXBounds(node, caveWallVertices);
        const gateType = (node as PuzzleEntity).gateType;
        const isPeekable = Boolean((node as PuzzleEntity).peekable);
        const isCracked = isEntityCracked(node as PuzzleEntity, defeated);
        const isBlockingSight = gateType !== 'chasm' && gateType !== 'guardian' && !isPeekable && !isCracked;
        pushRockObstacle(
          segments,
          minX,
          maxX,
          yTop,
          yBottom,
          { isRock: true, gateType: gateType || 'rock', rockId: node.id, yNode: node.y },
          isBlockingSight,
          { left: 0, right: 0, top: ROCK_CROSS_INSET, bottom: ROCK_CROSS_INSET }
        );
      } else if (node.isExtraRock && !defeated.includes(nodeId)) {
        const sizeX = 2.5;
        const yTop = (node.y - 1.5) * screens;
        const yBottom = (node.y + 1.5) * screens;
        const minX = node.x - sizeX;
        const maxX = node.x + sizeX;
        pushRockObstacle(
          segments,
          minX,
          maxX,
          yTop,
          yBottom,
          { isRock: true, rockId: node.id, yNode: node.y },
          true
        );
      }
    });
  }

  return segments;
}

/**
 * Converts a procedural isotropic cave's geometry and active gatekeepers
 * into line segments for raycasting and pathfinding.
 */
export function getProceduralObstacleSegments(
  mapNodes: ReadonlyArray<MapNode | PuzzleEntity> | null | undefined,
  geometry: Pick<ProceduralGeometry, 'worldWidth' | 'worldHeight' | 'wallPolylines'> | null | undefined,
  defeated: readonly string[] = []
): ObstacleSegment[] {
  const segments: ObstacleSegment[] = [];
  const width = geometry?.worldWidth || 100;
  const height = geometry?.worldHeight || 256;

  // 1. World boundaries
  segments.push({ a: { x: 0, y: 0 }, b: { x: width, y: 0 } });
  segments.push({ a: { x: width, y: 0 }, b: { x: width, y: height } });
  segments.push({ a: { x: width, y: height }, b: { x: 0, y: height } });
  segments.push({ a: { x: 0, y: height }, b: { x: 0, y: 0 } });

  // 2. Extracted contour polylines (already in isotropic world coordinates)
  const wallPolylines = geometry?.wallPolylines || [];
  for (const poly of wallPolylines) {
    const normalized = normalizeWallPolyline(poly);
    if (!normalized) continue;
    const { points: pts, closed: isClosed, isPillar } = normalized;

    for (let i = 0; i < pts.length - 1; i++) {
      segments.push({
        a: { x: pts[i].x, y: pts[i].y },
        b: { x: pts[i + 1].x, y: pts[i + 1].y },
        isPillar,
        isOuterWall: !isPillar
      });
    }
    if (isClosed && pts.length > 2) {
      const first = pts[0];
      const last = pts[pts.length - 1];
      if (first.x !== last.x || first.y !== last.y) {
        segments.push({
          a: { x: last.x, y: last.y },
          b: { x: first.x, y: first.y },
          isPillar,
          isOuterWall: !isPillar
        });
      }
    }
  }

  // 3. Active gatekeeper obstacles (rocks, chasms, guardians)
  if (Array.isArray(mapNodes)) {
    for (const node of mapNodes) {
      const nodeId = node.id ?? '';
      const puzzleEnt = node as PuzzleEntity;
      const segmented = Boolean(node.isGatekeeper && isSegmentedRock(puzzleEnt));
      if (!(node.isGatekeeper || node.isExtraRock)) continue;
      if (!segmented && defeated.includes(nodeId)) continue;

      const cb = puzzleEnt.collarBounds;
      const minX = cb ? cb.xLeft : (node.x - 4);
      const maxX = cb ? cb.xRight : (node.x + 4);
      const yTop = cb ? cb.yTop : (node.y - 3);
      const yBottom = cb ? cb.yBottom : (node.y + 3);

      if (segmented) {
        pushSegmentedRockObstacles(
          segments,
          puzzleEnt,
          defeated,
          minX,
          maxX,
          yTop,
          yBottom,
          cb?.orientation === 'vertical'
        );
        continue;
      }

      const gateType = puzzleEnt.gateType;
      const isPeekable = Boolean(puzzleEnt.peekable);
      const isCracked = isEntityCracked(puzzleEnt, defeated);
      // Chasms, creature guardians, peekable barricades, and cracked rocks block walking, not torchlight
      const isBlockingSight = gateType !== 'chasm' && gateType !== 'guardian' && !isPeekable && !isCracked;
      const isVerticalCollar = cb?.orientation === 'vertical';
      const corridorInsets: ChamferInsets = node.isExtraRock
        ? { left: 0.08, right: 0.08, top: ROCK_CROSS_INSET, bottom: ROCK_CROSS_INSET }
        : isVerticalCollar
          ? { left: ROCK_CROSS_INSET, right: ROCK_CROSS_INSET, top: 0, bottom: 0 }
          : { left: 0, right: 0, top: ROCK_CROSS_INSET, bottom: ROCK_CROSS_INSET };

      pushRockObstacle(
        segments,
        minX,
        maxX,
        yTop,
        yBottom,
        { isRock: true, gateType: gateType || 'rock', rockId: node.id, yNode: node.y },
        isBlockingSight,
        corridorInsets
      );
    }
  }

  return segments;
}

/**
 * Ray-segment intersection from ray origin (r_px, r_py) and direction (r_dx, r_dy).
 * Uses a tiny segment-parameter epsilon so shared wall vertices do not leak rays.
 */
function getRaySegmentIntersection(
  r_px: number,
  r_py: number,
  r_dx: number,
  r_dy: number,
  segment: Segment2D
): RayIntersection | null {
  const s_px = segment.a.x;
  const s_py = segment.a.y;
  const s_dx = segment.b.x - segment.a.x;
  const s_dy = segment.b.y - segment.a.y;

  const det = s_dx * r_dy - s_dy * r_dx;
  if (Math.abs(det) < 1e-10) return null; // Parallel or nearly so

  const T2 = (r_dx * (s_py - r_py) + r_dy * (r_px - s_px)) / det;
  const T1 = (Math.abs(r_dx) > 1e-10)
    ? (s_px + s_dx * T2 - r_px) / r_dx
    : (s_py + s_dy * T2 - r_py) / r_dy;

  const T2_EPS = 1e-9;
  if (T1 < 0) return null;
  if (T2 < -T2_EPS || T2 > 1 + T2_EPS) return null;

  return {
    x: r_px + r_dx * T1,
    y: r_py + r_dy * T1,
    param: T1
  };
}

/**
 * Standard ray-segment intersection.
 * ray = { a: origin, b: point_on_ray }
 * segment = { a: start, b: end }
 */
function getIntersection(ray: Segment2D, segment: Segment2D): RayIntersection | null {
  return getRaySegmentIntersection(
    ray.a.x,
    ray.a.y,
    ray.b.x - ray.a.x,
    ray.b.y - ray.a.y,
    segment
  );
}

/**
 * Normalizes an angle in radians into [-Math.PI, Math.PI).
 */
function normalizeAngle(a: number): number {
  let wrapped = (a + Math.PI) % (Math.PI * 2);
  if (wrapped < 0) wrapped += Math.PI * 2;
  return wrapped - Math.PI;
}

/**
 * Casts rays to endpoints and builds visibility polygon.
 */
export function castRays(
  origin: Point2D | null | undefined,
  segments: readonly ObstacleSegment[] | null | undefined,
  radius = 30
): RayIntersection[] {
  if (!origin || isNaN(origin.x) || isNaN(origin.y)) return [];
  if (!segments || segments.length === 0) return [];

  const sightSegments = segments.filter(s => s.blocksSight !== false);
  if (sightSegments.length === 0) return [];

  const reach = radius * 1.35;
  const minRx = origin.x - reach;
  const maxRx = origin.x + reach;
  const minRy = origin.y - reach;
  const maxRy = origin.y + reach;
  const localSightSegments = sightSegments.filter(s => {
    const ax = s.a.x;
    const bx = s.b.x;
    if ((ax < minRx && bx < minRx) || (ax > maxRx && bx > maxRx)) return false;
    const ay = s.a.y;
    const by = s.b.y;
    if ((ay < minRy && by < minRy) || (ay > maxRy && by > maxRy)) return false;
    return true;
  });

  const points: Point2D[] = [];
  localSightSegments.forEach(s => {
    if (s.a) points.push(s.a);
    if (s.b) points.push(s.b);
  });

  const seenKeys = new Set<string>();
  const uniquePoints = points.filter(p => {
    if (!p || isNaN(p.x) || isNaN(p.y)) return false;
    const rx = Math.round(p.x * 100);
    const ry = Math.round(p.y * 100);
    const sKey = `${rx},${ry}`;
    if (seenKeys.has(sKey)) return false;
    seenKeys.add(sKey);
    return true;
  });

  const angles: number[] = [];
  const maxRayReachSq = (radius * 1.35) ** 2;
  uniquePoints.forEach(p => {
    const dx = p.x - origin.x;
    const dy = p.y - origin.y;
    if (dx * dx + dy * dy > maxRayReachSq) return;
    const angle = Math.atan2(dy, dx);
    angles.push(normalizeAngle(angle - 0.0001));
    angles.push(normalizeAngle(angle + 0.0001));
  });

  // Ensure smooth circular perimeter even in wide open chambers
  const ringCount = 24;
  for (let i = 0; i < ringCount; i++) {
    angles.push(normalizeAngle(-Math.PI + (i / ringCount) * Math.PI * 2));
  }

  const coords = new Float64Array(localSightSegments.length * 4);
  localSightSegments.forEach((s, i) => {
    coords[i * 4] = s.a.x;
    coords[i * 4 + 1] = s.a.y;
    coords[i * 4 + 2] = s.b.x - s.a.x;
    coords[i * 4 + 3] = s.b.y - s.a.y;
  });

  const intersects: Array<RayIntersection & { angle: number }> = [];
  angles.forEach(angle => {
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);

    // `getRaySegmentIntersection` inlined: a gliding torch runs this for every frame, so it must not allocate.
    const steepX = Math.abs(dx) > 1e-10;
    let nearest = Infinity;
    for (let i = 0; i < coords.length; i += 4) {
      const sx = coords[i];
      const sy = coords[i + 1];
      const sdx = coords[i + 2];
      const sdy = coords[i + 3];
      const det = sdx * dy - sdy * dx;
      if (Math.abs(det) < 1e-10) continue;
      const along = (dx * (sy - origin.y) + dy * (origin.x - sx)) / det;
      if (along < -1e-9 || along > 1 + 1e-9) continue;
      const param = steepX
        ? (sx + sdx * along - origin.x) / dx
        : (sy + sdy * along - origin.y) / dy;
      if (param >= 0 && param < nearest) nearest = param;
    }
    const closest: RayIntersection | null = nearest < Infinity
      ? { x: origin.x + dx * nearest, y: origin.y + dy * nearest, param: nearest }
      : null;

    if (closest) {
      if (closest.param > radius) {
        closest.x = origin.x + dx * radius;
        closest.y = origin.y + dy * radius;
        closest.param = radius;
      }
      intersects.push({ ...closest, angle });
    } else {
      intersects.push({
        x: origin.x + dx * radius,
        y: origin.y + dy * radius,
        angle,
        param: radius
      });
    }
  });

  intersects.sort((a, b) => a.angle - b.angle);
  return intersects;
}

/**
 * Returns visibility polygon vertices for `heroPos`.
 */
export function getVisibilityPolygon(
  heroPos: Point2D,
  segments: readonly ObstacleSegment[],
  radius = 30,
  screens = 2.5
): RayIntersection[] {
  const scaledHeroPos: Point2D = {
    x: heroPos.x,
    y: heroPos.y * screens // HERO MUST BE SCALED TO MATCH SEGMENT SPACE
  };
  return castRays(scaledHeroPos, segments, radius);
}

/**
 * Point in polygon test for raycast visibility polygons.
 */
export function isPointInVisibilityPolygon(
  point: Point2D,
  polygonPoints: readonly Point2D[] | null | undefined
): boolean {
  if (!polygonPoints || polygonPoints.length === 0) return false;
  return isPointInPolygon(point, polygonPoints);
}

/**
 * Checks if a line segment between p1 and p2 intersects any segments.
 * Returns true if there is an intersection.
 */
export function checkCollision(
  p1: Point2D | null | undefined,
  p2: Point2D | null | undefined,
  segments: readonly Segment2D[] | null | undefined
): boolean {
  if (!p1 || !p2 || !segments || segments.length === 0) return false;
  const minX = p1.x < p2.x ? p1.x : p2.x;
  const maxX = p1.x > p2.x ? p1.x : p2.x;
  const minY = p1.y < p2.y ? p1.y : p2.y;
  const maxY = p1.y > p2.y ? p1.y : p2.y;
  const ray: Segment2D = { a: p1, b: p2 };
  for (const s of segments) {
    const ax = s.a.x;
    const bx = s.b.x;
    if ((ax < minX && bx < minX) || (ax > maxX && bx > maxX)) continue;
    const ay = s.a.y;
    const by = s.b.y;
    if ((ay < minY && by < minY) || (ay > maxY && by > maxY)) continue;
    const hit = getIntersection(ray, s);
    if (hit && hit.param > 1e-6 && hit.param < 1 - 1e-6) {
      return true;
    }
  }
  return false;
}

export interface ExtraLightSource {
  x: number;
  y: number;
  radius: number;
}

export interface ComputeVisibleEntitiesParams {
  puzzleEntities: readonly PuzzleEntity[];
  playerPos: Point2D;
  obstacleSegments: readonly ObstacleSegment[];
  torchRadius: number;
  yScale: number;
  hasPickaxe: boolean;
  /** Fixed corridor walls: rocks span the corridor at their height. */
  caveWallVertices?: CaveWallVertices | null;
  extraLightSources?: readonly ExtraLightSource[];
  /** Entities the darkness never hides. */
  isAlwaysVisible?: (entity: PuzzleEntity) => boolean;
}

/**
 * Computes the set of entity IDs visible from `playerPos` (within `torchRadius`)
 * or any illuminated secondary light source (e.g. lit cave braziers)
 * after checking line-of-sight against sight-blocking obstacle segments.
 */
export function computeVisibleEntitiesSet({
  puzzleEntities,
  playerPos,
  obstacleSegments,
  torchRadius,
  yScale,
  hasPickaxe,
  caveWallVertices,
  extraLightSources = [],
  isAlwaysVisible
}: ComputeVisibleEntitiesParams): Set<string> {
  const visible = new Set<string>();
  const sightSegments = obstacleSegments.filter((s) => s.blocksSight !== false);
  const lightSources: ExtraLightSource[] = [
    { x: playerPos.x, y: playerPos.y, radius: torchRadius },
    ...extraLightSources
  ];

  puzzleEntities.forEach((e) => {
    if (isAlwaysVisible?.(e)) {
      visible.add(e.id);
      return;
    }

    const isChasm = Boolean(e.isGatekeeper && e.gateType === 'chasm');
    const isRock =
      Boolean(
        e.isGatekeeper &&
          hasPickaxe &&
          e.id !== 'final_gate' &&
          !isChasm &&
          e.gateType !== 'guardian'
      ) || Boolean(e.isExtraRock);

    const otherSegments = sightSegments.filter((s) => s.rockId !== e.id);

    for (const src of lightSources) {
      const srcScaled: Point2D = { x: src.x, y: src.y * yScale };
      const candidates: Array<{ pt: Point2D; dist: number }> = [];

      if (isRock || isChasm || e.isGatekeeper) {
        const segCount = isSegmentedRock(e) ? e.rockSegments!.length : 0;
        if (e.collarBounds) {
          const cb = e.collarBounds;
          if (cb.orientation === 'vertical') {
            const rockY = Math.max(cb.yTop + 2, Math.min(cb.yBottom - 2, src.y));
            const facingX = src.x < e.x ? cb.xLeft : cb.xRight;
            candidates.push({
              pt: { x: facingX, y: rockY * yScale },
              dist: Math.hypot(facingX - src.x, (rockY - src.y) * yScale)
            });
            for (let k = 0; k < segCount; k++) {
              for (const sub of [0.25, 0.5, 0.75]) {
                const sy = cb.yTop + ((k + sub) / segCount) * (cb.yBottom - cb.yTop);
                candidates.push({
                  pt: { x: facingX, y: sy * yScale },
                  dist: Math.hypot(facingX - src.x, (sy - src.y) * yScale)
                });
              }
            }
          } else {
            const rockX = Math.max(cb.xLeft + 2, Math.min(cb.xRight - 2, src.x));
            const facingY = src.y < e.y ? cb.yTop : cb.yBottom;
            candidates.push({
              pt: { x: rockX, y: facingY * yScale },
              dist: Math.hypot(rockX - src.x, (facingY - src.y) * yScale)
            });
            for (let k = 0; k < segCount; k++) {
              for (const sub of [0.25, 0.5, 0.75]) {
                const sx = cb.xLeft + ((k + sub) / segCount) * (cb.xRight - cb.xLeft);
                candidates.push({
                  pt: { x: sx, y: facingY * yScale },
                  dist: Math.hypot(sx - src.x, (facingY - src.y) * yScale)
                });
              }
            }
          }
        } else {
          const bounds = caveWallVertices
            ? getCorridorBounds(e.y, caveWallVertices, e.x >= 50)
            : null;
          const rockX = bounds
            ? Math.max(bounds.xLeft + 2, Math.min(bounds.xRight - 2, src.x))
            : e.x;
          const facingY = src.y < e.y ? e.y - 1.5 : e.y + 1.5;
          candidates.push({
            pt: { x: rockX, y: facingY * yScale },
            dist: Math.hypot(rockX - src.x, (facingY - src.y) * yScale)
          });
          if (bounds && segCount > 0) {
            for (let k = 0; k < segCount; k++) {
              for (const sub of [0.25, 0.5, 0.75]) {
                const sx = bounds.xLeft + ((k + sub) / segCount) * (bounds.xRight - bounds.xLeft);
                candidates.push({
                  pt: { x: sx, y: facingY * yScale },
                  dist: Math.hypot(sx - src.x, (facingY - src.y) * yScale)
                });
              }
            }
          }
        }
      } else {
        candidates.push({
          pt: { x: e.x, y: e.y * yScale },
          dist: Math.hypot(e.x - src.x, (e.y - src.y) * yScale)
        });
      }

      if (candidates.some(c => c.dist <= src.radius && !checkCollision(srcScaled, c.pt, otherSegments))) {
        visible.add(e.id);
        break;
      }
    }
  });

  return visible;
}
