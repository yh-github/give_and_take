import type {
  CaveWallVertices,
  CollarBounds,
  WallPolyline
} from './geometry.ts';

/**
 * Item, entity, trade evaluation, and spatial validation types.
 */

export type RequirementType = 'AND' | 'OR';
export type GateType = 'rock' | 'chasm' | 'guardian' | (string & {});
export type PresetType = 'pickaxe' | 'mushroom' | 'bubble_vent' | 'treasure' | 'kelp' | 'starfish' | 'doubloon' | 'spyglass' | 'cave_exit' | 'empty_crate';
export type ContainerType = 'crate' | 'mound' | 'ore_vein';

export interface RockSegmentSpec {
  index: number;
  reward?: string | null;
}

export type PortalStoneRotation = 0 | 90 | 180 | 270;

export interface PortalStoneOrientation {
  rotation: PortalStoneRotation;
  flipped: boolean;
}

export interface PortalSectionSpec {
  index: number;
  requiredItem: string;
  targetRotation?: PortalStoneRotation;
  targetFlipped?: boolean;
  allowFlip?: boolean;
}

export interface OrbitConfig {
  rx: number;
  ry: number;
  duration: number;
  delay?: number;
}

export interface ItemDefinition {
  id: string;
  name?: string;
  emoji?: string;
  spriteId?: string;
  spriteSrc?: string;
  [key: string]: unknown;
}

export interface EntityTemplate {
  id: string;
  name?: string;
  emoji?: string;
  spriteId?: string;
  spriteSrc?: string;
  color?: string;
  allowedReqs?: string[];
  [key: string]: unknown;
}

export interface MapNode {
  id?: string;
  x: number;
  y: number;
  zone: number;
  emoji?: string;
  size?: 'small' | 'medium' | 'large' | (string & {});
  gateType?: GateType;
  isGatekeeper?: boolean;
  isExtraRock?: boolean;
  isGoal?: boolean;
  isGoalNode?: boolean;
  isExit?: boolean;
  isClamNode?: boolean;
  isVent?: boolean;
  isPreset?: PresetType | boolean | (string & {});
  isCrateSpot?: boolean;
  containerType?: ContainerType | (string & {});
  peekable?: boolean;
  maxPhases?: number;
  requiresHuman?: boolean;
  gkIdx?: number;
  unlocksZone?: number;
  unlocksZones?: number[];
  orbit?: OrbitConfig;
  [key: string]: unknown;
}

export interface SceneryNode {
  x: number;
  y: number;
  z?: number;
  s?: string;
  e?: string;
  type?: string;
  spriteSrc?: string;
  sizeClass?: string;
  label?: string;
  flipX?: boolean;
  signKind?: 'fields' | 'bridge';
  [key: string]: unknown;
}

export interface AbstractPuzzleEntity {
  id: string;
  name?: string;
  emoji?: string;
  spriteId?: string;
  spriteSrc?: string;
  color?: string;
  x?: number;
  y?: number;
  zone: number;
  depth?: number;
  requires?: string[];
  keepRequires?: string[];
  reqType?: RequirementType;
  reward?: string | null;
  rewardCount?: number;
  maxPhases?: number;
  peekable?: boolean;
  containerType?: ContainerType | (string & {});
  rockSegments?: RockSegmentSpec[];
  portalSections?: PortalSectionSpec[];
  requiredAdjacent?: number;
  allowedReqs?: string[];
  isGatekeeper?: boolean;
  isExtraRock?: boolean;
  isGoal?: boolean;
  isExit?: boolean;
  isPreset?: PresetType | boolean | (string & {});
  isRepeatable?: boolean;
  isVent?: boolean;
  isTreasure?: boolean;
  isChasmGate?: boolean;
  requiresHuman?: boolean;
  roamClass?: string;
  isRight?: boolean;
  size?: 'small' | 'medium' | 'large' | (string & {});
  filterClass?: string;
  gateType?: GateType;
  unlocksZone?: number;
  unlocksZones?: number[];
  collarBounds?: CollarBounds;
  orbit?: OrbitConfig;
  returnRequires?: string[];
  /**
   * A deliberate bad deal: it charges some of the very item it pays out, and never pays more than it charged
   * (Under the Sea's relic + doubloon → 1 doubloon). Only such a trade may ask for the item it gives.
   */
  isFalseProfit?: boolean;
  [key: string]: unknown;
}

export interface PuzzleEntity extends AbstractPuzzleEntity {
  x: number;
  y: number;
}

export type PuzzleEntityArray = PuzzleEntity[] & {
  boatOfferedItem?: string | null;
  boatOfferedItems?: string[];
  boatTradeMap?: Record<string, string>;
};

export interface InventoryFitResult {
  fits: boolean;
  nextInventory: string[];
}

export interface TradeEvaluationState {
  /** The Sea Witch turns a human into a merman here (Under the Sea), and does it again for free later. */
  witchGrantsMerman?: boolean;
  isTransformed?: boolean;
  hasUnlockedMerman?: boolean;
  hasDeepTreasure?: boolean;
  maxUnique?: number;
}

export interface TradeEvaluationResult {
  canDefeat: boolean;
  itemsToConsume: string[];
  nextInventory: string[];
  exceedsCapacity: boolean;
  isFreeUnTransform: boolean;
}

export interface EntityDistanceViolation {
  type: 'ENTITY_DISTANCE';
  entityA: string;
  entityB: string;
  zone: number;
  distance: number;
  required: number;
}

export interface WallClearanceViolation {
  type: 'WALL_CLEARANCE';
  entityId: string;
  zone: number;
  distance: number;
  required: number;
}

export type SpacingViolation = EntityDistanceViolation | WallClearanceViolation;

export interface SpacingValidationOptions {
  minEntityDistance?: number;
  caveWallVertices?: CaveWallVertices | null;
  wallPolylines?: WallPolyline[] | null;
  minWallMargin?: number;
  checkAllPairs?: boolean;
}

export interface SpacingValidationResult {
  isValid: boolean;
  violations: SpacingViolation[];
}
