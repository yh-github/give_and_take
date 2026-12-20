import { getCorridorBounds, hashSeed } from '../../logic/geometry.ts';
import type {
  CaveBrazier,
  CaveLandmark,
  CaveWallVertices,
  Point2D
} from '../../types/index.ts';

export const CAVE_WALL_VERTICES: CaveWallVertices = {
  leftWall: [
    {x:0,y:0}, {x:20,y:0},
    {x:18,y:4}, {x:20,y:8}, {x:18,y:12}, {x:14,y:16}, {x:16,y:20},
    {x:20,y:22}, {x:17,y:25},
    {x:20,y:30}, {x:18,y:36}, {x:21,y:42},
    {x:20,y:46}, {x:18,y:52},
    {x:22,y:60}, {x:19,y:65},
    {x:20,y:68}, {x:18,y:71}, {x:20,y:74}, {x:26,y:77}, {x:36,y:79.5}, {x:48,y:81}, {x:48,y:85}, {x:52,y:87}, {x:55,y:90}, {x:52,y:93}, {x:50,y:96}, {x:52,y:98}, {x:50,y:100},
    {x:48.5,y:103.5}, {x:51,y:107}, {x:49,y:110.5}, {x:50.5,y:114.5}, {x:49.5,y:118}, {x:0,y:118}
  ],
  rightWall: [
    {x:100,y:0}, {x:80,y:0},
    {x:82,y:4}, {x:80,y:8}, {x:82,y:12}, {x:86,y:16}, {x:84,y:20},
    {x:80,y:25}, {x:83,y:28},
    {x:80,y:32}, {x:82,y:38}, {x:79,y:41},
    {x:80,y:43}, {x:82,y:50},
    {x:78,y:60}, {x:81,y:65},
    {x:80,y:71}, {x:85,y:74}, {x:87,y:77}, {x:88,y:81}, {x:88,y:85}, {x:85,y:88}, {x:88,y:91}, {x:86,y:94}, {x:88,y:97}, {x:86,y:100},
    {x:88,y:103.5}, {x:85.5,y:107}, {x:87.5,y:110.5}, {x:86,y:114.5}, {x:87.5,y:118}, {x:100,y:118}
  ],
  centralPillar: [
    {x:50,y:20},
    {x:52,y:22}, {x:53,y:25}, {x:50,y:30}, {x:47,y:38}, {x:52,y:46}, {x:49,y:52},
    {x:53,y:60}, {x:51,y:65}, {x:55,y:68}, {x:52,y:70},
    {x:48,y:70}, {x:47,y:67}, {x:49,y:66}, {x:47,y:61},
    {x:51,y:51}, {x:48,y:43}, {x:53,y:36}, {x:50,y:31}, {x:47,y:25}, {x:48,y:22}, {x:50,y:20}
  ]
};

/**
 * Closed solid wall polygons (scaled to `screens * 100` height) used by A* pathfinding
 * so hero clicks and paths never penetrate solid rock walls or the central pillar.
 */
export function getUndergroundObstaclePolygons(screens = 2.5): Point2D[][] {
  const polys: Point2D[][] = [];
  if (CAVE_WALL_VERTICES.leftWall) {
    polys.push(CAVE_WALL_VERTICES.leftWall.map(p => ({ x: p.x, y: p.y * screens })));
  }
  if (CAVE_WALL_VERTICES.rightWall) {
    polys.push(CAVE_WALL_VERTICES.rightWall.map(p => ({ x: p.x, y: p.y * screens })));
  }
  if (CAVE_WALL_VERTICES.centralPillar) {
    polys.push(CAVE_WALL_VERTICES.centralPillar.map(p => ({ x: p.x, y: p.y * screens })));
  }
  return polys;
}

export const UNDERGROUND_BRAZIERS: CaveBrazier[] = [];

// Sparse upper-mine landmarks in SVG viewBox space (0..100 x 0..250, i.e. y * 2.5)
// Bioluminescent mushrooms, ruins, and braziers are reserved exclusively for `deep_cave`.
interface LandmarkCandidateSlot {
  id: string;
  kind: CaveLandmark['kind'];
  yMin: number;
  yMax: number;
  isRight: boolean;
  edgeBias: 'left' | 'right' | 'center';
  baseScale: number;
}

