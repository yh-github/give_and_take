import React, { memo } from 'react';
import {
  AbyssalExitSVG,
  CampIcon,
  CaveLandmarkSpritesLayer,
  CaveRockSVG,
  CaveSvgDefs,
  ChasmSVG as SharedChasmSVG,
  STONE_PALETTES,
  buildCraggyBoulder,
  renderCaveLandmarkSVG,
  shadeStoneFacet,
  type CaveBoulder,
  type CaveRockSVGProps,
  type ChasmSVGProps
} from '../cave_shared/components.tsx';
import { SpriteIcon } from '../../components/sprites/SpriteIcon.tsx';
import { calculateFacetLighting, getCorridorBounds, hashSeed } from '../../logic/geometry.ts';
import type {
  CaveBrazier,
  CaveLandmark,
  CaveWallVertices,
  Point2D,
  ProceduralGeometry
} from '../../types/index.ts';

export { AbyssalExitSVG, CampIcon };
export type { CaveRockSVGProps as RockSVGProps };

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

function verticesToSvgPath(pts: readonly Point2D[], yScale = 2.5): string {
  if (!pts || pts.length === 0) return '';
  let d = `M ${pts[0].x} ${(pts[0].y * yScale).toFixed(2)}`;
  for (let i = 1; i < pts.length; i++) {
    d += ` L ${pts[i].x} ${(pts[i].y * yScale).toFixed(2)}`;
  }
  return `${d} Z`;
}

function buildUndergroundFloorDecor(yScale = 2.5) {
  const pebbles: Array<{ x: string; y: string; rx: string; ry: string; rot: number }> = [];
  const strataLines: string[] = [];

  const innerRuns: Array<{ pts: readonly Point2D[]; inwardSign: number }> = [
    { pts: (CAVE_WALL_VERTICES.leftWall || []).slice(1, -1), inwardSign: 1 },
    { pts: (CAVE_WALL_VERTICES.rightWall || []).slice(1, -1), inwardSign: -1 }
  ];

  for (const run of innerRuns) {
    for (let i = 0; i < run.pts.length - 1; i += 2) {
      const a = run.pts[i];
      const b = run.pts[i + 1];
      const h = hashSeed(`ug_floor_${a.x}_${a.y}`);
      const px = a.x + run.inwardSign * (2.4 + (h % 3));
      const py = a.y * yScale + (h % 5) - 2;
      if (px < 10 || px > 90 || py < 6 || py > 246) continue;

      if (h % 2 === 0) {
        pebbles.push({
          x: px.toFixed(2),
          y: py.toFixed(2),
          rx: (0.42 + (h % 4) * 0.12).toFixed(2),
          ry: (0.3 + (h % 3) * 0.1).toFixed(2),
          rot: h % 180
        });
      } else {
        const p2x = b.x + run.inwardSign * (2.8 + (h % 3));
        const p2y = b.y * yScale;
        strataLines.push(
          `M ${px.toFixed(1)} ${py.toFixed(1)} Q ${((px + p2x) * 0.5 + run.inwardSign * 0.8).toFixed(1)} ${((py + p2y) * 0.5).toFixed(1)} ${p2x.toFixed(1)} ${p2y.toFixed(1)}`
        );
      }
    }
  }

  return { pebbles, strataLines };
}

const LEFT_WALL_PATH = verticesToSvgPath(CAVE_WALL_VERTICES.leftWall || [], 2.5);
const RIGHT_WALL_PATH = verticesToSvgPath(CAVE_WALL_VERTICES.rightWall || [], 2.5);
const PILLAR_PATH = verticesToSvgPath(CAVE_WALL_VERTICES.centralPillar || [], 2.5);
const PILLAR_CREST_PATH = verticesToSvgPath(
  (CAVE_WALL_VERTICES.centralPillar || []).map(pt => ({
    x: 50 + (pt.x - 50) * 0.45,
    y: 45 + (pt.y - 45) * 0.9
  })),
  2.5
);
const EDGE_PATHS = [LEFT_WALL_PATH, RIGHT_WALL_PATH, PILLAR_PATH];
const UNDERGROUND_FLOOR_DECOR = buildUndergroundFloorDecor(2.5);

