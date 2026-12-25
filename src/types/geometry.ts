/**
 * 2D/3D geometry, visibility, and pathfinding domain types.
 */

export interface Point2D {
  x: number;
  y: number;
}

export interface Vector3D {
  x: number;
  y: number;
  z: number;
}

export interface Segment2D {
  a: Point2D;
  b: Point2D;
}

export interface ObstacleSegment extends Segment2D {
  isPillar?: boolean;
  isOuterWall?: boolean;
  isRock?: boolean;
  isAirBarrier?: boolean;
  blocksSight?: boolean;
  gateType?: string;
  rockId?: string;
  yNode?: number;
  minX?: number;
  maxX?: number;
  yTop?: number;
  yBottom?: number;
}

export interface RayIntersection {
  x: number;
  y: number;
  param: number;
  angle?: number;
}

export interface CorridorBounds {
  xLeft: number;
  xRight: number;
}

export type CollarOrientation = 'horizontal' | 'vertical';

export interface CollarBounds {
  xLeft: number;
  xRight: number;
  yTop: number;
  yBottom: number;
  orientation?: CollarOrientation;
}

export interface CaveWallVertices {
  leftWall?: Point2D[];
  rightWall?: Point2D[];
  centralPillar?: Point2D[];
}

export interface WallPolylineObject {
  points: Point2D[];
  closed?: boolean;
  isPillar?: boolean;
}

export type WallPolyline = Point2D[] | WallPolylineObject;

export interface NormalizedWallPolyline {
  points: Point2D[];
  closed: boolean;
  isPillar: boolean;
}

export type CaveLandmarkKind =
  | 'mushroom_grove'
  | 'ruined_arch'
  | 'vault_sanctum'
  | 'abyss_exit_sanctum'
  | 'mine_timbers'
  | 'rubble_pile'
  | 'broken_urn'
  | 'ruin_debris';

export interface CaveLandmark {
  id: string;
  kind: CaveLandmarkKind;
  x: number;
  y: number;
  scale?: number;
  rotation?: number;
  seed?: number;
}

export interface CaveBrazier {
  id: string;
  x: number;
  y: number;
  zone: number;
  radius?: number;
}

/** A sunken ship: full darkness and moving light only inside its outline, a faint veil over the water around it. */
export interface DarkHull {
  /** `x,y x,y …`, in the units of the obstacle segments. */
  polygon: string;
  /** Share of the darkness that lies over everything outside the outline. */
  outsideDarkness: number;
  /** Parts of the hull that daylight always reaches, and the share of the darkness left there. */
  litAreas: ReadonlyArray<{ points: string; darkness: number }>;
}

export interface ExtraLightPolygon {
  id: string;
  x: number;
  y: number;
  radius: number;
  polygon: Point2D[];
  ambientColor?: string;
}

export interface HomeVillageLayout {
  screens: number;
  northScreens: number;
  southScreens: number;
  riverCenterS: number;
  bridgeS: number;
  zoneSplitS: number;
  zoneSplitY: number;
  dockS: number;
  dockX: number;
  campY: number;
  southStartS: number;
  marketStartS: number;
  fieldsStartS: number;
  treeCount: number;
  northTraderCount: number;
  southTraderCount: number;
}

export interface ProceduralGeometry {
  worldWidth?: number;
  worldHeight?: number;
  screens?: number;
  zoneSplitY?: number;
  homeVillageLayout?: HomeVillageLayout;
  sceneryNodes?: Array<{
    x: number;
    y: number;
    e?: string;
    s?: string;
    spriteSrc?: string;
    sizeClass?: string;
    z?: number;
    label?: string;
    flipX?: boolean;
    signKind?: 'bridge' | 'fields';
  }>;
  chestPos?: Point2D;
  campPos?: Point2D & { depth?: number };
  wallPolylines?: WallPolyline[];
  obstaclePolygons?: Point2D[][];
  landmarks?: CaveLandmark[];
  braziers?: CaveBrazier[];
  [key: string]: unknown;
}

export interface OrganicBoulderFacet {
  id: string;
  pts: [Point2D, Point2D, Point2D, Point2D];
  mapCentroid: Point2D;
  normal: Vector3D;
}

export interface OrganicBoulder {
  id: string;
  localX: number;
  localY: number;
  rx: number;
  ry: number;
  vertices: Point2D[];
  peak: Point2D;
  facets: OrganicBoulderFacet[];
}

export interface OrganicRockCluster {
  xLeft: number;
  xRight: number;
  yCenter: number;
  width: number;
  height: number;
  boulders: OrganicBoulder[];
}

export interface FacetLighting {
  intensity: number;
  color: string;
}

export type PathfindingBounds =
  | { width?: number; height?: number }
  | number
  | null
  | undefined;

export interface PathfindingOptions {
  radius?: number;
  maxIters?: number;
  cornerClearance?: number;
}

export interface Waypoint {
  x: number;
  y: number;
  depth: number;
  zone: number;
}