const UNDERGROUND_LANDMARK_SLOTS: readonly LandmarkCandidateSlot[] = [
  { id: 'ug_lm_timber_z1l', kind: 'mine_timbers', yMin: 42, yMax: 52, isRight: false, edgeBias: 'center', baseScale: 0.92 },
  { id: 'ug_lm_timber_z1r', kind: 'mine_timbers', yMin: 43, yMax: 53, isRight: true, edgeBias: 'center', baseScale: 0.92 },
  { id: 'ug_lm_rubble_z2', kind: 'rubble_pile', yMin: 74, yMax: 96, isRight: false, edgeBias: 'left', baseScale: 0.95 },
  { id: 'ug_lm_rubble_z3', kind: 'rubble_pile', yMin: 82, yMax: 104, isRight: true, edgeBias: 'right', baseScale: 0.9 },
  { id: 'ug_lm_timber_z6', kind: 'mine_timbers', yMin: 168, yMax: 184, isRight: true, edgeBias: 'center', baseScale: 1.05 },
  { id: 'ug_lm_rubble_z7', kind: 'rubble_pile', yMin: 212, yMax: 224, isRight: true, edgeBias: 'left', baseScale: 0.85 },
  { id: 'ug_lm_urn_z1', kind: 'broken_urn', yMin: 22, yMax: 38, isRight: false, edgeBias: 'left', baseScale: 0.92 },
  { id: 'ug_lm_debris_z4', kind: 'ruin_debris', yMin: 132, yMax: 152, isRight: true, edgeBias: 'right', baseScale: 0.95 },
  { id: 'ug_lm_urn_z5', kind: 'broken_urn', yMin: 148, yMax: 168, isRight: false, edgeBias: 'left', baseScale: 0.88 },
  { id: 'ug_lm_debris_z8', kind: 'ruin_debris', yMin: 204, yMax: 222, isRight: true, edgeBias: 'right', baseScale: 0.92 }
];

/**
 * Generates deterministic upper-mine landmarks safely inside cavern corridor bounds
 * so each seed varies decorative mine timbers, rubble piles, urns, and debris.
 */
export function buildUndergroundLandmarks(seedStr = 'default'): CaveLandmark[] {
  const landmarks: CaveLandmark[] = [];
  for (let i = 0; i < UNDERGROUND_LANDMARK_SLOTS.length; i++) {
    const slot = UNDERGROUND_LANDMARK_SLOTS[i];
    const h = hashSeed(`${seedStr}_ug_lm_${slot.id}_${i}`);
    const tY = (h % 100) / 100;
    const svgY = Math.round((slot.yMin + tY * (slot.yMax - slot.yMin)) * 10) / 10;
    const bounds = getCorridorBounds(svgY / 2.5, CAVE_WALL_VERTICES, slot.isRight);
    const pad = 4.2;
    const minX = bounds.xLeft + pad;
    const maxX = Math.max(minX + 1, bounds.xRight - pad);
    const tX = ((h >> 4) % 100) / 100;
    let x: number;
    if (slot.edgeBias === 'left') {
      x = minX + tX * Math.min(6, (maxX - minX) * 0.35);
    } else if (slot.edgeBias === 'right') {
      x = maxX - tX * Math.min(6, (maxX - minX) * 0.35);
    } else {
      x = minX + (0.25 + tX * 0.5) * (maxX - minX);
    }
    landmarks.push({
      id: slot.id,
      kind: slot.kind,
      x: Math.round(x * 10) / 10,
      y: svgY,
      scale: Math.round((slot.baseScale * (0.88 + (((h >> 8) % 100) / 100) * 0.24)) * 100) / 100,
      rotation: ((h >> 12) % 24) - 12
    });
  }
  landmarks.push({ id: 'ug_lm_exit_z9', kind: 'abyss_exit_sanctum', x: 68, y: 244.5, scale: 1 });
  return landmarks;
}

export const UNDERGROUND_LANDMARKS: CaveLandmark[] = buildUndergroundLandmarks('default');