interface DecorativeBottomBoulder {
  key: string;
  boulder: CaveBoulder;
  polyPtsStr: string;
  shadowPtsStr: string;
  baseStone: string;
  depthIntensityScale: number;
}

interface DecorativeBottomRow {
  rowIdx: number;
  boulders: DecorativeBottomBoulder[];
}

function buildEndlessBottomRockRows(): DecorativeBottomRow[] {
  // Deepest bedrock cap behind the 5 diggable bottom rock rows (bottom_rock_0..4 at y = 102..113.2)
  const rowYs = [289.2];
  const depthScales = [0.22];
  const xMin = 45.5;
  const xMax = 90.5;
  const lightOrigin = { x: 68, y: 97.8 };

  return rowYs.map((cy, rowIdx) => {
    const cols = rowIdx % 2 === 0 ? 5 : 4;
    const spanW = (xMax - xMin) / cols;
    const depthScale = depthScales[Math.min(rowIdx, depthScales.length - 1)];
    const boulders: DecorativeBottomBoulder[] = [];

    for (let c = 0; c < cols; c++) {
      const bSeed = `ug_endless_${rowIdx}_${c}`;
      const h = hashSeed(bSeed);
      const jitterX = ((h % 7) - 3) * 0.25;
      const jitterY = (((h >> 3) % 5) - 2) * 0.25;
      const cx = xMin + (c + 0.5) * spanW + jitterX;
      const rx = spanW * (0.64 + (h % 5) * 0.03);
      const ry = 4.4 + ((h >> 5) % 4) * 0.35;
      const boulder = buildCraggyBoulder({
        id: `eb_${rowIdx}_${c}`,
        cx,
        cy: cy + jitterY,
        rx,
        ry,
        seedStr: bSeed,
        toMapCentroid: (fcx, fcy) => ({ x: fcx, y: fcy / 2.5 })
      });
      // Pre-compute facet colors relative to the exit torchlight
      for (const facet of boulder.facets) {
        const lighting = calculateFacetLighting(facet, lightOrigin, 2.5);
        facet.id = shadeStoneFacet(lighting.intensity * depthScale, boulder.paletteIdx ?? c, false);
      }
      const pal = STONE_PALETTES[(boulder.paletteIdx ?? c) % STONE_PALETTES.length];
      boulders.push({
        key: `eb-${rowIdx}-${c}`,
        boulder,
        polyPtsStr: boulder.vertices.map(v => `${v.x.toFixed(1)},${v.y.toFixed(1)}`).join(' '),
        shadowPtsStr: boulder.vertices.map(v => `${(v.x + 0.45).toFixed(1)},${(v.y + 1.1).toFixed(1)}`).join(' '),
        baseStone: pal.seam,
        depthIntensityScale: depthScale
      });
    }

    return { rowIdx, boulders };
  });
}

const ENDLESS_BOTTOM_ROCK_ROWS = buildEndlessBottomRockRows();

export interface CaveBackgroundProps {
  geometry?: ProceduralGeometry | null;
}

export const CaveBackground = memo(({ geometry }: CaveBackgroundProps) => {
  const landmarks = geometry?.landmarks && geometry.landmarks.length > 0 ? geometry.landmarks : UNDERGROUND_LANDMARKS;
  return (
  <div className="absolute inset-0 bg-[#352820] pointer-events-none z-0 overflow-visible">
    <div
      className="absolute inset-0 opacity-20"
      style={{
        backgroundImage: 'radial-gradient(#1f1712 2px, transparent 2px)',
        backgroundSize: '36px 36px'
      }}
    />
    <svg
      className="absolute left-0 top-0 w-full pointer-events-none z-0 drop-shadow-2xl"
      style={{ height: '118%' }}
      preserveAspectRatio="none"
      viewBox="0 0 100 295"
    >
      <defs>
        <radialGradient id="ugMineDaylight" cx="50%" cy="0%" r="48%">
          <stop offset="0%" stopColor="#fde68a" stopOpacity="0.32" />
          <stop offset="45%" stopColor="#d97706" stopOpacity="0.14" />
          <stop offset="100%" stopColor="#352820" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="ugMineDepthWash" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#6b4f39" stopOpacity="0.24" />
          <stop offset="40%" stopColor="#32251d" stopOpacity="0.34" />
          <stop offset="84%" stopColor="#141016" stopOpacity="0.68" />
          <stop offset="100%" stopColor="#0b0908" stopOpacity="0.92" />
        </linearGradient>
        <linearGradient id="ugPillarRockFill" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#46362b" />
          <stop offset="50%" stopColor="#31251d" />
          <stop offset="100%" stopColor="#1d1511" />
        </linearGradient>
        <clipPath id="ugPillarClip">
          <path d={PILLAR_PATH} />
        </clipPath>
        <pattern id="ugBottomStoneGrain" width="10" height="10" patternUnits="userSpaceOnUse">
          <circle cx="2.5" cy="3" r="0.8" fill="#0d0a08" opacity="0.28" />
          <circle cx="7" cy="6.5" r="0.9" fill="#e7e5e4" opacity="0.1" />
          <path d="M 1 8 Q 5 6.5 9 8.2" stroke="#0c0907" strokeWidth="0.4" fill="none" opacity="0.3" />
        </pattern>
        <radialGradient id="ugBottomStoneAO" cx="48%" cy="42%" r="58%">
          <stop offset="48%" stopColor="#090706" stopOpacity="0" />
          <stop offset="86%" stopColor="#090706" stopOpacity="0.24" />
          <stop offset="100%" stopColor="#050404" stopOpacity="0.52" />
        </radialGradient>
        {ENDLESS_BOTTOM_ROCK_ROWS.flatMap(row =>
          row.boulders.map(b => (
            <clipPath key={`clip-${b.key}`} id={`ug-eb-clip-${b.key}`}>
              <polygon points={b.polyPtsStr} />
            </clipPath>
          ))
        )}
      </defs>
      <CaveSvgDefs idPrefix="ug" />

      {/* Warm upper-mine sandstone wash darkening only toward Zone 9 abyssal shaft */}
      <rect x="0" y="0" width="100" height="295" fill="url(#ugMineDepthWash)" />

      {/* Sunlit surface shaft glow around camp */}
      <circle cx="50" cy="4" r="32" fill="url(#ugMineDaylight)" />

      {/* Cavern landmarks */}
      <g>{landmarks.map(lm => renderCaveLandmarkSVG(lm, 'ug'))}</g>

      {/* Subtle subterranean floor shelves & pebbles */}
      <g opacity="0.48">
        {UNDERGROUND_FLOOR_DECOR.strataLines.map((d, i) => (
          <path
            key={`ug-strata-${i}`}
            d={d}
            fill="none"
            stroke="#1b1410"
            strokeWidth="0.9"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
        ))}
        {UNDERGROUND_FLOOR_DECOR.pebbles.map((p, i) => (
          <ellipse
            key={`ug-peb-${i}`}
            cx={p.x}
            cy={p.y}
            rx={p.rx}
            ry={p.ry}
            fill="#3d2f27"
            stroke="#15100d"
            strokeWidth="0.35"
            transform={`rotate(${p.rot} ${p.x} ${p.y})`}
          />
        ))}
      </g>

      {/* 5+ decorative overlapping boulder rows below Zone 9 suggesting an endless diggable cavern (never part of solver/gameplay) */}
      <g data-testid="underground-endless-rocks" className="pointer-events-none">
        {ENDLESS_BOTTOM_ROCK_ROWS.map(row => (
          <g key={`eb-row-${row.rowIdx}`} data-endless-row={row.rowIdx}>
            {row.boulders.map(b => (
              <g key={b.key}>
                <polygon points={b.shadowPtsStr} fill="#070504" opacity="0.48" />
                <polygon points={b.polyPtsStr} fill={b.baseStone} />
                <g clipPath={`url(#ug-eb-clip-${b.key})`}>
                  {b.boulder.facets.map((facet, fIdx) => (
                    <polygon
                      key={`f-${fIdx}`}
                      points={facet.pts.map(pt => `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`).join(' ')}
                      fill={facet.id}
                      stroke={facet.id}
                      strokeWidth="0.4"
                      strokeLinejoin="round"
                      vectorEffect="non-scaling-stroke"
                    />
                  ))}
                  <rect x="40" y="245" width="56" height="52" fill="url(#ugBottomStoneGrain)" opacity="0.58" />
                  {b.boulder.blotches?.map((bl, bIdx) => (
                    <ellipse
                      key={`bl-${bIdx}`}
                      cx={bl.cx}
                      cy={bl.cy}
                      rx={bl.rx}
                      ry={bl.ry}
                      transform={`rotate(${bl.rot} ${bl.cx} ${bl.cy})`}
                      fill={bl.dark ? '#120e0b' : '#d6ccc2'}
                      opacity={bl.dark ? 0.24 : 0.12}
                    />
                  ))}
                  {b.boulder.cracks?.map((d, cIdx) => (
                    <path
                      key={`ck-${cIdx}`}
                      d={d}
                      fill="none"
                      stroke="#0c0a09"
                      strokeWidth="0.8"
                      strokeLinecap="round"
                      opacity="0.6"
                      vectorEffect="non-scaling-stroke"
                    />
                  ))}
                  {b.boulder.speckles?.map((sp, spIdx) => (
                    <circle key={`sp-${spIdx}`} cx={sp.x} cy={sp.y} r={sp.r} fill={sp.fill} opacity="0.32" />
                  ))}
                  <polygon points={b.polyPtsStr} fill="url(#ugBottomStoneAO)" opacity="0.72" />
                </g>
                <polygon
                  points={b.polyPtsStr}
                  fill="none"
                  stroke="#0a0807"
                  strokeWidth="1.2"
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                />
              </g>
            ))}
          </g>
        ))}
      </g>

      {/* Layered rock drop-off cliff talus & stepped rock shelf (covered outside cavern by rock fill) */}
      {EDGE_PATHS.map((d, idx) => (
        <path
          key={`ug-apron-${idx}`}
          d={d}
          fill="none"
          stroke="#1a1310"
          strokeWidth="12"
          strokeOpacity="0.45"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      ))}
      {EDGE_PATHS.map((d, idx) => (
        <path
          key={`ug-shelf-${idx}`}
          d={d}
          fill="none"
          stroke="#3f3027"
          strokeWidth="5.2"
          strokeOpacity="0.82"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      ))}
      {EDGE_PATHS.map((d, idx) => (
        <path
          key={`ug-lip-${idx}`}
          d={d}
          fill="none"
          stroke="#594538"
          strokeWidth="2.1"
          strokeOpacity="0.58"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      ))}

      {/* Sedimentary rock walls & sculpted central pillar */}
      <path d={LEFT_WALL_PATH} fill="url(#ugRockStrata)" />
      <path d={RIGHT_WALL_PATH} fill="url(#ugRockStrata)" />
      <g clipPath="url(#ugPillarClip)">
        <path d={PILLAR_PATH} fill="url(#ugPillarRockFill)" />
        <path d={PILLAR_CREST_PATH} fill="#534033" opacity="0.62" />
        <path
          d="M 46 62 L 54 58 M 47 84 L 53 89 M 46 112 L 54 106 M 47 136 L 53 142 M 46 162 L 54 157"
          stroke="#18120e"
          strokeWidth="0.9"
          opacity="0.7"
          fill="none"
        />
        <path
          d="M 48 64 L 53 60 M 48 114 L 53 108 M 48 164 L 53 159"
          stroke="#6d5646"
          strokeWidth="0.6"
          opacity="0.45"
          fill="none"
        />
      </g>

      {/* Crisp inner cliff bevel borders */}
      {EDGE_PATHS.map((d, idx) => (
        <path
          key={`ug-edge-${idx}`}
          d={d}
          fill="none"
          stroke="#080605"
          strokeWidth="1.2"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      ))}
    </svg>
    <div className="absolute inset-0 pointer-events-none">
      <CaveLandmarkSpritesLayer landmarks={landmarks} worldWidth={100} worldHeight={250} />
    </div>
  </div>
  );
});

export const RockSVG = memo((props: CaveRockSVGProps) => (
  <CaveRockSVG {...props} fallbackWallVertices={props.fallbackWallVertices ?? CAVE_WALL_VERTICES} />
));

export const ChasmSVG = memo((props: ChasmSVGProps) => (
  <SharedChasmSVG {...props} fallbackWallVertices={props.fallbackWallVertices ?? CAVE_WALL_VERTICES} />
));

export interface ContainerPropSVGProps {
  rewardId?: string;
  rewardEmoji?: string;
  rewardSpriteSrc?: string;
  isAlerting?: boolean;
  isSelected?: boolean;
  isAnimating?: boolean;
  isOpened?: boolean;
  isDefeated?: boolean;
}

/**
 * Searchable weathered wooden mining supply crate.
 * Always renders sealed (`data-crate-state="closed"`) when idle so checked crates
 * re-close and players must remember which crates were inspected.
 * Opens briefly (`isOpened`) during inspection / pop-out.
 */
export const MineCrateSVG = memo(({
  rewardId,
  rewardEmoji,
  rewardSpriteSrc,
  isAlerting = false,
  isAnimating = false,
  isOpened = false,
  isDefeated = false
}: ContainerPropSVGProps) => {
  const showOpenLid = Boolean(isOpened);
  const showRevealedReward = Boolean(isOpened && !isDefeated && (rewardEmoji || rewardId));
  const crateState = !isOpened ? 'closed' : showRevealedReward ? 'revealed' : 'open_empty';

  return (
    <div
      data-testid="mine-crate"
      data-crate-state={crateState}
      className={`relative w-[10cqw] h-[10cqw] flex items-center justify-center select-none ${
        isAlerting ? 'animate-troll-mad' : ''
      } ${isAnimating ? 'animate-dog-dig' : ''}`}
    >
      <svg viewBox="0 0 64 64" className="w-full h-full overflow-visible drop-shadow-[0_4px_8px_rgba(0,0,0,0.8)]">
        <ellipse cx="32" cy="54" rx="22" ry="6" fill="#140f0b" opacity="0.65" />
        {/* Crate body */}
        <rect x="12" y="20" width="40" height="32" rx="3" fill="#6b4423" stroke="#291709" strokeWidth="2.4" />
        <line x1="14" y1="31" x2="50" y2="31" stroke="#3b2210" strokeWidth="2" />
        <line x1="14" y1="42" x2="50" y2="42" stroke="#3b2210" strokeWidth="2" />
        <path d="M 16 22 L 48 50 M 48 22 L 16 50" stroke="#4a2e16" strokeWidth="2.5" opacity="0.7" />
        <rect x="12" y="20" width="5" height="32" fill="#57534e" opacity="0.85" />
        <rect x="47" y="20" width="5" height="32" fill="#57534e" opacity="0.85" />
        <circle cx="14.5" cy="25" r="1.2" fill="#d6d3d1" />
        <circle cx="49.5" cy="25" r="1.2" fill="#d6d3d1" />
        <circle cx="14.5" cy="46" r="1.2" fill="#d6d3d1" />
        <circle cx="49.5" cy="46" r="1.2" fill="#d6d3d1" />

        {showOpenLid ? (
          <>
            {/* Dark hollow open top & pried-back lid */}
            <rect x="15" y="18" width="34" height="8" rx="1.5" fill="#140d09" stroke="#291709" strokeWidth="1.6" />
            <g transform="rotate(-24 14 18)">
              <rect x="10" y="7" width="36" height="8" rx="2" fill="#7c522c" stroke="#291709" strokeWidth="2.1" />
            </g>
          </>
        ) : (
          /* Sealed wooden lid */
          <rect x="14" y="13" width="36" height="9" rx="2" fill="#855830" stroke="#291709" strokeWidth="2.2" />
        )}
      </svg>
      {showRevealedReward && (
        <div
          data-testid="crate-revealed-item"
          className="absolute -top-3 left-1/2 -translate-x-1/2 w-7 h-7 rounded-full bg-stone-900/95 border-2 border-amber-400 flex items-center justify-center text-base shadow-[0_0_10px_rgba(251,191,36,0.75)] animate-bob"
        >
          <SpriteIcon id={rewardId} spriteSrc={rewardSpriteSrc} emoji={rewardEmoji} />
        </div>
      )}
    </div>
  );
});

/**
 * Diggable loose earth & gravel mound. Hides contents while idle (`closed`),
 * opens briefly when searched, and re-closes cleanly afterwards.
 */
export const DirtMoundSVG = memo(({
  rewardId,
  rewardEmoji,
  rewardSpriteSrc,
  isAlerting = false,
  isAnimating = false,
  isOpened = false,
  isDefeated = false
}: ContainerPropSVGProps) => {
  const showOpenPit = Boolean(isOpened);
  const showRevealedReward = Boolean(isOpened && !isDefeated && (rewardEmoji || rewardId));
  const moundState = !isOpened ? 'closed' : showRevealedReward ? 'revealed' : 'open_empty';

  return (
    <div
      data-testid="dirt-mound"
      data-mound-state={moundState}
      className={`relative w-[10.5cqw] h-[9.5cqw] flex items-center justify-center select-none ${
        isAlerting ? 'animate-troll-mad' : ''
      } ${isAnimating ? 'animate-dog-dig' : ''}`}
    >
      <svg viewBox="0 0 68 56" className="w-full h-full overflow-visible drop-shadow-[0_4px_8px_rgba(0,0,0,0.75)]">
        <ellipse cx="34" cy="46" rx="26" ry="7" fill="#140f0b" opacity="0.7" />
        {showOpenPit ? (
          <>
            <path d="M 8 44 Q 16 30 34 32 Q 52 30 60 44 Z" fill="#463221" stroke="#291c12" strokeWidth="2.2" />
            <ellipse cx="34" cy="36" rx="16" ry="6" fill="#1b120b" stroke="#291c12" strokeWidth="1.5" />
          </>
        ) : (
          <>
            <path d="M 8 44 Q 18 16 34 14 Q 50 16 60 44 Z" fill="#5c432d" stroke="#291c12" strokeWidth="2.4" />
            <path d="M 16 44 Q 25 22 36 22 Q 48 24 54 44 Z" fill="#463221" opacity="0.8" />
            <path d="M 28 20 L 38 18" stroke="#92400e" strokeWidth="1.8" strokeLinecap="round" opacity="0.65" />
          </>
        )}
        <circle cx="21" cy="36" r="2.2" fill="#78716c" />
        <circle cx="46" cy="38" r="2.5" fill="#78716c" />
        <circle cx="30" cy="41" r="1.8" fill="#a8a29e" />
      </svg>
      {showRevealedReward && (
        <div
          data-testid="mound-revealed-item"
          className="absolute -top-3 left-1/2 -translate-x-1/2 w-7 h-7 rounded-full bg-amber-950/95 border-2 border-amber-300 flex items-center justify-center text-base shadow-[0_0_10px_rgba(251,191,36,0.75)] animate-bob"
        >
          <SpriteIcon id={rewardId} spriteSrc={rewardSpriteSrc} emoji={rewardEmoji} />
        </div>
      )}
    </div>
  );
});

/**
 * Pickaxe-minable mineral seam / ore vein embedded in cave stone.
 */
export const OreVeinSVG = memo(({
  rewardId,
  rewardEmoji,
  rewardSpriteSrc,
  isAlerting = false,
  isAnimating = false,
  isDefeated = false
}: ContainerPropSVGProps) => {
  if (isDefeated) {
    return (
      <div data-testid="ore-vein-depleted" className="relative w-[9cqw] h-[7cqw] flex items-center justify-center opacity-55">
        <svg viewBox="0 0 64 48" className="w-full h-full overflow-visible">
          <ellipse cx="32" cy="36" rx="22" ry="7" fill="#14100d" opacity="0.7" />
          <polygon points="14,36 24,26 38,28 48,36" fill="#44403c" stroke="#1c1917" strokeWidth="2" />
          <polygon points="22,38 30,30 42,35" fill="#57534e" stroke="#1c1917" strokeWidth="1.6" />
        </svg>
      </div>
    );
  }
  return (
    <div
      data-testid="ore-vein"
      className={`relative w-[11cqw] h-[10.5cqw] flex items-center justify-center select-none ${
        isAlerting ? 'animate-troll-mad' : ''
      } ${isAnimating ? 'animate-hit-spark' : ''}`}
    >
      <svg viewBox="0 0 68 62" className="w-full h-full overflow-visible drop-shadow-[0_6px_12px_rgba(0,0,0,0.85)]">
        <ellipse cx="34" cy="52" rx="24" ry="7" fill="#0d0907" opacity="0.75" />
        <polygon points="10,48 16,22 33,10 52,20 58,48" fill="#3f3a36" stroke="#14110e" strokeWidth="2.4" />
        <polygon points="16,22 33,10 38,34 18,44" fill="#57514c" stroke="#1c1917" strokeWidth="1.6" />
        <polygon points="33,10 52,20 50,45 38,34" fill="#292524" stroke="#1c1917" strokeWidth="1.6" />
        {/* Sparkling mineral vein seam */}
        <path d="M 22 40 L 31 24 L 44 26" stroke="#fbbf24" strokeWidth="3.2" strokeLinecap="round" fill="none" opacity="0.9" />
        <path d="M 31 24 L 36 14" stroke="#fde68a" strokeWidth="2" strokeLinecap="round" fill="none" />
        <circle cx="24" cy="36" r="1.8" fill="#fef08a" />
        <circle cx="44" cy="27" r="1.8" fill="#38bdf8" />
      </svg>
      {(rewardEmoji || rewardId) && (
        <div className="absolute top-0 right-0 w-7 h-7 rounded-full bg-stone-950/90 border-2 border-amber-400 flex items-center justify-center text-base shadow-[0_0_10px_rgba(251,191,36,0.65)]">
          <SpriteIcon id={rewardId} spriteSrc={rewardSpriteSrc} emoji={rewardEmoji} />
        </div>
      )}
    </div>
  );
});

/**
 * Delicate SVG cobweb accent rendered behind Giant Spider traders in the upper mine.
 */
export const SpiderWebAccentSVG = memo(() => (
  <svg
    aria-hidden="true"
    viewBox="0 0 60 60"
    className="absolute -inset-3 w-[calc(100%+1.5rem)] h-[calc(100%+1.5rem)] pointer-events-none opacity-45 -z-10"
  >
    <path
      d="M 30 30 L 6 8 M 30 30 L 54 8 M 30 30 L 56 32 M 30 30 L 4 34 M 30 30 L 14 54 M 30 30 L 48 54"
      stroke="#e7e5e4"
      strokeWidth="0.9"
      fill="none"
    />
    <path
      d="M 18 19 Q 30 15 42 19 Q 45 31 40 42 Q 30 46 19 42 Q 14 31 18 19 Z"
      stroke="#d6d3d1"
      strokeWidth="0.8"
      fill="none"
    />
  </svg>
));
