import React, { useState, useEffect, useRef, useMemo, useCallback, type MouseEvent } from 'react';
import {
  MAX_AIR,
  MAX_UNIQUE_ITEMS,
  FISH_SPAWN_INTERVAL_MS,
  BOAT_SPAWN_INTERVAL_MS,
  INK_FOG_DURATION_MS,
  DIGGER_BURY_DELAY_MS,
  DIGGER_BURY_ANIM_MS,
  ACTION_ANIM_MS,
  ALERT_DURATION_MS,
  AIR_REFILL_INTERVAL_MS,
  DROWNING_ALERT_DELAY_MS,
  DROWNING_RETURN_DELAY_MS,
  UNDERWATER_FISHING_MODE,
  UNDERWATER_INSPECT_RADIUS,
  UNDERWATER_INSPECT_MOVES_HERO,
  LANTERNFISH_LIGHT_SYNC_MS,
  LANTERNFISH_WILD_LIGHT_RADIUS,
  CANONICAL_SCREEN_HEIGHT,
  DEEP_CAVE_HERO_RADIUS,
  SURFACING_REVERTS_MERMAN
} from '../constants.ts';
import STRINGS from '../strings.ts';
import LEVEL_REGISTRY from '../levels/index.ts';
import type { RiverRaftBuildStage } from '../levels/home_village/components.tsx';
import WaterfallRapidsMiniGame, { type RapidsResult } from '../levels/waterfall_cove/WaterfallRapidsMiniGame.tsx';
import { generateLevelPuzzle } from '../logic/generator.ts';
import { generateDeepCaveAsync } from '../levels/deep_cave/workerClient.ts';
import {
  DEEP_CAVE_PRESETS,
  DEFAULT_DEEP_CAVE_SETTINGS,
  normalizeDeepCaveSettings
} from '../levels/deep_cave/presets.ts';
import {
  DEFAULT_UNDERGROUND_SETTINGS,
  deriveUndergroundSettingsFromSteps,
  detectUndergroundPresetId,
  isFogPersistentCaveStructure,
  normalizeUndergroundSettings,
  resolveCaveDarknessMode,
  type CaveDarknessMode,
  type UndergroundSettings
} from '../levels/cave_shared/presets.ts';
import { SEA_PRESETS } from '../levels/sea_shared/presets.ts';
import {
  clampCaveWaypointsToLightRadius,
  computeNavigationPath,
  computeWaypoints,
  findSegmentedRockBreachTarget,
  inferTargetZone
} from '../logic/navigation.ts';
import {
  checkCollision,
  computeVisibleEntitiesSet,
  getVisibilityPolygon,
  getObstacleSegments,
  getProceduralObstacleSegments,
  getSegmentedRockSegmentCenter,
  isPointInVisibilityPolygon
} from '../logic/visibility.ts';
import { findGlobalPath } from '../logic/pathfinding.ts';
import { getCorridorBounds } from '../logic/geometry.ts';
import {
  buildFlyingRewardBurst,
  canFitInInventory,
  evaluateEntityTrade,
  computeUnlockedZones,
  getCompletedPortalSectionIndices,
  getNextPhaseDefeatToken,
  isSectionedPortal,
  isSectionedPortalComplete,
  isSegmentedRock,
  getBrokenRockSegmentIndices,
  isSegmentedRockPassable,
  pickDefaultRockSegmentIndex
} from '../logic/rules.ts';
import {
  canDirectGrabFish,
  computeSeabedSinkPos,
  createSpookedFishState,
  findInterceptedFish,
  getAquaticHeroFace,
  getBoatReqFishForTrinket,
  getDirectGrabRadius,
  getHeldLanternfishLightCount,
  getUnderwaterInspectRadius,
  getDivingAirCost,
  getDivingMoveDurationMs,
  getMaxAir,
  getOutOfAirDropBounds,
  getSchoolFishPosition,
  getSurfaceSwimDurationMs,
  getUnderwaterMoveDurationMs,
  getWaterlineSplashPoint,
  isAtAirRefillZone,
  isDivingLevel,
  isFishItem,
  isFloatingUnderwaterItem,
  isHeavyDivingLoad,
  isHeroSubmerged,
  isPointIlluminatedByWildLight,
  getWildLitEntityKey,
  isSchoolFishExpired,
  isSchoolFishFacingRight,
  isShipwreckAirPocketPos,
  isUnderwaterBackpackFull,
  resolveOutOfAirDrop,
  resolveShipwreckDrowningTarget,
  shouldRefillAirOnTrade,
  shouldSpookFishFromPoint
} from '../logic/underwater.ts';
import type { ReefKelpHabitat } from '../levels/underwater/data.ts';
import { AIR_POCKET_Y, SHIPWRECK_AIR_POCKET_RETURN_POS, isInShipwreckAirPocket } from '../levels/shipwreck/geometry.ts';
import {
  AIR_POCKET_LEFT_WORLD,
  AIR_POCKET_RIGHT_WORLD,
  AIR_POCKET_Y_V2,
  LOWER_BREACH_WORLD,
  SHIPWRECK_V2_AIR_BOUNCE_POS,
  SHIPWRECK_V2_AIR_POCKET_RETURN_POS,
  SHIPWRECK_V2_CAMP_POS,
  SHIPWRECK_V2_CHEST_POS,
  UPPER_BREACH_WORLD,
  isInShipwreckV2AirPocket,
  isInsideShipwreckV2Hull,
  isInsideShipwreckV2HullShell
} from '../levels/shipwreck_v2/geometry.ts';
import { createShuffleBag } from '../logic/rng.ts';
import { CAVE_WALL_VERTICES } from '../levels/underground/components.tsx';
import {
  createSavePayload,
  saveToAutoSave,
  clearAutoSave,
  exportStateToString,
  importStateFromString
} from '../logic/saveState.ts';
import {
  DEFAULT_ZOOM_STATE,
  clampPan,
  computePinchZoom,
  computeZoomAtPoint,
  type ZoomState
} from '../logic/zoom.ts';

import { GameMenu, GeneratingScreen, GenerationFailedScreen, DEFAULT_LIGHTING } from './GameMenu.tsx';
import InventoryBar from './InventoryBar.tsx';
import { SpriteIcon } from './sprites/SpriteIcon.tsx';
import AirIndicator from './AirIndicator.tsx';
import TopBar from './TopBar.tsx';
import WorldViewport, { type TransformCinematicState } from './WorldViewport.tsx';
import OutOfAirModal from './OutOfAirModal.tsx';
import CampChestModal from './CampChestModal.tsx';
import {
  getCampChestConfig,
  getCampChestItems,
  isCampChestItem,
  isHeroAtCamp,
  storeItemInCampChest,
  takeItemFromCampChest
} from '../logic/campChest.ts';
import {
  gardenYToZ,
  readSavedNinjaEyeStyle,
  toggleNinjaEyeStyle,
  writeSavedNinjaEyeStyle,
  type EyeStyleId,
  type NinjaSurrenderOfferState,
  type NinjaWalkOffState
} from '../levels/ninja_garden/components.tsx';
import {
  CRITTER_PERCHES,
  DEFAULT_LIT_BRAZIERS,
  GARDEN_BRAZIERS,
  GARDEN_SCREENS,
  HIDING_SPOTS,
  TEMPLE_GONG_POS,
  getNinjaGardenObstacleSegments,
  isPointInGardenWallOrPond,
  type GardenBrazierSpec,
  type HidingSpotSpec
} from '../levels/ninja_garden/data.ts';
import {
  DEFAULT_PORTAL_ORIENTATION,
  SWEEP_COOLDOWN_MS,
  SWEEP_DURATION_MS,
  clampGardenDarkStep,
  computeBrazierLightPolygons,
  computeGardenWalkDurationMs,
  computeGardenWalkPath,
  computeGardenWaypointDurations,
  computeLightningFlashIntensity,
  computeMoonlightPolygon,
  computeNextLightningDelayMs,
  computeNinjaGardenProgress,
  computeSweepLightPolygon,
  createInitialCritters,
  findNearestGardenStandPoint,
  fleeNinjasFromLight,
  generateLightningFlashProfile,
  getNinjaPeekPhase,
  hopCritters,
  isGardenPointClickable,
  isGardenStandable,
  isHeroTooCloseToSpot,
  isNinjaCatchableAtSpot,
  isPointInBrazierLight,
  isPortalSectionMatched,
  rotatePortalOrientation,
  scatterHiddenNinjas,
  type NinjaCritterState,
  type NinjaVanishGhost
} from '../levels/ninja_garden/logic.ts';
import { resolveNinjaGardenSettings } from '../levels/ninja_garden/presets.ts';
import FishingCatchOverlay from './FishingCatchOverlay.tsx';
import { DrowningVignetteOverlay, MagicTransformationOverlay, VictoryCelebration } from './EffectsOverlay.tsx';
import LevelEditorOverlay from './LevelEditorOverlay.tsx';
import type {
  ActiveGameSettings,
  AlertReason,
  CampItemState,
  CaveBrazier,
  ClickIndicatorState,
  CollarBounds,
  CustomEntityMovement,
  DeepCaveSettings,
  ExtraLightPolygon,
  FishReachCueState,
  FlyingItemState,
  GameHistoryEntry,
  GameInstanceProps,
  HeroBubbleBurst,
  ImportStateResult,
  LevelRegistry,
  LightingSettings,
  MapNode,
  MenuView,
  PathHistoryPoint,
  Point2D,
  PortalStoneOrientation,
  PuzzleData,
  PuzzleEntity,
  RoamingBoatState,
  SavePayload,
  SchoolFishState,
  SolutionStep,
  SerializedHistoryEntry,
  WaterSplashState,
  Waypoint
} from '../types/index.ts';

const LEVEL_DICTIONARY: LevelRegistry = LEVEL_REGISTRY;

interface GameStateSnapshotRef {
  inventory: string[];
  defeated: string[];
  pathHistory: PathHistoryPoint[];
  envItemState: string;
  unlockedZones: number[];
  campItems: CampItemState[];
  buriedEntities: string[];
  litBraziers: string[];
  exploredPolygons: string[];
  exploredEntityIds: string[];
  exploredBrazierIds: string[];
  air: number;
  isTransformed: boolean;
  hasUnlockedMerman: boolean;
  hasDeepTreasure: boolean;
  inkFogEntities: Set<string>;
  dolphinState: string;
  dolphinYPos: number;
}

const hydrateHistoryStack = (
  stack: SerializedHistoryEntry[] | undefined,
  defaultMaxAir = MAX_AIR
): GameHistoryEntry[] =>
  (stack || []).map((entry) => ({
    inventory: entry.inventory || [],
    defeated: entry.defeated || [],
    pathHistory: entry.pathHistory || [],
    envItemState: entry.envItemState || 'active',
    unlockedZones: entry.unlockedZones || [1],
    campItems: entry.campItems || [],
    buriedEntities: entry.buriedEntities || [],
    litBraziers: entry.litBraziers || [],
    exploredPolygons: entry.exploredPolygons || [],
    exploredEntityIds: entry.exploredEntityIds || [],
    exploredBrazierIds: entry.exploredBrazierIds || [],
    air: entry.air ?? defaultMaxAir,
    isTransformed: Boolean(entry.isTransformed),
    hasUnlockedMerman: Boolean(entry.hasUnlockedMerman || entry.isTransformed),
    hasDeepTreasure: Boolean(entry.hasDeepTreasure),
    inkFogEntities: new Set(entry.inkFogEntities || []),
    dolphinState: entry.dolphinState || 'idle_surface',
    dolphinYPos: typeof entry.dolphinYPos === 'number' ? entry.dolphinYPos : 22,
    ...(entry.ninjaAdaptationMoves !== undefined ? { ninjaAdaptationMoves: entry.ninjaAdaptationMoves as number } : {}),
    ...(entry.ninjaHidingSlots ? { ninjaHidingSlots: entry.ninjaHidingSlots as Record<string, string> } : {}),
    ...(entry.ninjaFoundIds ? { ninjaFoundIds: entry.ninjaFoundIds as string[] } : {}),
    ...(entry.ninjaPortalPlaced ? { ninjaPortalPlaced: entry.ninjaPortalPlaced as Record<number, string> } : {}),
    ...(entry.ninjaPortalOrientations ? { ninjaPortalOrientations: entry.ninjaPortalOrientations as Record<number, PortalStoneOrientation> } : {}),
    ...(entry.ninjaCritters ? { ninjaCritters: entry.ninjaCritters as Array<{ id: string; kind: 'frog' | 'owl'; perchId: string }> } : {})
  }));

export function GameInstance({
  level,
  targetSteps,
  numDiggers,
  deepCaveSettings = null,
  onGenerateNew,
  onLoadState,
  savedState,
  saveVersionWarning = false,
  onDismissSaveVersionWarning = null,
  fishingMode = UNDERWATER_FISHING_MODE,
  lang,
  setLang,
  gameMode = 'single',
  campaignNodeId = null,
  campaignDifficulty = null,
  onVictory = null,
  onCampaignRestart = null,
  onReturnToMap = null,
  onReturnToMainMenu = null,
  campaignBanner = null,
  onDismissCampaignBanner = null,
  victoryActions = null
}: GameInstanceProps) {
  const maxAir = getMaxAir(level);
  const defaultTransformed = Boolean(level.mechanics.startsTransformed);

  const [puzzle, setPuzzle] = useState<PuzzleData | null>(() => savedState?.puzzle || null);
  const [generationFailed, setGenerationFailed] = useState(false);
  const [generationFailureHint, setGenerationFailureHint] = useState<string | null>(null);
  const [isLevelEditor] = useState(() => new URLSearchParams(window.location.search).get('editor') === 'true');
  const [editorScrollY, setEditorScrollY] = useState(0);
  const [editorNodes, setEditorNodes] = useState<MapNode[]>([]);

  useEffect(() => {
    if (isLevelEditor && level && level.mapNodes) {
      setEditorNodes(JSON.parse(JSON.stringify(level.mapNodes)));
    }
  }, [isLevelEditor, level]);

  const [inventory, setInventory] = useState<string[]>(() => savedState?.inventory || savedState?.puzzle?.startItems || []);
  const [unlockedZones, setUnlockedZones] = useState<number[]>(() => savedState?.unlockedZones || [1]);
  const [defeated, setDefeated] = useState<string[]>(() => savedState?.defeated || []);
  const [litBraziers, setLitBraziers] = useState<string[]>(() =>
    savedState?.litBraziers ?? (level.id === 'ninja_garden' ? [...DEFAULT_LIT_BRAZIERS] : [])
  );
  const [exploredPolygons, setExploredPolygons] = useState<string[]>(() => savedState?.exploredPolygons || []);
  const [exploredEntityIds, setExploredEntityIds] = useState<string[]>(() => savedState?.exploredEntityIds || []);
  const [exploredBrazierIds, setExploredBrazierIds] = useState<string[]>(() => savedState?.exploredBrazierIds || []);
  const lastExploredSampleRef = useRef<{ x: number; y: number; defLen: number; radius: number } | null>(null);
  const exploredSampleAnchorsRef = useRef<Array<{ x: number; y: number; radius: number; defLen: number }>>([]);
  const needsExploredSeedFromSaveRef = useRef(
    Boolean(savedState && (!savedState.exploredPolygons || savedState.exploredPolygons.length === 0) && (savedState.pathHistory?.length || 0) > 1)
  );
  const [selectedItemTypes, setSelectedItemTypes] = useState<string[]>([]);
  const [pathHistory, setPathHistory] = useState<PathHistoryPoint[]>(() => savedState?.pathHistory || [{ ...level.campPos, zone: 1 }]);
  const [historyStack, setHistoryStack] = useState<GameHistoryEntry[]>(() => hydrateHistoryStack(savedState?.historyStack, maxAir));
  const [air, setAir] = useState<number>(() => savedState?.air ?? maxAir);

  const dict = STRINGS[lang] || STRINGS.en;

  const [isVictorious, setIsVictorious] = useState(false);
  const [showTrophy, setShowTrophy] = useState(false);
  const [showVictoryMsg, setShowVictoryMsg] = useState(false);
  const [isDemonstrating, setIsDemonstrating] = useState(false);
  const [isAnimatingLoot, setIsAnimatingLoot] = useState(false);
  const [alertEntityId, setAlertEntityId] = useState<string | number | null>(null);
  const [alertReason, setAlertReason] = useState<AlertReason>(null);
  const [isInventoryFullAlert, setIsInventoryFullAlert] = useState(false);
  const [selectedEntityId, setSelectedEntityId] = useState<string | null>(null);
  const [selectedRockSegment, setSelectedRockSegment] = useState<{ entityId: string; segmentIndex: number } | null>(null);
  const [flyingItem, setFlyingItem] = useState<FlyingItemState | null>(null);
  const [tempPlayerPos, setTempPlayerPos] = useState<PathHistoryPoint | null>(null);
  const [envItemState, setEnvItemState] = useState<string>(() => savedState?.envItemState || 'active');
  const [envItemCaughtPos, setEnvItemCaughtPos] = useState(() => savedState?.envItemCaughtPos || { x: 50, y: 50 });
  const [schoolsOfFish, setSchoolsOfFish] = useState<SchoolFishState[]>([]);
  const [wildLightSources, setWildLightSources] = useState<Point2D[]>([]);
  const [campItems, setCampItems] = useState<CampItemState[]>(() => savedState?.campItems || []);
  const [massFlyingTreasures, setMassFlyingTreasures] = useState<FlyingItemState[]>([]);
  const massLootBurstIdRef = useRef(0);
  const [clickIndicator, setClickIndicator] = useState<ClickIndicatorState | null>(null);
  const [fishReachCue, setFishReachCue] = useState<FishReachCueState | null>(null);
  const [heroBubbleBursts, setHeroBubbleBursts] = useState<HeroBubbleBurst[]>([]);
  const [waterSplashes, setWaterSplashes] = useState<WaterSplashState[]>([]);
  const [moveDurationMs, setMoveDurationMs] = useState(300);
  const [isMidMultiWaypoint, setIsMidMultiWaypoint] = useState(false);
  const [isMultiWaypointWalk, setIsMultiWaypointWalk] = useState(false);
  const [isNinjaHeroWalking, setIsNinjaHeroWalking] = useState(false);

  const resolvedDeepCaveSettings: DeepCaveSettings = useMemo(() => {
    if (level.id !== 'deep_cave') return DEFAULT_DEEP_CAVE_SETTINGS;
    if (savedState?.settings) return normalizeDeepCaveSettings(savedState.settings);
    if (deepCaveSettings) return normalizeDeepCaveSettings(deepCaveSettings);
    return normalizeDeepCaveSettings(DEFAULT_DEEP_CAVE_SETTINGS, { targetSteps, numDiggers });
  }, [level.id, savedState?.settings, deepCaveSettings, targetSteps, numDiggers]);

  const resolvedUndergroundSettings: UndergroundSettings = useMemo(() => {
    if (level.id !== 'underground') return DEFAULT_UNDERGROUND_SETTINGS;
    if (savedState?.settings) return normalizeUndergroundSettings(savedState.settings);
    if (deepCaveSettings) return normalizeUndergroundSettings(deepCaveSettings);
    return deriveUndergroundSettingsFromSteps(targetSteps, numDiggers);
  }, [level.id, savedState?.settings, deepCaveSettings, targetSteps, numDiggers]);

  const resolvedNinjaInputSettings = useMemo(() => {
    if (level.id !== 'ninja_garden') return null;
    return resolveNinjaGardenSettings(
      targetSteps,
      (savedState?.settings as Record<string, any> | undefined) || deepCaveSettings || null
    );
  }, [level.id, savedState?.settings, deepCaveSettings, targetSteps]);

  const activeGameSettings: ActiveGameSettings = useMemo(() => ({
    levelId: level.id,
    steps: Number((puzzle?.settings as Record<string, any> | undefined)?.targetSteps ?? targetSteps),
    diggers: Number((puzzle?.settings as Record<string, any> | undefined)?.numDiggers ?? numDiggers),
    deepCaveSettings:
      level.id === 'underground'
        ? normalizeUndergroundSettings(
            (puzzle?.settings as Record<string, any> | undefined) || resolvedUndergroundSettings
          )
        : level.id === 'deep_cave'
          ? normalizeDeepCaveSettings(
              (puzzle?.settings as Record<string, any> | undefined) || resolvedDeepCaveSettings
            )
          : level.id === 'ninja_garden'
            ? (((puzzle?.settings as Record<string, unknown> | undefined) || resolvedNinjaInputSettings) as unknown as Record<string, unknown>)
            : null
  }), [level.id, puzzle?.settings, targetSteps, numDiggers, resolvedUndergroundSettings, resolvedDeepCaveSettings, resolvedNinjaInputSettings]);

  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [menuView, setMenuView] = useState<MenuView>('main');
  const [menuSettings, setMenuSettings] = useState<ActiveGameSettings>(() => activeGameSettings);

  const [animatingEntities, setAnimatingEntities] = useState<string[]>([]);
  const [buriedEntities, setBuriedEntities] = useState<string[]>(() => savedState?.buriedEntities || []);
  const [isTransformed, setIsTransformed] = useState(() =>
    savedState && savedState.isTransformed !== undefined
      ? Boolean(savedState.isTransformed)
      : defaultTransformed
  );
  const [hasUnlockedMerman, setHasUnlockedMerman] = useState(() =>
    Boolean(savedState?.hasUnlockedMerman || savedState?.isTransformed || savedState?.hasDeepTreasure)
  );
  const [isRefillingAir, setIsRefillingAir] = useState(false);
  const [isSwimmingToSurface, setIsSwimmingToSurface] = useState(false);
  const [hasDeepTreasure, setHasDeepTreasure] = useState(() => Boolean(savedState?.hasDeepTreasure));
  const hasTransformedOnceRef = useRef(Boolean(savedState?.hasUnlockedMerman || savedState?.isTransformed || savedState?.hasDeepTreasure || defaultTransformed));
  const [inkFogEntities, setInkFogEntities] = useState<Set<string>>(() => new Set(savedState?.inkFogEntities || []));
  const [roamingBoats, setRoamingBoats] = useState<RoamingBoatState[]>([]);
  const [outOfAirModal, setOutOfAirModal] = useState<{ items: string[]; dropPos: Point2D; lostAtSea?: boolean } | null>(null);
  const [isCampChestOpen, setIsCampChestOpen] = useState(false);
  const [witchCameoPhase, setWitchCameoPhase] = useState<'idle' | 'descending' | 'casting' | 'entering'>('idle');
  const [heroEnteredShip, setHeroEnteredShip] = useState(false);
  const witchCameoActive = witchCameoPhase !== 'idle';
  const [drowningFloatPos, setDrowningFloatPos] = useState<Point2D | null>(null);
  const [fishingCatch, setFishingCatch] = useState<{
    fish: SchoolFishState;
    wasFullBeforeMove: boolean;
    targetPos: Point2D;
  } | null>(null);
  const [rustlingKelpId, setRustlingKelpId] = useState<string | null>(null);
  const kelpCooldownsRef = useRef<Record<string, number>>({});
  const drowningRafRef = useRef<number>(0);
  const fishUidRef = useRef(1);
  const fishCleanupTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const [gameTime, setGameTime] = useState(0);
  const [attachedEntityId, setAttachedEntityId] = useState<string | null>(null);
  const [isMagicAnimating, setIsMagicAnimating] = useState(false);
  const [cinematicZoom, setCinematicZoom] = useState<{ scale: number; worldX: number; worldY: number; durationMs?: number } | null>(null);
  const [transformCinematic, setTransformCinematic] = useState<TransformCinematicState | null>(null);
  const [ninjaSurrenderOffer, setNinjaSurrenderOffer] = useState<(NinjaSurrenderOfferState & { spotId: string }) | null>(null);
  const [ninjaWalkOffs, setNinjaWalkOffs] = useState<NinjaWalkOffState[]>([]);
  const [ninjaPortalCutsceneStage, setNinjaPortalCutsceneStage] = useState<'idle' | 'awakening' | 'illuminating' | 'sucking' | 'flash'>('idle');
  const [riverRaftCutsceneStage, setRiverRaftCutsceneStage] = useState<RiverRaftBuildStage>('idle');
  const [waterfallRaftSailing, setWaterfallRaftSailing] = useState(false);
  const [waterfallRapidsActive, setWaterfallRapidsActive] = useState<boolean>(() => level.id === 'waterfall_cove' && !savedState);
  const [waterfallOutcome, setWaterfallOutcome] = useState<'sea' | 'cave' | null>(null);
  const isCutsceneActive = witchCameoActive || Boolean(transformCinematic) || Boolean(ninjaSurrenderOffer) || ninjaPortalCutsceneStage !== 'idle' || riverRaftCutsceneStage !== 'idle' || waterfallRaftSailing || waterfallRapidsActive;
  const [debugMode, setDebugMode] = useState(() => Boolean(savedState?.debugMode));
  const [lightingSettings, setLightingSettings] = useState<LightingSettings>(() => savedState?.lightingSettings || DEFAULT_LIGHTING);

  const [dolphinState, setDolphinState] = useState<string>(() => savedState?.dolphinState || 'idle_surface');
  const [dolphinYPos, setDolphinYPos] = useState<number>(() => typeof savedState?.dolphinYPos === 'number' ? savedState.dolphinYPos : 22);
  const [breakingRockIds, setBreakingRockIds] = useState<Record<string, boolean>>({});
  const [crackingRockIds, setCrackingRockIds] = useState<Record<string, boolean>>({});
  const [breakingRockSegment, setBreakingRockSegment] = useState<Record<string, number | null>>({});
  const [openingCrateIds, setOpeningCrateIds] = useState<Record<string, boolean>>({});
  const [bridgingChasmIds, setBridgingChasmIds] = useState<Record<string, boolean>>({});
  const [shipwreckChestClicks, setShipwreckChestClicks] = useState(0);
  const [isChestShaking, setIsChestShaking] = useState(false);
  const [ninjaAdaptationMoves, setNinjaAdaptationMoves] = useState(() => savedState?.ninjaAdaptationMoves ?? 0);
  const [ninjaHidingSlots, setNinjaHidingSlots] = useState<Record<string, string>>({});
  const [ninjaFoundIds, setNinjaFoundIds] = useState<string[]>(() => savedState?.ninjaFoundIds || []);
  const [ninjaPortalPlaced, setNinjaPortalPlaced] = useState<Record<number, string>>(() => savedState?.ninjaPortalPlaced || {});
  const [ninjaPortalOrientations, setNinjaPortalOrientations] = useState<Record<number, PortalStoneOrientation>>(
    () => savedState?.ninjaPortalOrientations || {}
  );
  const [inspectedPortalSection, setInspectedPortalSection] = useState<number | null>(null);
  const [portalSputterIndices, setPortalSputterIndices] = useState<number[]>([]);
  const [ninjaCritters, setNinjaCritters] = useState<NinjaCritterState[]>([]);
  const [ninjaVanishGhosts, setNinjaVanishGhosts] = useState<NinjaVanishGhost[]>([]);
  const [ninjaHideUntilMap, setNinjaHideUntilMap] = useState<Record<string, number>>({});
  const [ninjaDecoyLogs, setNinjaDecoyLogs] = useState<Array<{ id: string; x: number; y: number }>>([]);
  const [ninjaSpookedSpotId, setNinjaSpookedSpotId] = useState<string | null>(null);
  const [ninjaSpookReason, setNinjaSpookReason] = useState<'bright' | 'adapting' | 'hidden' | null>(null);
  const [ninjaSweepActive, setNinjaSweepActive] = useState(false);
  const [ninjaSweepCoolingDown, setNinjaSweepCoolingDown] = useState(false);
  const [ninjaLightningActive, setNinjaLightningActive] = useState(false);
  const [ninjaLightningIntensity, setNinjaLightningIntensity] = useState(0);
  const [ninjaBellRippleAt, setNinjaBellRippleAt] = useState<number | null>(null);
  const [ninjaBellCoolingDown, setNinjaBellCoolingDown] = useState(false);
  const [ninjaDarkStepCue, setNinjaDarkStepCue] = useState<{ x: number; y: number; id: number } | null>(null);
  const [ninjaEyeStyle, setNinjaEyeStyle] = useState<EyeStyleId>(() => readSavedNinjaEyeStyle());
  const handleToggleNinjaEyeStyle = useCallback(() => {
    setNinjaEyeStyle((prev) => {
      const next = toggleNinjaEyeStyle(prev);
      writeSavedNinjaEyeStyle(next);
      return next;
    });
  }, []);
  const ninjaAdaptRef = useRef(ninjaAdaptationMoves); ninjaAdaptRef.current = ninjaAdaptationMoves;
  const ninjaSlotsRef = useRef(ninjaHidingSlots); ninjaSlotsRef.current = ninjaHidingSlots;
  const ninjaFoundRef = useRef(ninjaFoundIds); ninjaFoundRef.current = ninjaFoundIds;
  const ninjaPortalPlacedRef = useRef(ninjaPortalPlaced); ninjaPortalPlacedRef.current = ninjaPortalPlaced;
  const ninjaPortalOrientationsRef = useRef(ninjaPortalOrientations); ninjaPortalOrientationsRef.current = ninjaPortalOrientations;
  const ninjaCrittersRef = useRef(ninjaCritters); ninjaCrittersRef.current = ninjaCritters;
  const ninjaHideUntilRef = useRef(ninjaHideUntilMap); ninjaHideUntilRef.current = ninjaHideUntilMap;
  const ninjaSweepActiveRef = useRef(ninjaSweepActive); ninjaSweepActiveRef.current = ninjaSweepActive;
  const ninjaScatterNonceRef = useRef(0);
  const ninjaSpookNonceRef = useRef(0);
  const resolvedNinjaGardenSettings = useMemo(
    () => resolveNinjaGardenSettings(targetSteps, puzzle?.settings as Record<string, any> | undefined),
    [targetSteps, puzzle?.settings]
  );
  const ninjaObstacleSegments = useMemo(
    () => (level.id === 'ninja_garden' ? getNinjaGardenObstacleSegments(GARDEN_SCREENS) : []),
    [level.id]
  );
  const ninjaMoonlightPoly = useMemo(
    () => (level.id === 'ninja_garden' ? computeMoonlightPolygon(ninjaObstacleSegments, GARDEN_SCREENS) : []),
    [level.id, ninjaObstacleSegments]
  );
  const ninjaBrazierPolys = useMemo(
    () => (level.id === 'ninja_garden' ? computeBrazierLightPolygons(litBraziers, ninjaObstacleSegments, GARDEN_SCREENS) : []),
    [level.id, litBraziers, ninjaObstacleSegments]
  );
  const ninjaSweepOrigin = tempPlayerPos || pathHistory[pathHistory.length - 1] || level.campPos;
  const ninjaSweepPoly = useMemo(
    () => (level.id === 'ninja_garden' && ninjaSweepActive
      ? computeSweepLightPolygon(ninjaSweepOrigin, ninjaObstacleSegments, GARDEN_SCREENS)
      : null),
    [level.id, ninjaSweepActive, ninjaSweepOrigin, ninjaObstacleSegments]
  );
  const dolphinStateRef = useRef('idle_surface');
  const dolphinYPosRef = useRef(22);
  useEffect(() => { dolphinStateRef.current = dolphinState; }, [dolphinState]);
  useEffect(() => { dolphinYPosRef.current = dolphinYPos; }, [dolphinYPos]);
  const dolphinAnimRef = useRef({ startTime: 0, startY: 22, targetY: 22, duration: 0, isDiving: false, attachPlayer: false });

  const airRef = useRef(air); airRef.current = air;
  const inventoryRef = useRef(inventory); inventoryRef.current = inventory;
  const isTransformedRef = useRef(isTransformed); isTransformedRef.current = isTransformed;
  const hasUnlockedMermanRef = useRef(hasUnlockedMerman); hasUnlockedMermanRef.current = hasUnlockedMerman;
  const schoolsOfFishRef = useRef(schoolsOfFish); schoolsOfFishRef.current = schoolsOfFish;
  const puzzleEntitiesRef = useRef(puzzle?.puzzleEntities ?? []); puzzleEntitiesRef.current = puzzle?.puzzleEntities ?? [];
  // Where the lanternfish are right now; the `wildLightSources` state only follows them as far as anything on screen changes.
  const wildLightSourcesRef = useRef<Point2D[]>([]);
  const isDemoRef = useRef(isDemonstrating); isDemoRef.current = isDemonstrating;
  const isVicRef = useRef(isVictorious); isVicRef.current = isVictorious;
  const stateRefs = useRef<GameStateSnapshotRef>({
    inventory,
    defeated,
    pathHistory,
    envItemState,
    unlockedZones,
    campItems,
    buriedEntities,
    litBraziers,
    exploredPolygons,
    exploredEntityIds,
    exploredBrazierIds,
    air,
    isTransformed,
    hasUnlockedMerman,
    hasDeepTreasure,
    inkFogEntities,
    dolphinState,
    dolphinYPos
  });
  const activeDigTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const managedTimeoutsRef = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());
  const walkSessionRef = useRef(0);
  const ninjaWalkTargetRef = useRef<{ pt: Point2D; arrivalAt: number; sessionId: number } | null>(null);

  const scheduleTimeout = useCallback((fn: () => void, delayMs: number) => {
    const id = setTimeout(() => {
      managedTimeoutsRef.current.delete(id);
      fn();
    }, delayMs);
    managedTimeoutsRef.current.add(id);
    return id;
  }, []);

  /**
   * Timers that only end a short-lived effect (an air-bubble burst, a splash). Undo and replay cancel
   * the managed timers, which would leave such effects in the page for good, so these run on their own
   * and are only cancelled when the game unmounts.
   */
  const effectTimeoutsRef = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());
  const scheduleEffectEnd = useCallback((fn: () => void, delayMs: number) => {
    const id = setTimeout(() => {
      effectTimeoutsRef.current.delete(id);
      fn();
    }, delayMs);
    effectTimeoutsRef.current.add(id);
  }, []);
  useEffect(() => {
    const effectTimeouts = effectTimeoutsRef.current;
    return () => {
      effectTimeouts.forEach(clearTimeout);
      effectTimeouts.clear();
    };
  }, []);

  /**
   * Ends an alert unless a newer one replaced it. A drowning hero (`'out_of_air'`) in particular must
   * stay drowning until its modal opens, even when the move that spent the last air also raised an alert.
   */
  const clearAlertIfStill = useCallback((alertId: string | number | null) => {
    setAlertEntityId(prev => (prev === alertId ? null : prev));
  }, []);

  const clearManagedTimeouts = useCallback(() => {
    managedTimeoutsRef.current.forEach(clearTimeout);
    managedTimeoutsRef.current.clear();
    Object.values(activeDigTimers.current).forEach(clearTimeout);
    activeDigTimers.current = {};
    Object.values(fishCleanupTimersRef.current).forEach(clearTimeout);
    fishCleanupTimersRef.current = {};
    if (drowningRafRef.current) {
      cancelAnimationFrame(drowningRafRef.current);
      drowningRafRef.current = 0;
    }
    walkSessionRef.current += 1;
    ninjaWalkTargetRef.current = null;
    setIsMidMultiWaypoint(false);
    setIsNinjaHeroWalking(false);
  }, []);

  useEffect(() => {
    return () => clearManagedTimeouts();
  }, [clearManagedTimeouts]);

  /**
   * Clears every short-lived Ninja Garden effect (smoke, offers, cooldowns, cues, cutscenes).
   * Undo and replay cancel the timers that would normally end them, so each one must be ended here.
   */
  const resetNinjaTransientState = useCallback(() => {
    setInspectedPortalSection(null);
    setPortalSputterIndices([]);
    setNinjaPortalCutsceneStage('idle');
    setNinjaVanishGhosts([]);
    setNinjaHideUntilMap({});
    setNinjaDecoyLogs([]);
    setNinjaSurrenderOffer(null);
    setNinjaWalkOffs([]);
    setNinjaSweepActive(false);
    setNinjaSweepCoolingDown(false);
    setNinjaLightningActive(false);
    setNinjaLightningIntensity(0);
    setNinjaBellRippleAt(null);
    setNinjaBellCoolingDown(false);
    setNinjaDarkStepCue(null);
    setCinematicZoom(null);
    setNinjaSpookedSpotId(null);
    setNinjaSpookReason(null);
  }, []);

  const useIsotropic = Boolean(level.mechanics.useIsotropicCoords);
  const worldWidth = useIsotropic
    ? (puzzle?.geometry?.worldWidth || 100)
    : 100;
  const screensX = useIsotropic
    ? (worldWidth / 100)
    : (level.mechanics.screensX || 1);
  const screens = useIsotropic
    ? ((puzzle?.geometry?.worldHeight || CANONICAL_SCREEN_HEIGHT) / CANONICAL_SCREEN_HEIGHT)
    : (puzzle?.geometry?.screens || level.mechanics.screens || 1);
  const yScale = useIsotropic ? 1 : (level.mechanics.yScaleOverride ?? screens);
  const worldHeight = useIsotropic
    ? (puzzle?.geometry?.worldHeight || CANONICAL_SCREEN_HEIGHT)
    : (100 * yScale);
  const effectiveCampPos = puzzle?.geometry?.campPos || level.campPos;
  const chestConfig = useMemo(() => getCampChestConfig(level), [level]);

  const activeTorchRadius = useMemo(() => {
    const customTorchRadius =
      puzzle?.settings && typeof puzzle.settings.torchRadius === 'number'
        ? puzzle.settings.torchRadius
        : null;
    if (useIsotropic && !debugMode && customTorchRadius) {
      return customTorchRadius;
    }
    if (level.id === 'underground' && !debugMode && customTorchRadius && lightingSettings.radius === DEFAULT_LIGHTING.radius) {
      return customTorchRadius;
    }
    if (level.id === 'shipwreck' && !debugMode) {
      return 44;
    }
    if (level.id === 'shipwreck_v2' && !debugMode) {
      const pPos = tempPlayerPos || pathHistory[pathHistory.length - 1];
      if (pPos && isInShipwreckV2AirPocket(pPos.x, pPos.y)) {
        return 56;
      }
      const heldLanterns = getHeldLanternfishLightCount(inventory);
      return heldLanterns > 0 ? 42 + heldLanterns * 14 : 0;
    }
    return lightingSettings?.radius || lightingSettings?.torchRadius || 50;
  }, [useIsotropic, debugMode, puzzle?.settings, lightingSettings, level.id, inventory, tempPlayerPos, pathHistory]);

  const caveDarknessMode: CaveDarknessMode = useMemo(() => {
    if (level.id === 'shipwreck_v2') return 'fog';
    if (!level.mechanics.isCaveType || level.mechanics.darknessType !== 'radial') return 'darkness';
    return resolveCaveDarknessMode(
      level.id,
      (puzzle?.settings as Record<string, any> | null) ||
        (deepCaveSettings as Record<string, any> | null) ||
        { targetSteps }
    );
  }, [level.mechanics.isCaveType, level.mechanics.darknessType, level.id, puzzle?.settings, deepCaveSettings, targetSteps]);

  const effectiveLighting = useMemo(() => ({
    ...lightingSettings,
    radius: activeTorchRadius
  }), [lightingSettings, activeTorchRadius]);

  const obstacleSegments = useMemo(() => {
    if (!puzzle) return [];
    if (level.getObstacleSegments) return level.getObstacleSegments(puzzle.puzzleEntities, unlockedZones, defeated, screens, puzzle.geometry, isTransformed);
    if (useIsotropic && puzzle.geometry) return getProceduralObstacleSegments(puzzle.puzzleEntities, puzzle.geometry, defeated);
    return getObstacleSegments(puzzle.puzzleEntities, CAVE_WALL_VERTICES, unlockedZones, defeated, screens);
  }, [puzzle?.puzzleEntities, puzzle?.geometry, unlockedZones, defeated, screens, level, useIsotropic, isTransformed]);

  const obstaclePolygons = useMemo(() => {
    if (level.getObstaclePolygons) return level.getObstaclePolygons(screens, puzzle?.geometry);
    return (useIsotropic && puzzle?.geometry?.obstaclePolygons) ? puzzle.geometry.obstaclePolygons : [];
  }, [level, screens, useIsotropic, puzzle?.geometry]);

  const polyPoints = useMemo(() => {
    if (!puzzle || !level.mechanics.hasDarkness || level.mechanics.darknessType !== 'radial') return null;
    if (activeTorchRadius <= 0) return null;
    const pPos = tempPlayerPos || pathHistory[pathHistory.length - 1];
    if (!pPos) return null;
    return getVisibilityPolygon(pPos, obstacleSegments, activeTorchRadius, yScale);
  }, [puzzle, level.mechanics.hasDarkness, level.mechanics.darknessType, tempPlayerPos, pathHistory, obstacleSegments, activeTorchRadius, yScale]);

  const isSpiritDefeated = defeated.includes('marooned_spirit');

  const staticExtraLightSources = useMemo(() => {
    if (!puzzle || !level.mechanics.hasDarkness || level.mechanics.darknessType !== 'radial') return [];
    const sources: Array<{ id: string; x: number; y: number; radius: number; ambientColor?: string }> = [];
    if (level.mechanics.isCaveType) {
      sources.push({
        id: 'camp_fire',
        x: effectiveCampPos.x,
        y: effectiveCampPos.y,
        radius: level.id === 'deep_cave' ? 28 : 22,
        ambientColor: '#fde68a'
      });
    }
    const braziers = puzzle.geometry?.braziers || [];
    for (const b of braziers) {
      if (litBraziers.includes(b.id)) {
        sources.push({
          id: b.id,
          x: b.x,
          y: b.y,
          radius: b.radius || 46,
          ambientColor: '#fbbf24'
        });
      }
    }
    if (level.id === 'shipwreck_v2') {
      sources.push(
        {
          id: 'stern_breach_sunlight',
          x: SHIPWRECK_V2_CAMP_POS.x,
          y: SHIPWRECK_V2_CAMP_POS.y,
          radius: 44,
          ambientColor: '#38bdf8'
        },
        {
          id: 'upper_breach_sunlight',
          x: UPPER_BREACH_WORLD.x,
          y: UPPER_BREACH_WORLD.y,
          radius: 26,
          ambientColor: '#38bdf8'
        },
        {
          id: 'lower_breach_sunlight',
          x: LOWER_BREACH_WORLD.x,
          y: LOWER_BREACH_WORLD.y,
          radius: 24,
          ambientColor: '#0ea5e9'
        }
      );
      const ghostEnt = puzzle.puzzleEntities.find((e) => e.id === 'marooned_spirit');
      if (ghostEnt && !isSpiritDefeated) {
        sources.push({
          id: 'marooned_spirit_glow',
          x: ghostEnt.x,
          y: ghostEnt.y,
          radius: 34,
          ambientColor: '#67e8f9'
        });
      }
    }
    return sources;
  }, [puzzle, level.mechanics.hasDarkness, level.mechanics.darknessType, level.mechanics.isCaveType, level.id, effectiveCampPos, litBraziers, isSpiritDefeated]);

  const wildExtraLightSources = useMemo(() => {
    if (!puzzle || !level.mechanics.hasDarkness || level.mechanics.darknessType !== 'radial' || level.id !== 'shipwreck_v2') {
      return [];
    }
    const sources: Array<{ id: string; x: number; y: number; radius: number; ambientColor?: string }> = [];
    wildLightSources.forEach((wl, idx) => {
      if (wl.x < 35 || wl.x > 285 || wl.y < 90 || wl.y > 410) return;
      sources.push({
        id: `wild_lantern_${idx}`,
        x: wl.x,
        y: wl.y,
        radius: LANTERNFISH_WILD_LIGHT_RADIUS + 12,
        ambientColor: '#67e8f9'
      });
    });
    return sources;
  }, [puzzle, level.mechanics.hasDarkness, level.mechanics.darknessType, level.id, wildLightSources]);

  const extraLightSources = useMemo(
    () => (wildExtraLightSources.length === 0 ? staticExtraLightSources : [...staticExtraLightSources, ...wildExtraLightSources]),
    [staticExtraLightSources, wildExtraLightSources]
  );

  const staticExtraLightPolygons: ExtraLightPolygon[] = useMemo(() => {
    if (!puzzle || !level.mechanics.hasDarkness || level.mechanics.darknessType !== 'radial' || staticExtraLightSources.length === 0) return [];
    return staticExtraLightSources.map(src => ({
      id: src.id,
      x: src.x,
      y: src.y,
      radius: src.radius,
      ambientColor: src.ambientColor,
      polygon: getVisibilityPolygon({ x: src.x, y: src.y }, obstacleSegments, src.radius, yScale)
    }));
  }, [puzzle, level.mechanics.hasDarkness, level.mechanics.darknessType, staticExtraLightSources, obstacleSegments, yScale]);

  const wildExtraLightPolygons: ExtraLightPolygon[] = useMemo(() => {
    if (!puzzle || !level.mechanics.hasDarkness || level.mechanics.darknessType !== 'radial' || wildExtraLightSources.length === 0) return [];
    return wildExtraLightSources.map(src => ({
      id: src.id,
      x: src.x,
      y: src.y,
      radius: src.radius,
      ambientColor: src.ambientColor,
      polygon: getVisibilityPolygon({ x: src.x, y: src.y }, obstacleSegments, src.radius, yScale)
    }));
  }, [puzzle, level.mechanics.hasDarkness, level.mechanics.darknessType, wildExtraLightSources, obstacleSegments, yScale]);

  const extraLightPolygons: ExtraLightPolygon[] = useMemo(
    () => (wildExtraLightPolygons.length === 0 ? staticExtraLightPolygons : [...staticExtraLightPolygons, ...wildExtraLightPolygons]),
    [staticExtraLightPolygons, wildExtraLightPolygons]
  );

  const entityDetectRadius = (level.id === 'shipwreck_v2' && activeTorchRadius <= 0) ? 15 : activeTorchRadius;

  const visibleEntitiesSet = useMemo(() => {
    if (!puzzle || !level.mechanics.hasDarkness || level.mechanics.darknessType !== 'radial') return null;
    const pPos = tempPlayerPos || pathHistory[pathHistory.length - 1];
    if (!pPos) return null;
    return computeVisibleEntitiesSet({
      puzzleEntities: puzzle.puzzleEntities,
      playerPos: pPos,
      obstacleSegments,
      torchRadius: entityDetectRadius,
      yScale,
      levelId: level.id,
      hasPickaxe: Boolean(level.mechanics.hasPickaxe),
      caveWallVertices: CAVE_WALL_VERTICES,
      extraLightSources
    });
  }, [puzzle, level.mechanics.hasDarkness, level.mechanics.darknessType, tempPlayerPos, pathHistory, obstacleSegments, yScale, entityDetectRadius, level.mechanics.hasPickaxe, level.id, extraLightSources]);

  const visibleBraziersSet = useMemo(() => {
    const braziers = puzzle?.geometry?.braziers;
    if (!puzzle || !level.mechanics.hasDarkness || level.mechanics.darknessType !== 'radial' || !braziers || braziers.length === 0) return null;
    const pPos = tempPlayerPos || pathHistory[pathHistory.length - 1];
    if (!pPos) return null;
    const asEntities = braziers.map(b => ({
      id: b.id,
      x: b.x,
      y: b.y,
      zone: b.zone,
      requires: [] as string[],
      reqType: 'AND' as const,
      reward: null
    }));
    return computeVisibleEntitiesSet({
      puzzleEntities: asEntities,
      playerPos: pPos,
      obstacleSegments,
      torchRadius: entityDetectRadius,
      yScale,
      levelId: level.id,
      hasPickaxe: false,
      caveWallVertices: CAVE_WALL_VERTICES,
      extraLightSources
    });
  }, [puzzle, level.mechanics.hasDarkness, level.mechanics.darknessType, tempPlayerPos, pathHistory, obstacleSegments, yScale, entityDetectRadius, level.id, extraLightSources]);

  const visibleCampItemsSet = useMemo(() => {
    if (!puzzle || campItems.length === 0 || !level.mechanics.hasDarkness || level.mechanics.darknessType !== 'radial') {
      return null;
    }
    const worldCampItems = campItems.filter(ci => !isCampChestItem(level.id, ci));
    if (worldCampItems.length === 0) return null;
    const pPos = tempPlayerPos || pathHistory[pathHistory.length - 1];
    if (!pPos) return null;
    const asEntities = worldCampItems.map(ci => ({
      id: String(ci.uid),
      x: ci.x,
      y: ci.y,
      zone: ci.zone ?? 1,
      requires: [] as string[],
      reqType: 'AND' as const,
      reward: null
    }));
    return computeVisibleEntitiesSet({
      puzzleEntities: asEntities,
      playerPos: pPos,
      obstacleSegments,
      torchRadius: entityDetectRadius,
      yScale,
      levelId: level.id,
      hasPickaxe: false,
      caveWallVertices: CAVE_WALL_VERTICES,
      extraLightSources
    });
  }, [puzzle, campItems, tempPlayerPos, pathHistory, obstacleSegments, yScale, entityDetectRadius, level.id, level.mechanics.hasDarkness, level.mechanics.darknessType, extraLightSources]);

  useEffect(() => {
    if (!puzzle || caveDarknessMode === 'darkness' || !polyPoints || polyPoints.length < 3) return;
    const pPos = tempPlayerPos || pathHistory[pathHistory.length - 1];
    if (!pPos) return;

    const toPointsStr = (pts: ReadonlyArray<{ x: number; y: number }>) =>
      pts.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

    // Seed explored polygons along saved pathHistory ONLY when hydrating a compact save
    if (needsExploredSeedFromSaveRef.current) {
      needsExploredSeedFromSaveRef.current = false;
      const seededPolys: string[] = [];
      const seededAnchors: Array<{ x: number; y: number; radius: number; defLen: number }> = [];
      const seededEntities = new Set<string>(visibleEntitiesSet ? Array.from(visibleEntitiesSet) : []);
      const seededBraziers = new Set<string>(visibleBraziersSet ? Array.from(visibleBraziersSet) : []);
      let prevPt: Point2D | null = null;
      for (const wp of pathHistory) {
        if (prevPt && Math.hypot(wp.x - prevPt.x, (wp.y - prevPt.y) * yScale) < 6) continue;
        prevPt = wp;
        const wpPoly = getVisibilityPolygon(wp, obstacleSegments, activeTorchRadius, yScale);
        if (wpPoly && wpPoly.length >= 3) {
          seededPolys.push(toPointsStr(wpPoly));
          seededAnchors.push({ x: wp.x, y: wp.y, radius: activeTorchRadius, defLen: defeated.length });
        }
        const wpVis = computeVisibleEntitiesSet({
          puzzleEntities: puzzle.puzzleEntities,
          playerPos: wp,
          obstacleSegments,
          torchRadius: activeTorchRadius,
          yScale,
          levelId: level.id,
          hasPickaxe: Boolean(level.mechanics.hasPickaxe),
          caveWallVertices: CAVE_WALL_VERTICES,
          extraLightSources
        });
        wpVis.forEach(id => seededEntities.add(id));
      }
      const curStr = toPointsStr(polyPoints);
      if (seededPolys[seededPolys.length - 1] !== curStr) {
        seededPolys.push(curStr);
        seededAnchors.push({ x: pPos.x, y: pPos.y, radius: activeTorchRadius, defLen: defeated.length });
      }
      lastExploredSampleRef.current = { x: pPos.x, y: pPos.y, defLen: defeated.length, radius: activeTorchRadius };
      exploredSampleAnchorsRef.current = seededAnchors.slice(-56);
      setExploredPolygons(seededPolys.slice(-56));
      setExploredEntityIds(Array.from(seededEntities));
      setExploredBrazierIds(Array.from(seededBraziers));
      return;
    }

    const last = lastExploredSampleRef.current;
    const minSampleDist = level.id === 'shipwreck_v2' ? 9 : 4.5;
    const distFromLast = last ? Math.hypot(pPos.x - last.x, (pPos.y - last.y) * yScale) : Infinity;
    const shouldSamplePoly =
      exploredPolygons.length === 0 ||
      !last ||
      distFromLast >= minSampleDist ||
      defeated.length !== last.defLen ||
      activeTorchRadius !== last.radius;

    if (shouldSamplePoly) {
      const alreadyCoveredByAnchor =
        exploredPolygons.length > 0 &&
        last &&
        defeated.length === last.defLen &&
        exploredSampleAnchorsRef.current.some(
          (a) =>
            a.defLen === defeated.length &&
            a.radius >= activeTorchRadius &&
            Math.hypot(pPos.x - a.x, (pPos.y - a.y) * yScale) < minSampleDist * 0.85
        );
      lastExploredSampleRef.current = { x: pPos.x, y: pPos.y, defLen: defeated.length, radius: activeTorchRadius };
      if (!alreadyCoveredByAnchor) {
        const nextStr = toPointsStr(polyPoints);
        exploredSampleAnchorsRef.current = [
          ...exploredSampleAnchorsRef.current.slice(-55),
          { x: pPos.x, y: pPos.y, radius: activeTorchRadius, defLen: defeated.length }
        ];
        setExploredPolygons(prev => {
          if (prev[prev.length - 1] === nextStr) return prev;
          const next = [...prev, nextStr];
          return next.length > 56 ? next.slice(next.length - 56) : next;
        });
      }
    }

    if (visibleEntitiesSet && visibleEntitiesSet.size > 0) {
      setExploredEntityIds(prev => {
        const missing: string[] = [];
        visibleEntitiesSet.forEach(id => {
          if (!prev.includes(id)) missing.push(id);
        });
        return missing.length > 0 ? [...prev, ...missing] : prev;
      });
    }

    if (visibleBraziersSet && visibleBraziersSet.size > 0) {
      setExploredBrazierIds(prev => {
        const missing: string[] = [];
        visibleBraziersSet.forEach(id => {
          if (!prev.includes(id)) missing.push(id);
        });
        return missing.length > 0 ? [...prev, ...missing] : prev;
      });
    }
  }, [
    puzzle, caveDarknessMode, polyPoints, tempPlayerPos, pathHistory, defeated.length,
    activeTorchRadius, yScale, obstacleSegments, level.id, level.mechanics.hasPickaxe,
    extraLightSources, visibleEntitiesSet, visibleBraziersSet, exploredPolygons.length
  ]);

  const exploredPolygonPointsList = useMemo(
    () =>
      exploredPolygons.map((polyStr) =>
        polyStr
          .split(' ')
          .map((pair) => {
            const [px, py] = pair.split(',').map(Number);
            return { x: px, y: py };
          })
          .filter((pt) => Number.isFinite(pt.x) && Number.isFinite(pt.y))
      ),
    [exploredPolygons]
  );

  const effectiveVisibleEntitiesSet = useMemo(() => {
    if (caveDarknessMode === 'darkness' || !visibleEntitiesSet) return visibleEntitiesSet;
    if (caveDarknessMode === 'revealed' || level.id === 'shipwreck_v2') {
      return new Set([...visibleEntitiesSet, ...exploredEntityIds]);
    }
    const entityById = new Map((puzzle?.puzzleEntities || []).map(e => [e.id, e]));
    const persistentStructuralIds = exploredEntityIds.filter((id) =>
      isFogPersistentCaveStructure(entityById.get(id), Boolean(level.mechanics.hasPickaxe))
    );
    return new Set([...visibleEntitiesSet, ...persistentStructuralIds]);
  }, [caveDarknessMode, visibleEntitiesSet, exploredEntityIds, puzzle?.puzzleEntities, level.mechanics.hasPickaxe]);

  const effectiveVisibleBraziersSet = useMemo(() => {
    if (caveDarknessMode === 'darkness' || !visibleBraziersSet) return visibleBraziersSet;
    return new Set([...visibleBraziersSet, ...exploredBrazierIds]);
  }, [caveDarknessMode, visibleBraziersSet, exploredBrazierIds]);

  const effectiveVisibleCampItemsSet = useMemo(() => {
    if (caveDarknessMode !== 'revealed' || !visibleCampItemsSet) return visibleCampItemsSet;
    return new Set(campItems.map(ci => String(ci.uid)));
  }, [caveDarknessMode, visibleCampItemsSet, campItems]);

  const debugSegments = useMemo(() => {
    if (!debugMode || !obstacleSegments) return [];
    return obstacleSegments;
  }, [debugMode, obstacleSegments]);

  const wallSegments = useMemo(() => {
    return obstacleSegments.filter(s => !s.isRock);
  }, [obstacleSegments]);

  useEffect(() => {
    stateRefs.current = {
      inventory, defeated, pathHistory, envItemState, unlockedZones,
      campItems, buriedEntities, litBraziers, exploredPolygons, exploredEntityIds, exploredBrazierIds,
      air, isTransformed, hasUnlockedMerman, hasDeepTreasure,
      inkFogEntities, dolphinState, dolphinYPos
    };
  }, [inventory, defeated, pathHistory, envItemState, unlockedZones, campItems, buriedEntities, litBraziers, exploredPolygons, exploredEntityIds, exploredBrazierIds, air, isTransformed, hasUnlockedMerman, hasDeepTreasure, inkFogEntities, dolphinState, dolphinYPos]);

  useEffect(() => {
    setGenerationFailed(false);
    setGenerationFailureHint(null);

    const applySavedProgress = (saved: SavePayload, loadedPuzzle: PuzzleData) => {
      const fallbackCamp = loadedPuzzle?.geometry?.campPos || level.campPos;
      setPuzzle(loadedPuzzle);
      setInventory(saved.inventory || loadedPuzzle?.startItems || []);
      setPathHistory(
        saved.pathHistory && saved.pathHistory.length > 0
          ? saved.pathHistory
          : [{ ...fallbackCamp, zone: 1 }]
      );
      setUnlockedZones(saved.unlockedZones || [1]);
      setDefeated(saved.defeated || []);
      setLitBraziers(saved.litBraziers ?? (level.id === 'ninja_garden' ? [...DEFAULT_LIT_BRAZIERS] : []));
      lastExploredSampleRef.current = null;
      exploredSampleAnchorsRef.current = [];
      needsExploredSeedFromSaveRef.current = Boolean(
        (!saved.exploredPolygons || saved.exploredPolygons.length === 0) &&
          (saved.pathHistory?.length || 0) > 1
      );
      setExploredPolygons(saved.exploredPolygons || []);
      setExploredEntityIds(saved.exploredEntityIds || []);
      setExploredBrazierIds(saved.exploredBrazierIds || []);
      setIsMidMultiWaypoint(false);
      setHistoryStack(hydrateHistoryStack(saved.historyStack, maxAir));
      setCampItems(saved.campItems || []);
      setBuriedEntities(saved.buriedEntities || []);
      const restoredAir = saved.air ?? maxAir;
      airRef.current = restoredAir;
      setAir(restoredAir);
      const restoredTransformed = saved.isTransformed !== undefined ? Boolean(saved.isTransformed) : defaultTransformed;
      const restoredUnlocked = Boolean(saved.hasUnlockedMerman || restoredTransformed || saved.hasDeepTreasure);
      isTransformedRef.current = restoredTransformed;
      hasUnlockedMermanRef.current = restoredUnlocked;
      setIsTransformed(restoredTransformed);
      setHasUnlockedMerman(restoredUnlocked);
      setHasDeepTreasure(Boolean(saved.hasDeepTreasure));
      hasTransformedOnceRef.current = Boolean(restoredUnlocked || defaultTransformed);
      setEnvItemState(saved.envItemState || 'active');
      setEnvItemCaughtPos(saved.envItemCaughtPos || { x: 50, y: 50 });
      setDolphinState(saved.dolphinState || 'idle_surface');
      setDolphinYPos(typeof saved.dolphinYPos === 'number' ? saved.dolphinYPos : 22);
      if (saved.lightingSettings) setLightingSettings(saved.lightingSettings);
      if (saved.debugMode !== undefined) setDebugMode(saved.debugMode);
      if (saved.inkFogEntities) setInkFogEntities(new Set(saved.inkFogEntities));
      setSelectedItemTypes([]);
      setIsAnimatingLoot(false);
      setIsSwimmingToSurface(false);
      setIsRefillingAir(false);
      setFishReachCue(null);
      setTempPlayerPos(null);
      setAlertEntityId(null);
      setAttachedEntityId(null);
      setOutOfAirModal(null);
      setIsCampChestOpen(false);
      setWitchCameoPhase('idle');
      setHeroEnteredShip(false);
      setRiverRaftCutsceneStage('idle');
      setWaterfallRaftSailing(false);
      setWaterfallRapidsActive(false);
      setWaterfallOutcome(null);
      setDrowningFloatPos(null);
      setFishingCatch(null);
      setRustlingKelpId(null);
      if (level.id === 'ninja_garden') {
        const initSlots: Record<string, string> = {};
        loadedPuzzle.puzzleEntities.forEach(e => {
          if (e.id.startsWith('ninja_') && typeof e.hidingSpotId === 'string') {
            initSlots[e.id] = e.hidingSpotId;
          }
        });
        setNinjaHidingSlots(initSlots);
        setNinjaFoundIds(saved.ninjaFoundIds || []);
        setNinjaPortalPlaced(saved.ninjaPortalPlaced || {});
        setNinjaPortalOrientations(saved.ninjaPortalOrientations || {});
        const ngSet = resolveNinjaGardenSettings(targetSteps, loadedPuzzle.settings as Record<string, any> | undefined);
        setNinjaCritters(createInitialCritters(ngSet.critterCount, loadedPuzzle.seed || 'ng'));
        setNinjaAdaptationMoves(saved.ninjaAdaptationMoves ?? 0);
        resetNinjaTransientState();
      }
    };

    const applyFreshPuzzle = (generated: PuzzleData) => {
      const startCamp = generated.geometry?.campPos || level.campPos;
      setPuzzle(generated);
      setInventory(generated.startItems || []);
      setPathHistory([{ ...startCamp, zone: 1 }]);
      setUnlockedZones([1]);
      setDefeated([]);
      setLitBraziers(level.id === 'ninja_garden' ? [...DEFAULT_LIT_BRAZIERS] : []);
      lastExploredSampleRef.current = null;
      exploredSampleAnchorsRef.current = [];
      needsExploredSeedFromSaveRef.current = false;
      setExploredPolygons([]);
      setExploredEntityIds([]);
      setExploredBrazierIds([]);
      setIsMidMultiWaypoint(false);
      setHistoryStack([]);
      setCampItems([]);
      setBuriedEntities([]);
      setSelectedItemTypes([]);
      airRef.current = maxAir;
      setAir(maxAir);
      isTransformedRef.current = defaultTransformed;
      hasUnlockedMermanRef.current = false;
      setIsTransformed(defaultTransformed);
      setHasUnlockedMerman(false);
      setHasDeepTreasure(false);
      hasTransformedOnceRef.current = defaultTransformed;
      setIsAnimatingLoot(false);
      setIsSwimmingToSurface(false);
      setIsRefillingAir(false);
      setFishReachCue(null);
      setTempPlayerPos(null);
      setAlertEntityId(null);
      setAttachedEntityId(null);
      setOutOfAirModal(null);
      setIsCampChestOpen(false);
      setWitchCameoPhase('idle');
      setHeroEnteredShip(false);
      setRiverRaftCutsceneStage('idle');
      setWaterfallRaftSailing(false);
      setWaterfallRapidsActive(level.id === 'waterfall_cove');
      setWaterfallOutcome(null);
      setDrowningFloatPos(null);
      setFishingCatch(null);
      setRustlingKelpId(null);
      setShipwreckChestClicks(0);
      setIsChestShaking(false);
      kelpCooldownsRef.current = {};
      if (level.id === 'ninja_garden') {
        const initSlots: Record<string, string> = {};
        generated.puzzleEntities.forEach(e => {
          if (e.id.startsWith('ninja_') && typeof e.hidingSpotId === 'string') {
            initSlots[e.id] = e.hidingSpotId;
          }
        });
        setNinjaHidingSlots(initSlots);
        setNinjaFoundIds([]);
        setNinjaPortalPlaced({});
        setNinjaPortalOrientations({});
        const ngSet = resolveNinjaGardenSettings(targetSteps, generated.settings as Record<string, any> | undefined);
        setNinjaCritters(createInitialCritters(ngSet.critterCount, generated.seed || 'ng'));
        setNinjaAdaptationMoves(0);
        resetNinjaTransientState();
      }
    };

    if (savedState && savedState.puzzle) {
      applySavedProgress(savedState, savedState.puzzle);
      return;
    }

    if (level.id === 'deep_cave') {
      let cancelled = false;
      const controller = new AbortController();
      const compactSavedState = (savedState && !savedState.puzzle && savedState.seed != null)
        ? savedState
        : null;
      const hydrateSettings = normalizeDeepCaveSettings(
        compactSavedState ? (compactSavedState.settings || resolvedDeepCaveSettings) : resolvedDeepCaveSettings
      );

      setPuzzle(null);
      generateDeepCaveAsync(hydrateSettings, {
        seed: compactSavedState ? compactSavedState.seed : null,
        signal: controller.signal
      })
        .then((result) => {
          if (cancelled || !result?.puzzle) return;
          if (compactSavedState) {
            applySavedProgress(compactSavedState, result.puzzle);
          } else {
            applyFreshPuzzle(result.puzzle);
          }
        })
        .catch((err: unknown) => {
          const workerErr = err as { isCancelled?: boolean; isCustomTimeout?: boolean; message?: string } | null;
          if (cancelled || workerErr?.isCancelled) return;
          if (workerErr?.isCustomTimeout) {
            setGenerationFailureHint(dict.deepCaveTimeoutHint || workerErr.message || null);
          }
          setGenerationFailed(true);
        });

      return () => {
        cancelled = true;
        controller.abort();
      };
    }

    const p = level.id === 'underground'
      ? generateLevelPuzzle(level, targetSteps, numDiggers, null, resolvedUndergroundSettings)
      : level.id === 'ninja_garden'
        ? generateLevelPuzzle(level, targetSteps, numDiggers, null, resolvedNinjaInputSettings)
        : generateLevelPuzzle(level, targetSteps, numDiggers);
    if (!p) {
      setGenerationFailed(true);
      return;
    }
    applyFreshPuzzle(p);
  }, [level, targetSteps, numDiggers, savedState, resolvedDeepCaveSettings, resolvedUndergroundSettings, resolvedNinjaInputSettings, dict.deepCaveTimeoutHint]);

  const mapRef = useRef<HTMLDivElement | null>(null);
  const innerMapRef = useRef<HTMLDivElement | null>(null);
  const zoomContainerRef = useRef<HTMLDivElement | null>(null);
  const [zoomState, setZoomState] = useState<ZoomState>(DEFAULT_ZOOM_STATE);
  const zoomStateRef = useRef<ZoomState>(DEFAULT_ZOOM_STATE);
  const [isPanning, setIsPanning] = useState(false);
  const suppressNextClickRef = useRef(false);
  const demoRef = useRef(false);

  const resetZoom = useCallback(() => {
    zoomStateRef.current = DEFAULT_ZOOM_STATE;
    setZoomState(DEFAULT_ZOOM_STATE);
    setIsPanning(false);
  }, []);

  useEffect(() => {
    resetZoom();
  }, [level.id, puzzle, resetZoom]);

  useEffect(() => {
    if (isLevelEditor) return;
    const el = mapRef.current;
    if (!el) return;

    const handleWheel = (e: WheelEvent) => {
      const container = zoomContainerRef.current;
      if (!container) return;
      e.preventDefault();
      const rect = container.getBoundingClientRect();
      const next = computeZoomAtPoint({
        zoom: zoomStateRef.current.zoom,
        pan: zoomStateRef.current.pan,
        deltaY: e.deltaY,
        deltaMode: e.deltaMode,
        cursorX: e.clientX - rect.left,
        cursorY: e.clientY - rect.top,
        width: rect.width,
        height: rect.height,
      });
      zoomStateRef.current = next;
      setZoomState(next);
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      el.removeEventListener('wheel', handleWheel);
    };
  }, [isLevelEditor, puzzle]);

  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchStateRef = useRef<{ dist: number; midX: number; midY: number } | null>(null);
  const dragAnchorRef = useRef<{ x: number; y: number; pan: { x: number; y: number }; moved: boolean } | null>(null);
  const hadGestureRef = useRef(false);
  const pointerListenersCleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      pointerListenersCleanupRef.current?.();
      pointerListenersCleanupRef.current = null;
    };
  }, []);

  const handleZoomPointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (isLevelEditor || isCutsceneActive) return;
    if (e.pointerType === 'mouse' && e.button !== 0 && e.button !== 1) return;
    const container = zoomContainerRef.current;
    if (!container) return;

    const pointers = activePointersRef.current;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointers.size === 1) {
      hadGestureRef.current = false;
      dragAnchorRef.current = {
        x: e.clientX,
        y: e.clientY,
        pan: zoomStateRef.current.pan,
        moved: false,
      };
    } else if (pointers.size === 2) {
      const [p1, p2] = Array.from(pointers.values());
      const rect = container.getBoundingClientRect();
      pinchStateRef.current = {
        dist: Math.hypot(p2.x - p1.x, p2.y - p1.y),
        midX: (p1.x + p2.x) / 2 - rect.left,
        midY: (p1.y + p2.y) / 2 - rect.top,
      };
      dragAnchorRef.current = null;
      hadGestureRef.current = true;
      setIsPanning(false);
    }

    if (pointerListenersCleanupRef.current) return;

    const onPointerMove = (moveEvt: PointerEvent) => {
      if (!pointers.has(moveEvt.pointerId)) return;
      pointers.set(moveEvt.pointerId, { x: moveEvt.clientX, y: moveEvt.clientY });

      if (pointers.size >= 2) {
        const [p1, p2] = Array.from(pointers.values());
        const rect = container.getBoundingClientRect();
        const nextDist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
        const nextMidX = (p1.x + p2.x) / 2 - rect.left;
        const nextMidY = (p1.y + p2.y) / 2 - rect.top;

        if (pinchStateRef.current) {
          const next = computePinchZoom({
            zoom: zoomStateRef.current.zoom,
            pan: zoomStateRef.current.pan,
            prevDist: pinchStateRef.current.dist,
            nextDist,
            prevMidX: pinchStateRef.current.midX,
            prevMidY: pinchStateRef.current.midY,
            nextMidX,
            nextMidY,
            width: rect.width,
            height: rect.height,
          });
          zoomStateRef.current = next;
          setZoomState(next);
        }
        pinchStateRef.current = { dist: nextDist, midX: nextMidX, midY: nextMidY };
        hadGestureRef.current = true;
        return;
      }

      if (pointers.size === 1 && dragAnchorRef.current && zoomStateRef.current.zoom > 1) {
        const dx = moveEvt.clientX - dragAnchorRef.current.x;
        const dy = moveEvt.clientY - dragAnchorRef.current.y;
        if (!dragAnchorRef.current.moved && Math.hypot(dx, dy) > 8) {
          dragAnchorRef.current.moved = true;
          hadGestureRef.current = true;
          setIsPanning(true);
        }
        if (!dragAnchorRef.current.moved) return;

        const rect = container.getBoundingClientRect();
        const nextPan = clampPan(
          { x: dragAnchorRef.current.pan.x + dx, y: dragAnchorRef.current.pan.y + dy },
          zoomStateRef.current.zoom,
          rect.width,
          rect.height
        );
        const nextState = { zoom: zoomStateRef.current.zoom, pan: nextPan };
        zoomStateRef.current = nextState;
        setZoomState(nextState);
      }
    };

    const cleanup = () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      pointerListenersCleanupRef.current = null;
    };

    const onPointerUp = (upEvt: PointerEvent) => {
      pointers.delete(upEvt.pointerId);

      if (pointers.size < 2) {
        pinchStateRef.current = null;
      }

      if (pointers.size === 1) {
        const [remaining] = Array.from(pointers.values());
        dragAnchorRef.current = {
          x: remaining.x,
          y: remaining.y,
          pan: zoomStateRef.current.pan,
          moved: false,
        };
      } else if (pointers.size === 0) {
        cleanup();
        dragAnchorRef.current = null;
        setIsPanning(false);
        if (hadGestureRef.current) {
          hadGestureRef.current = false;
          suppressNextClickRef.current = true;
          setTimeout(() => {
            suppressNextClickRef.current = false;
          }, 0);
        }
      }
    };

    pointerListenersCleanupRef.current = cleanup;
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
  }, [isLevelEditor, isCutsceneActive]);

  const triggerVictory = useCallback((outcome?: string) => {
    const alreadyWon = isVicRef.current;
    isVicRef.current = true;
    setIsVictorious(true);
    setShowTrophy(true);
    setShowVictoryMsg(true);
    if (!alreadyWon && onVictory) {
      onVictory(outcome);
    }
  }, [onVictory]);

  const handleWaterfallRapidsComplete = useCallback((result: RapidsResult) => {
    setWaterfallRapidsActive(false);
    if (result.caughtBonusItems.length > 0) {
      const nextInv = [...inventoryRef.current];
      const overflow: string[] = [];
      for (const itemId of result.caughtBonusItems) {
        if (canFitInInventory(nextInv, [], itemId).fits) {
          nextInv.push(itemId);
        } else {
          overflow.push(itemId);
        }
      }
      inventoryRef.current = nextInv;
      setInventory(nextInv);
      if (overflow.length > 0) {
        setCampItems((prev) => [
          ...prev,
          ...overflow.map((itemId, idx) => ({
            uid: `rapids-flotsam-${idx}-${Date.now()}`,
            id: itemId,
            x: Math.min(92, level.campPos.x + 5 + idx * 5),
            y: Math.min(93, level.campPos.y + 4)
          }))
        ]);
      }
    }
  }, [level.campPos.x, level.campPos.y]);

  const triggerUnderwaterGoalVictory = useCallback(() => {
    if (level.id === 'underwater') {
      const needsTransform = !isTransformedRef.current;
      const witchPos = { x: 56, y: 88 };
      const heroPosAtShip = { x: 54, y: 89 };
      setWitchCameoPhase('descending');
      setIsAnimatingLoot(true);
      setCinematicZoom({
        scale: 1.24,
        worldX: 59,
        worldY: 86,
        durationMs: 1200
      });

      scheduleTimeout(() => {
        setWitchCameoPhase('casting');
        setIsMagicAnimating(true);
        setCinematicZoom({
          scale: 1.38,
          worldX: 55,
          worldY: 88,
          durationMs: 750
        });
        setTransformCinematic({
          stage: 'beam',
          fromX: witchPos.x,
          fromY: witchPos.y,
          heroX: heroPosAtShip.x,
          heroY: heroPosAtShip.y,
          toMerman: true
        });
      }, 2650);

      scheduleTimeout(() => {
        setTransformCinematic({
          stage: 'burst',
          fromX: witchPos.x,
          fromY: witchPos.y,
          heroX: heroPosAtShip.x,
          heroY: heroPosAtShip.y,
          toMerman: true
        });
      }, 3400);

      if (needsTransform) {
        scheduleTimeout(() => {
          isTransformedRef.current = true;
          setIsTransformed(true);
          hasUnlockedMermanRef.current = true;
          setHasUnlockedMerman(true);
        }, 3700);
      }

      scheduleTimeout(() => {
        setTransformCinematic(null);
        setIsMagicAnimating(false);
        setWitchCameoPhase('entering');
        setCinematicZoom({
          scale: 1.65,
          worldX: 72,
          worldY: 89,
          durationMs: 1850
        });
        setMoveDurationMs(1600);
        setTempPlayerPos({ x: 74, y: 88, zone: 3 });
      }, 4300);

      scheduleTimeout(() => {
        setHeroEnteredShip(true);
      }, 5500);

      scheduleTimeout(() => {
        setWitchCameoPhase('idle');
        setIsAnimatingLoot(false);
        triggerVictory();
      }, 6500);
      return;
    }
    triggerVictory();
  }, [level.id, scheduleTimeout, triggerVictory]);

  const triggerNinjaGardenPortalVictory = useCallback((portalPos: Point2D) => {
    setIsAnimatingLoot(true);
    setNinjaLightningActive(false);
    setNinjaLightningIntensity(0);
    setNinjaPortalCutsceneStage('awakening');
    setMoveDurationMs(1000);
    setTempPlayerPos({ x: portalPos.x, y: portalPos.y + 10.5, zone: 1 });
    setCinematicZoom({
      scale: 1.45,
      worldX: portalPos.x,
      worldY: portalPos.y + 4,
      durationMs: 1600
    });

    scheduleTimeout(() => {
      setNinjaPortalCutsceneStage('illuminating');
      setLitBraziers(GARDEN_BRAZIERS.map(b => b.id));
    }, 1050);

    scheduleTimeout(() => {
      setNinjaPortalCutsceneStage('sucking');
      setMoveDurationMs(1750);
      setTempPlayerPos({ x: portalPos.x, y: portalPos.y - 0.5, zone: 1 });
      setCinematicZoom({
        scale: 1.65,
        worldX: portalPos.x,
        worldY: portalPos.y + 1,
        durationMs: 1650
      });
    }, 2900);

    scheduleTimeout(() => {
      setNinjaPortalCutsceneStage('flash');
      setHeroEnteredShip(true);
    }, 4700);

    scheduleTimeout(() => {
      setIsAnimatingLoot(false);
      setNinjaPortalCutsceneStage('idle');
      setCinematicZoom(null);
      setTempPlayerPos(null);
      triggerVictory();
    }, 5600);
  }, [scheduleTimeout, triggerVictory]);

  const triggerRiverRaftVictory = useCallback(() => {
    const hvLayout = puzzle?.geometry?.homeVillageLayout;
    const dockX = hvLayout?.dockX ?? 80;
    const dockY = hvLayout ? Number(((hvLayout.dockS / hvLayout.screens) * 100).toFixed(2)) : 25.5;
    const riverY = hvLayout ? Number(((hvLayout.riverCenterS / hvLayout.screens) * 100).toFixed(2)) : 34;
    const marketRiverY = hvLayout ? Number(((hvLayout.marketStartS / hvLayout.screens) * 100).toFixed(2)) : 64;
    const estuaryMidY = Math.min(90, Math.round((marketRiverY + 95) * 0.5));

    setIsAnimatingLoot(true);
    setRiverRaftCutsceneStage('building');
    setCinematicZoom({
      scale: 1.38,
      worldX: Math.min(92, dockX + 4),
      worldY: dockY + 0.5,
      durationMs: 1200
    });

    // Step 1: Hero boards the stationary built raft at the dock
    scheduleTimeout(() => {
      setRiverRaftCutsceneStage('boarding');
      setMoveDurationMs(550);
      setTempPlayerPos({ x: dockX + 1.5, y: dockY + 0.2, zone: 2 });
      setCinematicZoom({
        scale: 1.34,
        worldX: 86,
        worldY: riverY,
        durationMs: 700
      });
    }, 1400);

    // Step 2: Mount SailingRaftSVG directly under the Hero BEFORE moving so both launch together
    scheduleTimeout(() => {
      setRiverRaftCutsceneStage('sailing');
    }, 2000);

    // Step 3: Hero and raft glide downstream together along the river channel
    scheduleTimeout(() => {
      setMoveDurationMs(700);
      setTempPlayerPos({ x: 89, y: riverY + 2, zone: 2 });
      setCinematicZoom({
        scale: 1.26,
        worldX: 90,
        worldY: Math.min(82, Math.round((riverY + marketRiverY) * 0.55)),
        durationMs: 1400
      });
    }, 2060);

    scheduleTimeout(() => {
      setMoveDurationMs(800);
      setTempPlayerPos({ x: 92, y: marketRiverY, zone: 2 });
      setCinematicZoom({
        scale: 1.2,
        worldX: 92,
        worldY: estuaryMidY,
        durationMs: 1600
      });
    }, 2760);

    scheduleTimeout(() => {
      setMoveDurationMs(800);
      setTempPlayerPos({ x: 93, y: 95, zone: 2 });
    }, 3560);

    scheduleTimeout(() => {
      setCinematicZoom(null);
      setIsAnimatingLoot(false);
      triggerVictory();
    }, 4450);
  }, [puzzle?.geometry?.homeVillageLayout, scheduleTimeout, triggerVictory]);

  const launchStrongroomChestFinale = useCallback((chestPos: Point2D, onComplete?: () => void) => {
    const burstSpecs = [
      { itemId: 'crown', emoji: '👑', dx: 0, dy: -16, delay: 0 },
      { itemId: 'gem', emoji: '💎', dx: -14, dy: -12, delay: 110 },
      { itemId: 'chalice', emoji: '🏆', dx: 14, dy: -11, delay: 190 },
      { itemId: 'doubloon', emoji: '🪙', dx: -8, dy: -20, delay: 270 },
      { itemId: 'pearl', emoji: '⚪', dx: 9, dy: -19, delay: 340 },
      { itemId: 'compass', emoji: '🧭', dx: -17, dy: -4, delay: 420 },
      { itemId: 'tide_orb', emoji: '🔮', dx: 16, dy: -5, delay: 490 }
    ];
    setMassFlyingTreasures(
      burstSpecs.map((b) => ({
        itemId: b.itemId,
        emoji: b.emoji,
        x: chestPos.x + b.dx,
        y: chestPos.y + b.dy,
        delay: b.delay
      }))
    );
    setIsAnimatingLoot(true);
    scheduleTimeout(() => {
      setMassFlyingTreasures([]);
      setIsAnimatingLoot(false);
      if (onComplete) onComplete();
      else triggerVictory();
    }, ACTION_ANIM_MS + 520);
  }, [scheduleTimeout, triggerVictory]);

  const launchFlyingReward = useCallback((
    input: {
      itemId?: string;
      spriteSrc?: string;
      emoji: string;
      x: number;
      y: number;
      count?: number;
      zIndex?: number;
    },
    durationMs: number,
    onArrive: () => void
  ) => {
    const burstId = ++massLootBurstIdRef.current;
    const { items, maxDelayMs } = buildFlyingRewardBurst({ ...input, burstId });

    if (items.length <= 1) {
      setFlyingItem(items[0]);
      scheduleTimeout(() => {
        setFlyingItem(null);
        onArrive();
      }, durationMs);
      return;
    }

    setMassFlyingTreasures(items);
    scheduleTimeout(() => {
      onArrive();
    }, durationMs);
    scheduleTimeout(() => {
      if (massLootBurstIdRef.current === burstId) {
        setMassFlyingTreasures([]);
      }
    }, durationMs + maxDelayMs + 40);
  }, [scheduleTimeout]);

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
      worldHeight: level.id === 'underground' ? Math.max(worldHeight, 295) : worldHeight,
      yScale,
      obstacleSegments,
      obstaclePolygons,
      caveWallVertices: CAVE_WALL_VERTICES
    });
    if (primary.length > 0 || level.id !== 'ninja_garden' || !lastPos) return primary;
    // Garden rescue: escape a statue/lantern blocker the hero is wedged in, and/or stop at
    // the nearest standable point when the target itself sits inside a blocker.
    const rescue = computeGardenWalkPath(lastPos, { x: targetX, y: targetY }, GARDEN_SCREENS);
    return rescue.map(p => ({ x: p.x, y: p.y, depth: targetDepth || 3, zone: targetZone }));
  }, [puzzle, pathHistory, level.id, level.mechanics.isCaveType, level.mechanics.hasWalls, obstacleSegments, obstaclePolygons, useIsotropic, worldWidth, worldHeight, yScale]);

  const triggerAirLossBubbles = useCallback((x: number, y: number, isHeavy = false, countOverride?: number) => {
    if (!isDivingLevel(level) || isTransformedRef.current) return;
    if (!isHeroSubmerged(level, { x, y })) return;
    const burstId = Date.now() + Math.random();
    const bubbleCount = countOverride ?? (isHeavy ? 12 : 6);
    const bubbles = Array.from({ length: bubbleCount }, (_, i) => ({
      id: i,
      dx: (Math.random() - 0.5) * 30,
      endDx: (Math.random() - 0.5) * 50,
      delay: i * (isHeavy ? 45 : 70),
      scale: 0.7 + Math.random() * 0.5,
      speed: 0.9 + Math.random() * 0.4
    }));
    setHeroBubbleBursts(prev => [...prev, { id: burstId, x, y, bubbles }]);
    scheduleEffectEnd(() => {
      setHeroBubbleBursts(prev => prev.filter(b => b.id !== burstId));
    }, 1600);
  }, [level, scheduleEffectEnd]);

  const triggerWaterSplash = useCallback((x: number, y: number, intensity: 'normal' | 'bounce' = 'normal') => {
    const splashId = Date.now() + Math.random();
    setWaterSplashes(prev => [...prev, { id: splashId, x, y, intensity }]);
    scheduleEffectEnd(() => {
      setWaterSplashes(prev => prev.filter(s => s.id !== splashId));
    }, 850);
  }, [scheduleEffectEnd]);

  const maybeTriggerWaterSplash = useCallback((fromPos: Point2D | null | undefined, toPos: Point2D | null | undefined) => {
    if ((level.id === 'shipwreck' || level.id === 'shipwreck_v2') && isTransformedRef.current) return;
    const splashPt = getWaterlineSplashPoint(level, fromPos, toPos);
    if (splashPt) {
      triggerWaterSplash(splashPt.x, splashPt.y, 'normal');
    }
  }, [level, triggerWaterSplash]);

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
    setIsMultiWaypointWalk(waypoints.length > 1);
    if (level.id === 'ninja_garden') setIsNinjaHeroWalking(true);
    const gardenDurations = level.id === 'ninja_garden'
      ? computeGardenWaypointDurations(startPos, waypoints, GARDEN_SCREENS)
      : null;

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
        const stepRate = level.id === 'shipwreck_v2' ? 15 : (useIsotropic ? 14 : 35);
        const minStepMs = level.id === 'shipwreck_v2' ? 180 : (useIsotropic ? 180 : 250);
        const maxStepMs = level.id === 'shipwreck_v2' ? 720 : 800;
        const baseDuration = gardenDurations
          ? gardenDurations[idx]
          : Math.min(maxStepMs, Math.max(minStepMs, Math.round(dist * stepRate)));
        const duration = getDivingMoveDurationMs(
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
            if (onArriveSync) onArriveSync();
            resolve(true);
          }
        }, duration);
      };

      runStep(0);
    });
  }, [level, useIsotropic, maybeTriggerWaterSplash, scheduleTimeout]);

  /**
   * Non-blocking stair-respecting waypoint stepper for interactive Ninja Garden props
   * (Tōrō lanterns, critters, gong, stealth catches, portal sockets) so multiple rapid
   * interactions can smoothly re-route from the current step without locking UI.
   */
  const walkNinjaGardenNonBlocking = useCallback((
    startPos: Point2D,
    targetPos: Point2D,
    zone = 1,
    onArrive?: (arrivedPt: Point2D) => void
  ) => {
    // Never stand inside a statue/lantern blocker: retarget to the nearest standable spot.
    const standPt = isGardenStandable(targetPos, GARDEN_SCREENS)
      ? targetPos
      : (findNearestGardenStandPoint(targetPos, GARDEN_SCREENS, startPos) ?? targetPos);
    const nav = navigateTo(standPt.x, standPt.y, zone, 3, false);
    const distToStand = Math.hypot(standPt.x - startPos.x, (standPt.y - startPos.y) * GARDEN_SCREENS);
    if (nav.length === 0) {
      if (distToStand <= 4.5) {
        onArrive?.(startPos);
      }
      // No safe route: stay put rather than teleporting into a blocker.
      return { x: startPos.x, y: startPos.y, depth: 3, zone };
    }
    const waypoints: Waypoint[] = nav;
    const finalPt = waypoints[waypoints.length - 1];
    const distToFinal = Math.hypot(finalPt.x - startPos.x, (finalPt.y - startPos.y) * GARDEN_SCREENS);
    const activeWalk = ninjaWalkTargetRef.current;
    if (distToFinal <= 3.0) {
      const remainingMs =
        activeWalk &&
        activeWalk.sessionId === walkSessionRef.current &&
        Math.hypot(activeWalk.pt.x - finalPt.x, (activeWalk.pt.y - finalPt.y) * GARDEN_SCREENS) <= 3.5
          ? activeWalk.arrivalAt - Date.now()
          : 0;
      if (remainingMs > 40) {
        const sid = activeWalk!.sessionId;
        scheduleTimeout(() => {
          if (walkSessionRef.current === sid) {
            onArrive?.(finalPt);
          }
        }, remainingMs);
        return activeWalk!.pt;
      }
      walkSessionRef.current += 1;
      ninjaWalkTargetRef.current = null;
      setIsMidMultiWaypoint(false);
      setIsMultiWaypointWalk(false);
      // The walk this one replaces will never report its arrival.
      setIsNinjaHeroWalking(false);
      onArrive?.(startPos);
      return { x: startPos.x, y: startPos.y, depth: 3, zone };
    }
    const durations = computeGardenWaypointDurations(startPos, waypoints, GARDEN_SCREENS);
    const totalDuration = durations.reduce((sum, d) => sum + (d || 360), 0);
    const sessionId = ++walkSessionRef.current;
    ninjaWalkTargetRef.current = { pt: finalPt, arrivalAt: Date.now() + totalDuration, sessionId };
    setIsMultiWaypointWalk(waypoints.length > 1);
    setIsNinjaHeroWalking(true);

    const advance = (idx: number) => {
      if (walkSessionRef.current !== sessionId || idx >= waypoints.length) return;
      const dur = durations[idx] || 360;
      const hasMore = idx + 1 < waypoints.length;
      if (waypoints.length > 1) {
        setIsMidMultiWaypoint(hasMore);
      } else {
        setIsMidMultiWaypoint(false);
      }
      setMoveDurationMs(dur);
      setPathHistory(prev => [...prev, waypoints[idx]]);
      if (hasMore) {
        scheduleTimeout(() => advance(idx + 1), dur);
      } else {
        scheduleTimeout(() => {
          if (walkSessionRef.current === sessionId) {
            ninjaWalkTargetRef.current = null;
            setIsMidMultiWaypoint(false);
            setIsMultiWaypointWalk(false);
            setIsNinjaHeroWalking(false);
            onArrive?.(waypoints[waypoints.length - 1]);
          }
        }, dur);
      }
    };
    advance(0);
    return finalPt;
  }, [navigateTo, scheduleTimeout]);

  const revertMermanOnSurface = useCallback(() => {
    if (level.id !== 'underwater') return;
    airRef.current = maxAir;
    setAir(maxAir);
    if (SURFACING_REVERTS_MERMAN && isTransformedRef.current) {
      isTransformedRef.current = false;
      setIsTransformed(false);
      setIsMagicAnimating(true);
      scheduleTimeout(() => setIsMagicAnimating(false), 800);
    }
  }, [level.id, maxAir, scheduleTimeout]);

  const handlePostActionAir = useCallback((
    finalY: number,
    isVentAction = false,
    options?: { nextInventory?: string[]; wasFullBeforeMove?: boolean; preMoveItemCount?: number; dropPos?: Point2D }
  ) => {
    if (!isDivingLevel(level)) return;
    const effectiveInv = options?.nextInventory ?? inventoryRef.current;

    const checkX = options?.dropPos?.x ?? effectiveCampPos.x;
    const isAtRefill = isAtAirRefillZone(level, { x: checkX, y: finalY }, effectiveCampPos);

    if (isAtRefill || isVentAction) {
      if (isAtRefill && !isVentAction) {
        revertMermanOnSurface();
      }
      airRef.current = maxAir;
      setAir(maxAir);
      return;
    }
    if (isTransformedRef.current) return;

    const airCost = getDivingAirCost(level, effectiveInv, isTransformedRef.current, options?.wasFullBeforeMove, options?.preMoveItemCount);
    const nextAir = Math.max(0, airRef.current - airCost);

    if (nextAir <= 0) {
      airRef.current = 0;
      setAir(0);
      const fallbackPos = stateRefs.current.pathHistory[stateRefs.current.pathHistory.length - 1] || level.campPos;
      const dropPos = options?.dropPos || { x: fallbackPos.x, y: fallbackPos.y };
      const lostAtSea = (level.id === 'shipwreck' || level.id === 'shipwreck_v2') && resolveShipwreckDrowningTarget(dropPos, level.id).mode === 'lost_at_sea';
      triggerAirLossBubbles(dropPos.x, dropPos.y, true, 18);
      setAlertEntityId('out_of_air');
      scheduleTimeout(() => {
        setOutOfAirModal({
          items: [...effectiveInv],
          dropPos,
          lostAtSea
        });
      }, DROWNING_ALERT_DELAY_MS);
    } else {
      airRef.current = nextAir;
      setAir(nextAir);
    }
  }, [level, effectiveCampPos, maxAir, revertMermanOnSurface, scheduleTimeout, triggerAirLossBubbles]);

  const startDolphinDive = useCallback(() => {
    setAttachedEntityId('dolphin_1');
    setIsAnimatingLoot(true);
    setDolphinState('diving');
    dolphinAnimRef.current = {
      startTime: performance.now(),
      startY: dolphinYPosRef.current,
      targetY: 58,
      duration: 1500,
      isDiving: true,
      attachPlayer: true
    };
  }, []);

  const startDolphinReturn = useCallback((attachPlayer = false) => {
    if (attachPlayer) {
      setAttachedEntityId('dolphin_1');
      setIsAnimatingLoot(true);
    }
    setDolphinState('rising');
    dolphinAnimRef.current = {
      startTime: performance.now(),
      startY: dolphinYPosRef.current,
      targetY: 22,
      duration: 1400,
      isDiving: false,
      attachPlayer
    };
  }, []);

  useEffect(() => {
    if (level.id !== 'underwater') return;
    if (dolphinState !== 'diving' && dolphinState !== 'rising') return;

    let frameId = 0;
    let lastRenderTime = 0;
    const update = () => {
      const anim = dolphinAnimRef.current;
      const state = dolphinStateRef.current;

      if (state === 'diving' || state === 'rising') {
        const now = performance.now();
        const elapsed = now - anim.startTime;
        const progress = Math.min(1, Math.max(0, elapsed / anim.duration));
        const shouldUpdate = now - lastRenderTime >= 40 || progress >= 1;
        if (shouldUpdate) {
          lastRenderTime = now;
          const ease = progress < 0.5
            ? 4 * progress * progress * progress
            : 1 - Math.pow(-2 * progress + 2, 3) / 2;
          const currentY = anim.startY + (anim.targetY - anim.startY) * ease;
          setDolphinYPos(currentY);
        }

        if (progress >= 1) {
          if (state === 'diving') {
            setDolphinState('idle_deep');
            setAttachedEntityId(null);
            setIsAnimatingLoot(false);
            setPathHistory(prev => [...prev, { x: 50, y: 58, zone: 2 }]);
          } else if (state === 'rising') {
            setDolphinState('idle_surface');
            if (anim.attachPlayer) {
              setAttachedEntityId(null);
              setIsAnimatingLoot(false);
              setPathHistory(prev => [...prev, { x: 50, y: 20, zone: 1 }]);
              handlePostActionAir(20);
            }
          }
          return;
        }
        frameId = requestAnimationFrame(update);
      }
    };
    frameId = requestAnimationFrame(update);
    return () => cancelAnimationFrame(frameId);
  }, [level.id, dolphinState, handlePostActionAir]);

  useEffect(() => {
    if (!level.mechanics.hasSchoolsOfFish) return;
    const timeoutIds: Array<ReturnType<typeof setTimeout>> = [];
    let sw2LastActiveAt = 0;
    let sw2LaneIndex = 0;
    const spawnFish = (
      tierOverride?: 'fish' | 'gold_fish' | 'blowfish',
      customY?: number,
      forceRight?: boolean,
      isInitial = false
    ) => {
      if (isDemoRef.current || isVicRef.current) return;
      const now = Date.now();
      const isSw2 = level.id === 'shipwreck_v2';
      if (isSw2) {
        const activeSw2 = schoolsOfFishRef.current.filter(f => !isSchoolFishExpired(f, now));
        if (activeSw2.length >= 1) {
          sw2LastActiveAt = now;
          return;
        }
        if (!isInitial && sw2LastActiveAt > 0 && now - sw2LastActiveAt < 6500) {
          return;
        }
      }
      const id = `fish_${fishUidRef.current++}`;
      let type: 'fish' | 'gold_fish' | 'blowfish' = tierOverride || (isSw2 ? 'blowfish' : 'fish');
      if (!tierOverride && level.id === 'underwater') {
        const roll = Math.random();
        type = roll < 0.48 ? 'fish' : roll < 0.80 ? 'gold_fish' : 'blowfish';
      }

      let yPos: number;
      let speed: number;
      let isRight: boolean;
      let startX: number;
      let endX: number;
      let turnaroundX: number | undefined;
      let startY: number | undefined;
      let endY: number | undefined;

      if (isSw2) {
        type = 'blowfish';
        const lane = sw2LaneIndex++ % 2;
        isRight = true;
        // Spawn strictly offscreen left (-30), swim smoothly into left trench channel (x = 62), turn around, and exit offscreen left (-30)
        startX = -30;
        endX = -30;
        turnaroundX = 62;
        startY = lane === 0 ? 220 : 285;
        endY = lane === 0 ? 305 : 360;
        yPos = startY;
        speed = 20 + Math.random() * 4;
        sw2LastActiveAt = now;
      } else {
        yPos =
          customY !== undefined
            ? customY
            : type === 'fish'
              ? 18 + Math.random() * 16
              : type === 'gold_fish'
                ? 30 + Math.random() * 22
                : Math.random() < 0.65
                  ? 76 + Math.random() * 19
                  : 54 + Math.random() * 22;
        speed =
          type === 'fish'
            ? 10 + Math.random() * 5
            : type === 'gold_fish'
              ? 9 + Math.random() * 3
              : 11 + Math.random() * 3;
        isRight = forceRight !== undefined ? forceRight : Math.random() > 0.5;
        startX = type === 'blowfish'
          ? (isRight ? -26 : 126)
          : (isRight ? -12 : 112);
        endX = type === 'blowfish'
          ? (isRight ? 128 : -28)
          : (isRight ? 115 : -15);
      }

      const fishObj: SchoolFishState = {
        id,
        type,
        y: yPos,
        depth: 3,
        isRight,
        speed,
        spawnTime: now,
        startX,
        endX,
        ...(turnaroundX !== undefined ? { turnaroundX } : {}),
        ...(startY !== undefined ? { startY } : {}),
        ...(endY !== undefined ? { endY } : {}),
        isSpooked: false,
        spookCount: 0
      };
      setSchoolsOfFish(prev => {
        const activePrev = prev.filter(f => !isSchoolFishExpired(f, now));
        const keptPrev = isSw2 ? [] : activePrev.slice(-11);
        const next = [...keptPrev, fishObj];
        schoolsOfFishRef.current = next;
        return next;
      });
      const tId = setTimeout(() => {
        delete fishCleanupTimersRef.current[String(id)];
        if (isSw2) sw2LastActiveAt = Date.now();
        setSchoolsOfFish(prev => {
          const next = prev.filter(f => f.id !== id);
          schoolsOfFishRef.current = next;
          return next;
        });
      }, Math.round(speed * 1000) + 400);
      fishCleanupTimersRef.current[String(id)] = tId;
      timeoutIds.push(tId);
    };
    if (level.id === 'underwater') {
      spawnFish('fish');
      spawnFish('fish');
      spawnFish('gold_fish');
      spawnFish('blowfish', 62);
      spawnFish('blowfish', 88);
    } else if (level.id === 'shipwreck_v2') {
      Object.values(fishCleanupTimersRef.current).forEach(clearTimeout);
      fishCleanupTimersRef.current = {};
      schoolsOfFishRef.current = [];
      setSchoolsOfFish([]);
      spawnFish('blowfish', undefined, true, true);
    }
    const intervalId = setInterval(() => {
      spawnFish();
    }, FISH_SPAWN_INTERVAL_MS);
    return () => {
      clearInterval(intervalId);
      timeoutIds.forEach(clearTimeout);
      Object.values(fishCleanupTimersRef.current).forEach(clearTimeout);
      fishCleanupTimersRef.current = {};
      if (level.id === 'shipwreck_v2') {
        schoolsOfFishRef.current = [];
        setSchoolsOfFish([]);
      }
    };
  }, [level.mechanics.hasSchoolsOfFish, level.id]);

  const hasActiveLanternfish =
    Boolean(level.mechanics.hasMurkyWater) &&
    schoolsOfFish.some((f) => f.type === 'blowfish');

  useEffect(() => {
    if (!hasActiveLanternfish) {
      wildLightSourcesRef.current = [];
      setWildLightSources((prev) => (prev.length === 0 ? prev : []));
      return;
    }
    const isSw2 = level.id === 'shipwreck_v2';
    const syncIntervalMs = isSw2 ? 220 : LANTERNFISH_LIGHT_SYNC_MS;
    const moveThreshold = isSw2 ? 1.8 : 0.6;
    const updateLights = () => {
      const now = Date.now();
      const activeFish = schoolsOfFishRef.current.filter((f) => !isSchoolFishExpired(f, now));
      if (activeFish.length !== schoolsOfFishRef.current.length) {
        schoolsOfFishRef.current = activeFish;
        setSchoolsOfFish(activeFish);
      }
      const nextRaw = activeFish
        .filter((f) => f.type === 'blowfish')
        .map((f) => getSchoolFishPosition(f, now));
      const next = isSw2 ? nextRaw.filter((p) => p.x >= -14) : nextRaw;
      wildLightSourcesRef.current = next;
      setWildLightSources((prev) => {
        if (prev.length !== next.length) return next;
        // Only Shipwreck v2 draws these lights; elsewhere they only decide which entities murky water hides.
        const unchanged = isSw2
          ? prev.every((p, idx) => Math.hypot(p.x - next[idx].x, p.y - next[idx].y) < moveThreshold)
          : getWildLitEntityKey(level, puzzleEntitiesRef.current, prev) ===
            getWildLitEntityKey(level, puzzleEntitiesRef.current, next);
        return unchanged ? prev : next;
      });
    };
    updateLights();
    const timer = setInterval(updateLights, syncIntervalMs);
    return () => clearInterval(timer);
  }, [hasActiveLanternfish, level.id]);

  useEffect(() => {
    if (level.id !== 'underwater' || !puzzle) return;
    const timeoutIds: Array<ReturnType<typeof setTimeout>> = [];
    const requiredBoatItems = (
      Array.isArray(puzzle.boatOfferedItems) && puzzle.boatOfferedItems.length > 0
        ? puzzle.boatOfferedItems
        : [puzzle.boatOfferedItem || 'comb']
    );
    const safePool = Array.isArray(puzzle.safeBoatItems) && puzzle.safeBoatItems.length > 0
      ? puzzle.safeBoatItems.filter(id => !requiredBoatItems.includes(id))
      : [];
    const boatTradeMap = puzzle.boatTradeMap || {};
    const requiredBag = createShuffleBag(requiredBoatItems);
    const junkBag = safePool.length > 0 ? createShuffleBag(safePool) : null;
    const cycleLen = requiredBoatItems.length + (junkBag ? 1 : 0);
    let boatSpawnCount = 0;

    const spawnBoat = () => {
      if (isDemoRef.current || isVicRef.current) return;
      const spawnTime = Date.now();
      const id = spawnTime + Math.random();
      const posInCycle = boatSpawnCount % cycleLen;
      const isPrimary = !junkBag || posInCycle < requiredBoatItems.length;
      boatSpawnCount++;
      let offeredItem: string;
      if (isPrimary) {
        const activeEntities = puzzle.puzzleEntities.filter(e => !stateRefs.current.defeated.includes(e.id));
        const invCounts: Record<string, number> = {};
        stateRefs.current.inventory.forEach(itemId => {
          invCounts[itemId] = (invCounts[itemId] || 0) + 1;
        });
        const neededCounts: Record<string, number> = {};
        activeEntities.forEach(ent => {
          (ent.requires || []).forEach(reqId => {
            neededCounts[reqId] = (neededCounts[reqId] || 0) + 1;
          });
        });
        const stillNeeded = requiredBoatItems.filter(itemId => (neededCounts[itemId] || 0) > (invCounts[itemId] || 0));
        if (stillNeeded.length > 0 && stillNeeded.length < requiredBoatItems.length) {
          offeredItem = stillNeeded[boatSpawnCount % stillNeeded.length];
        } else {
          offeredItem = requiredBag.next();
        }
      } else {
        offeredItem = junkBag!.next();
      }
      const reqItem = boatTradeMap[offeredItem] || getBoatReqFishForTrinket(offeredItem);
      const isRight = boatSpawnCount % 2 === 1;
      const lane: 'far' | 'near' = isRight ? 'near' : 'far';
      setRoamingBoats(prev => [...prev.slice(-3), { id, spawnTime, offeredItem, reqItem, lane, x: isRight ? -20 : 120, isRight }]);
      const tId = setTimeout(() => { setRoamingBoats(prev => prev.filter(b => b.id !== id)); }, 20000);
      timeoutIds.push(tId);
    };
    const initialBoatTimer = setTimeout(spawnBoat, 400);
    timeoutIds.push(initialBoatTimer);
    const intervalId = setInterval(spawnBoat, BOAT_SPAWN_INTERVAL_MS);
    return () => { clearInterval(intervalId); timeoutIds.forEach(clearTimeout); };
  }, [level.id, puzzle]);

  const isClamEntity = (ent: Pick<PuzzleEntity, 'id'>) =>
    Boolean(ent.id?.startsWith('clam') || ent.id?.startsWith('giant_clam'));

  useEffect(() => {
    if (!puzzle || isDemonstrating || isAnimatingLoot) return;
    const currentPos = pathHistory[pathHistory.length - 1];
    const screensY = level.mechanics.useIsotropicCoords ? 1 : (puzzle?.geometry?.screens || level.mechanics.screens || 1);
    const screensX = level.mechanics.useIsotropicCoords ? 1 : (level.mechanics.screensX || 1);
    const diggersToBury = puzzle.puzzleEntities.filter(ent => {
      if (isClamEntity(ent)) return false;
      const isDigger = level.specialEntityTemplate && ent.id?.startsWith(level.specialEntityTemplate) && !ent.isGoal;
      const isVisibleToPlayer = level.mechanics.darknessType !== 'radial' || (visibleEntitiesSet && visibleEntitiesSet.has(ent.id));
      const isNearOnScreen = level.mechanics.darknessType === 'radial'
        ? true
        : (!currentPos || (Math.abs(currentPos.y - ent.y) * screensY <= 45 && Math.hypot((currentPos.x - ent.x) * screensX, (currentPos.y - ent.y) * screensY) <= 62));
      const isZoneAccessible = level.mechanics.hasTransformation
        ? (ent.zone <= 2 || (isTransformed && currentPos && currentPos.y >= 70))
        : unlockedZones.includes(ent.zone);
      return isDigger && isVisibleToPlayer && isNearOnScreen && isZoneAccessible && pathHistory.length > 1 && !buriedEntities.includes(ent.id) && !animatingEntities.includes(ent.id) && !defeated.includes(ent.id);
    });

    diggersToBury.forEach(ent => {
      if (!activeDigTimers.current[ent.id]) {
        activeDigTimers.current[ent.id] = setTimeout(() => {
          setAnimatingEntities(prev => [...prev, ent.id]);
          activeDigTimers.current[`${ent.id}_anim`] = setTimeout(() => {
            setAnimatingEntities(prev => prev.filter(id => id !== ent.id));
            setBuriedEntities(prev => [...new Set([...prev, ent.id])]);
            delete activeDigTimers.current[ent.id];
            delete activeDigTimers.current[`${ent.id}_anim`];
          }, DIGGER_BURY_ANIM_MS);
        }, DIGGER_BURY_DELAY_MS);
      }
    });
  }, [pathHistory, unlockedZones, puzzle, isDemonstrating, isAnimatingLoot, buriedEntities, animatingEntities, defeated, level, visibleEntitiesSet]);

  const saveHistory = useCallback((pathHistoryOverride?: PathHistoryPoint[]) => {
    setHistoryStack(prev => [...prev, {
      inventory: [...stateRefs.current.inventory],
      defeated: [...stateRefs.current.defeated],
      pathHistory: [...(pathHistoryOverride ?? stateRefs.current.pathHistory)],
      envItemState: stateRefs.current.envItemState,
      unlockedZones: [...stateRefs.current.unlockedZones],
      campItems: [...stateRefs.current.campItems],
      buriedEntities: [...stateRefs.current.buriedEntities],
      litBraziers: [...stateRefs.current.litBraziers],
      exploredPolygons: [...stateRefs.current.exploredPolygons],
      exploredEntityIds: [...stateRefs.current.exploredEntityIds],
      exploredBrazierIds: [...stateRefs.current.exploredBrazierIds],
      air: stateRefs.current.air,
      isTransformed: stateRefs.current.isTransformed,
      hasUnlockedMerman: stateRefs.current.hasUnlockedMerman,
      hasDeepTreasure: stateRefs.current.hasDeepTreasure,
      inkFogEntities: new Set(stateRefs.current.inkFogEntities),
      dolphinState: dolphinStateRef.current,
      dolphinYPos: dolphinYPosRef.current,
      ninjaAdaptationMoves: ninjaAdaptRef.current,
      ninjaHidingSlots: { ...ninjaSlotsRef.current },
      ninjaFoundIds: [...ninjaFoundRef.current],
      ninjaPortalPlaced: { ...ninjaPortalPlacedRef.current },
      ninjaPortalOrientations: { ...ninjaPortalOrientationsRef.current },
      ninjaCritters: ninjaCrittersRef.current.map(c => ({ id: c.id, kind: c.kind, perchId: c.perchId }))
    }]);
  }, []);

  const handleUndo = () => {
    if (historyStack.length === 0 || isDemonstrating || isAnimatingLoot || Boolean(outOfAirModal) || Boolean(fishingCatch)) return;
    clearManagedTimeouts();
    setClickIndicator(null);
    setOutOfAirModal(null);
    setWitchCameoPhase('idle');
    setHeroEnteredShip(false);
    setRiverRaftCutsceneStage('idle');
    setWaterfallOutcome(null);
    setDrowningFloatPos(null);
    setFishingCatch(null);
    setRustlingKelpId(null);
    setAlertEntityId(null);
    setAlertReason(null);
    setIsInventoryFullAlert(false);
    setFishReachCue(null);
    // Their end timers were just cancelled; left set, a restored rock would stay drawn mid-break.
    setBreakingRockIds({});
    setCrackingRockIds({});
    setBreakingRockSegment({});
    setOpeningCrateIds({});
    setBridgingChasmIds({});
    setIsMagicAnimating(false);
    const prevState = historyStack[historyStack.length - 1];
    inventoryRef.current = prevState.inventory;
    const restoredAir = prevState.air ?? maxAir;
    airRef.current = restoredAir;
    const restoredTransformed = prevState.isTransformed ?? defaultTransformed;
    const restoredUnlocked = Boolean(prevState.hasUnlockedMerman || restoredTransformed);
    isTransformedRef.current = restoredTransformed;
    hasUnlockedMermanRef.current = restoredUnlocked;
    setInventory(prevState.inventory); setDefeated(prevState.defeated); setPathHistory(prevState.pathHistory);
    setEnvItemState(prevState.envItemState);
    setUnlockedZones(prevState.unlockedZones); setCampItems(prevState.campItems || []);
    setBuriedEntities(prevState.buriedEntities || []); setLitBraziers(prevState.litBraziers || []);
    lastExploredSampleRef.current = null;
    exploredSampleAnchorsRef.current = [];
    needsExploredSeedFromSaveRef.current = false;
    setExploredPolygons(prevState.exploredPolygons || []);
    setExploredEntityIds(prevState.exploredEntityIds || []);
    setExploredBrazierIds(prevState.exploredBrazierIds || []);
    setAir(restoredAir);
    setIsTransformed(restoredTransformed);
    setHasUnlockedMerman(restoredUnlocked);
    setHasDeepTreasure(prevState.hasDeepTreasure || false);
    setInkFogEntities(new Set(prevState.inkFogEntities || []));
    if (prevState.dolphinState) {
      setDolphinState(prevState.dolphinState);
      setDolphinYPos(prevState.dolphinYPos ?? (prevState.dolphinState === 'idle_deep' ? 58 : 22));
    }
    if (level.id === 'ninja_garden') {
      if (prevState.ninjaAdaptationMoves !== undefined) setNinjaAdaptationMoves(prevState.ninjaAdaptationMoves);
      if (prevState.ninjaHidingSlots) setNinjaHidingSlots(prevState.ninjaHidingSlots);
      if (prevState.ninjaFoundIds) setNinjaFoundIds(prevState.ninjaFoundIds);
      if (prevState.ninjaPortalPlaced) setNinjaPortalPlaced(prevState.ninjaPortalPlaced as Record<number, string>);
      setNinjaPortalOrientations((prevState.ninjaPortalOrientations || {}) as Record<number, PortalStoneOrientation>);
      if (prevState.ninjaCritters) setNinjaCritters(prevState.ninjaCritters);
      resetNinjaTransientState();
    }
    setHistoryStack(prev => prev.slice(0, -1)); setSelectedItemTypes([]); setSelectedEntityId(null); setSelectedRockSegment(null);
    const prevPos = prevState.pathHistory?.[prevState.pathHistory.length - 1];
    if (!isHeroAtCamp(level, prevPos, effectiveCampPos, yScale)) {
      setIsCampChestOpen(false);
    }
    setFlyingItem(null); setTempPlayerPos(null); setIsVictorious(false); setShowTrophy(false); setShowVictoryMsg(false); setAnimatingEntities([]);
    massLootBurstIdRef.current += 1;
    setMassFlyingTreasures([]);
    setShipwreckChestClicks(0);
    setIsChestShaking(false);
  };

  const resetGameState = () => {
    if (!puzzle) return;
    clearManagedTimeouts();
    setClickIndicator(null);
    setOutOfAirModal(null);
    setIsCampChestOpen(false);
    setWitchCameoPhase('idle');
    setHeroEnteredShip(false);
    setRiverRaftCutsceneStage('idle');
    setWaterfallRaftSailing(false);
    setWaterfallRapidsActive(level.id === 'waterfall_cove');
    setWaterfallOutcome(null);
    setDrowningFloatPos(null);
    setFishingCatch(null);
    setRustlingKelpId(null);
    kelpCooldownsRef.current = {};
    inventoryRef.current = puzzle.startItems || [];
    isTransformedRef.current = defaultTransformed;
    hasUnlockedMermanRef.current = false;
    setInventory(puzzle.startItems || []);
    setPathHistory([{ ...effectiveCampPos, zone: 1 }]);
    setBreakingRockIds({});
    setCrackingRockIds({});
    setBreakingRockSegment({});
    setOpeningCrateIds({});
    setBridgingChasmIds({});
    setDolphinState('idle_surface');
    setDolphinYPos(22);
    dolphinAnimRef.current = { startTime: 0, startY: 22, targetY: 22, duration: 0, isDiving: false, attachPlayer: false };
    setUnlockedZones([1]);
    airRef.current = maxAir;
    setAir(maxAir);
    setDefeated([]);
    setLitBraziers(level.id === 'ninja_garden' ? [...DEFAULT_LIT_BRAZIERS] : []);
    lastExploredSampleRef.current = null;
    exploredSampleAnchorsRef.current = [];
    needsExploredSeedFromSaveRef.current = false;
    setExploredPolygons([]);
    setExploredEntityIds([]);
    setExploredBrazierIds([]);
    setSelectedItemTypes([]);
    setSelectedEntityId(null);
    setSelectedRockSegment(null);
    setHistoryStack([]);
    setIsVictorious(false);
    setShowTrophy(false);
    setShowVictoryMsg(false);
    setIsDemonstrating(false);
    setIsAnimatingLoot(false);
    setShipwreckChestClicks(0);
    setIsChestShaking(false);
    setIsSwimmingToSurface(false);
    setIsRefillingAir(false);
    setFishReachCue(null);
    setAlertEntityId(null);
    setAlertReason(null);
    setIsInventoryFullAlert(false);
    setFishReachCue(null);
    setFlyingItem(null);
    setTempPlayerPos(null);
    setEnvItemState('active');
    setSchoolsOfFish([]);
    setAnimatingEntities([]);
    setCampItems([]);
    setBuriedEntities([]);
    setMassFlyingTreasures([]);
    setIsTransformed(defaultTransformed);
    setHasUnlockedMerman(false);
    setHasDeepTreasure(false);
    hasTransformedOnceRef.current = defaultTransformed;
    setInkFogEntities(new Set());
    setRoamingBoats([]);
    setAttachedEntityId(null);
    setWitchCameoPhase('idle');
    setHeroEnteredShip(false);
    setRiverRaftCutsceneStage('idle');
    setIsMagicAnimating(false);
    setHeroBubbleBursts([]);
    if (level.id === 'ninja_garden') {
      const initSlots: Record<string, string> = {};
      puzzle.puzzleEntities.forEach(e => {
        if (e.id.startsWith('ninja_') && typeof e.hidingSpotId === 'string') {
          initSlots[e.id] = e.hidingSpotId;
        }
      });
      setNinjaHidingSlots(initSlots);
      setNinjaFoundIds([]);
      setNinjaPortalPlaced({});
      setNinjaPortalOrientations({});
      setNinjaCritters(createInitialCritters(resolvedNinjaGardenSettings.critterCount, puzzle.seed || 'ng'));
      setNinjaAdaptationMoves(0);
      resetNinjaTransientState();
    }
  };

  const inventoryAlertNonceRef = useRef(0);
  const triggerInventoryFullAlert = useCallback((targetId: string | number) => {
    const nonce = ++inventoryAlertNonceRef.current;
    setAlertEntityId(targetId);
    setAlertReason('inventory_full');
    setIsInventoryFullAlert(true);
    scheduleTimeout(() => {
      if (inventoryAlertNonceRef.current !== nonce) return;
      clearAlertIfStill(targetId);
      setAlertReason(prev => (prev === 'inventory_full' ? null : prev));
      setIsInventoryFullAlert(false);
    }, 1800);
  }, [scheduleTimeout, clearAlertIfStill]);

  const triggerSqueezeFeedback = useCallback((rockId: string, nudgePt: Point2D, rockZone: number) => {
    setAlertEntityId(rockId);
    setAlertReason('squeeze');
    setMoveDurationMs(140);
    setTempPlayerPos({ x: nudgePt.x, y: nudgePt.y, depth: 3, zone: rockZone });
    scheduleTimeout(() => {
      setMoveDurationMs(170);
      setTempPlayerPos(null);
    }, 150);
    scheduleTimeout(() => {
      setAlertEntityId(prev => (prev === rockId ? null : prev));
      setAlertReason(prev => (prev === 'squeeze' ? null : prev));
    }, 1050);
  }, [scheduleTimeout]);

  const getGameStatePayload = useCallback((compact = false) => {
    if (!puzzle) return null;
    return createSavePayload({
      levelId: level.id,
      targetSteps,
      numDiggers,
      puzzle,
      seed: puzzle?.seed ?? savedState?.seed ?? null,
      settings: level.id === 'deep_cave'
        ? (puzzle?.settings || resolvedDeepCaveSettings)
        : level.id === 'underground'
          ? (puzzle?.settings || resolvedUndergroundSettings)
          : (puzzle?.settings || null),
      generatorVersion: puzzle?.generatorVersion ?? savedState?.generatorVersion ?? null,
      compact,
      inventory,
      unlockedZones,
      defeated,
      pathHistory,
      historyStack,
      campItems,
      buriedEntities,
      litBraziers,
      ninjaFoundIds: ninjaFoundRef.current,
      ninjaPortalPlaced: ninjaPortalPlacedRef.current,
      ninjaPortalOrientations: ninjaPortalOrientationsRef.current,
      ninjaAdaptationMoves: ninjaAdaptRef.current,
      exploredPolygons,
      exploredEntityIds,
      exploredBrazierIds,
      air,
      isTransformed,
      hasUnlockedMerman,
      hasDeepTreasure,
      envItemState,
      envItemCaughtPos,
      dolphinState,
      dolphinYPos,
      lightingSettings,
      debugMode,
      inkFogEntities,
      gameMode,
      campaignNodeId,
      campaignDifficulty
    });
  }, [
    level.id, targetSteps, numDiggers, puzzle, inventory, unlockedZones, defeated,
    pathHistory, historyStack, campItems, buriedEntities, litBraziers,
    exploredPolygons, exploredEntityIds, exploredBrazierIds, air, isTransformed,
    hasUnlockedMerman, hasDeepTreasure, envItemState, envItemCaughtPos, dolphinState, dolphinYPos,
    lightingSettings, debugMode, inkFogEntities, gameMode, campaignNodeId, campaignDifficulty
  ]);

  // Auto-save whenever game state updates (deferred during active multi-waypoint movement)
  useEffect(() => {
    if (!puzzle || isVictorious || isDemonstrating || generationFailed || isAnimatingLoot) return;
    const hasProgress = Boolean(
      savedState ||
      historyStack.length > 0 ||
      pathHistory.length > 1 ||
      defeated.length > 0 ||
      campItems.length > 0 ||
      buriedEntities.length > 0 ||
      (level.id === 'ninja_garden'
        ? litBraziers.length !== DEFAULT_LIT_BRAZIERS.length || litBraziers.some(id => !DEFAULT_LIT_BRAZIERS.includes(id))
        : litBraziers.length > 0) ||
      air < maxAir ||
      isTransformed !== defaultTransformed ||
      hasUnlockedMerman ||
      hasDeepTreasure ||
      envItemState !== 'active' ||
      dolphinState !== 'idle_surface' ||
      Object.keys(ninjaPortalPlaced).length > 0 ||
      Object.keys(ninjaPortalOrientations).length > 0 ||
      ninjaFoundIds.length > 0 ||
      (puzzle && JSON.stringify(inventory) !== JSON.stringify(puzzle.startItems))
    );
    if (!hasProgress) return;

    const payload = getGameStatePayload(level.id === 'deep_cave');
    if (payload) {
      saveToAutoSave(payload);
    }
  }, [
    level.id, puzzle, inventory, unlockedZones, defeated, pathHistory, historyStack,
    campItems, buriedEntities, litBraziers, ninjaFoundIds, ninjaPortalPlaced, ninjaPortalOrientations, air, isTransformed, hasUnlockedMerman, hasDeepTreasure,
    envItemState, dolphinState, dolphinYPos, lightingSettings, debugMode,
    isVictorious, isDemonstrating, isAnimatingLoot, generationFailed, getGameStatePayload,
    savedState
  ]);

  // Clear auto-save when quest is successfully completed
  useEffect(() => {
    if (isVictorious) {
      clearAutoSave();
    }
  }, [isVictorious]);

  const handleExportStateString = useCallback(() => {
    const payload = getGameStatePayload(false);
    return payload ? exportStateToString(payload) : '';
  }, [getGameStatePayload]);

  const handleImportStateString = useCallback((jsonString: string): ImportStateResult => {
    const res = importStateFromString(jsonString, LEVEL_DICTIONARY);
    if (!res.success) {
      if (res.versionMismatch) {
        return {
          ...res,
          error: dict.saveVersionMismatch || res.error
        };
      }
      return res;
    }
    if (onLoadState && res.state) {
      onLoadState(res.state);
    }
    return { success: true };
  }, [onLoadState, dict.saveVersionMismatch]);

  const handleReplay = () => {
    if (gameMode === 'campaign' && onCampaignRestart && campaignDifficulty && campaignDifficulty !== 'easy') {
      demoRef.current = false;
      setIsMenuOpen(false);
      onCampaignRestart();
      return;
    }
    demoRef.current = false;
    resetGameState();
    setIsMenuOpen(false);
  };

  const handleShowSolution = async () => {
    if (!puzzle || !puzzle.solution || demoRef.current || isAnimatingLoot) return;
    resetGameState();
    setWaterfallRapidsActive(false);
    setIsDemonstrating(true);
    demoRef.current = true;
    setIsMenuOpen(false);

    let currentInv = [...(puzzle.startItems || [])];
    let currentCampItems: CampItemState[] = [];
    const currentDefeated: string[] = [];
    const currentPath: PathHistoryPoint[] = [{ ...effectiveCampPos, zone: 1 }];
    let currentZoneSim = 1;
    const unlockedZonesSim = new Set<number>([1]);
    let transformedSim = defaultTransformed;
    let hasTreasureSim = false;

    const getSimSegs = () => (
      useIsotropic && puzzle.geometry
        ? (level.getObstacleSegments
            ? level.getObstacleSegments(
                puzzle.puzzleEntities,
                Array.from(unlockedZonesSim),
                currentDefeated,
                screens,
                puzzle.geometry,
                transformedSim
              )
            : getProceduralObstacleSegments(puzzle.puzzleEntities, puzzle.geometry, currentDefeated))
        : (level.mechanics.hasWalls && level.getObstacleSegments
            ? level.getObstacleSegments(
                puzzle.puzzleEntities,
                Array.from(unlockedZonesSim),
                currentDefeated,
                screens,
                puzzle.geometry,
                transformedSim
              )
            : [])
    );

    const walkDemoTo = async (goalPt: Point2D, targetZone = 1) => {
      const startPos = currentPath[currentPath.length - 1];
      if (Math.hypot(goalPt.x - startPos.x, goalPt.y - startPos.y) <= 6) {
        if (Math.hypot(goalPt.x - startPos.x, goalPt.y - startPos.y) > 0.5) {
          currentPath.push({ x: goalPt.x, y: goalPt.y, depth: 3, zone: targetZone });
          setPathHistory([...currentPath]);
          await new Promise<void>(r => scheduleTimeout(r, 200));
        }
        return;
      }
      if (useIsotropic && puzzle.geometry) {
        const demoSegs = getSimSegs();
        const walkPath = findGlobalPath(
          startPos,
          goalPt,
          demoSegs,
          { width: worldWidth, height: worldHeight },
          puzzle.geometry.obstaclePolygons || [],
          2.5,
          { radius: DEEP_CAVE_HERO_RADIUS, maxIters: 25000, cornerClearance: 1.5 }
        );
        if (walkPath && walkPath.length > 0) {
          for (const wp of walkPath) {
            if (!demoRef.current) break;
            currentPath.push({ x: wp.x, y: wp.y, depth: 3, zone: targetZone });
            setPathHistory([...currentPath]);
            await new Promise<void>(r => scheduleTimeout(r, 240));
          }
          currentZoneSim = targetZone;
          return;
        }
      }
      currentPath.push({ x: goalPt.x, y: goalPt.y, depth: 3, zone: targetZone });
      setPathHistory([...currentPath]);
      currentZoneSim = targetZone;
      await new Promise<void>(r => scheduleTimeout(r, 280));
    };

    const pickStashCandidate = (
      inv: readonly string[],
      neededSet: ReadonlySet<string>,
      futureSteps: readonly SolutionStep[]
    ): string | null => {
      const uniqueTypes = Array.from(new Set(inv));
      const nextUseIndex = (itemId: string): number => {
        for (let f = 0; f < futureSteps.length; f++) {
          const fs = futureSteps[f];
          if (fs.reqType === 'AND' ? (fs.usedItems || []).includes(itemId) : fs.itemId === itemId) {
            return f;
          }
        }
        return Number.POSITIVE_INFINITY;
      };
      const nonLightCandidates = uniqueTypes.filter((id) => !neededSet.has(id) && id !== 'blowfish');
      if (nonLightCandidates.length > 0) {
        nonLightCandidates.sort((a, b) => nextUseIndex(b) - nextUseIndex(a));
        return nonLightCandidates[0];
      }
      const fallback = uniqueTypes.find((id) => !neededSet.has(id));
      return fallback || null;
    };

    if (level.id === 'shipwreck_v2' && !currentInv.includes('blowfish')) {
      const nowDemo = Date.now();
      const demoFishPos = { x: 60, y: 332 };
      const demoFish: SchoolFishState = {
        id: `demo_lanternfish_${nowDemo}`,
        type: 'blowfish',
        y: demoFishPos.y,
        depth: 3,
        isRight: true,
        speed: 1.4,
        spawnTime: nowDemo,
        startX: 28,
        endX: demoFishPos.x,
        startY: 310,
        endY: demoFishPos.y,
        isSpooked: false,
        spookCount: 0
      };
      schoolsOfFishRef.current = [demoFish];
      setSchoolsOfFish([demoFish]);

      await walkDemoTo(demoFishPos, 1);

      if (demoRef.current) {
        const remainingDemo = schoolsOfFishRef.current.filter(f => f.id !== demoFish.id);
        schoolsOfFishRef.current = remainingDemo;
        setSchoolsOfFish(remainingDemo);

        const blowfishDef = level.items.find(i => i.id === 'blowfish');
        setFlyingItem({
          itemId: blowfishDef?.spriteId || 'blowfish',
          spriteSrc: blowfishDef?.spriteSrc,
          emoji: blowfishDef?.emoji || '🐡',
          x: demoFishPos.x,
          y: demoFishPos.y,
          zIndex: 90
        });
        await new Promise<void>(r => scheduleTimeout(r, Math.round(ACTION_ANIM_MS * 0.6)));
        if (demoRef.current) {
          setFlyingItem(null);
          if (!canFitInInventory(currentInv, [], 'blowfish', MAX_UNIQUE_ITEMS, 1).fits && chestConfig.enabled) {
            const stashId = pickStashCandidate(currentInv, new Set(['blowfish']), puzzle.solution);
            if (stashId) {
              await walkDemoTo(effectiveCampPos, 1);
              if (demoRef.current) {
                setIsCampChestOpen(true);
                const storeRes = storeItemInCampChest(currentInv, currentCampItems, stashId, effectiveCampPos, true);
                currentInv = storeRes.nextInventory;
                currentCampItems = storeRes.nextCampItems;
                inventoryRef.current = [...currentInv];
                setInventory([...currentInv]);
                setCampItems([...currentCampItems]);
                await new Promise<void>(r => scheduleTimeout(r, 320));
                setIsCampChestOpen(false);
              }
            }
          }
          currentInv.push('blowfish');
          inventoryRef.current = [...currentInv];
          setInventory([...currentInv]);
          await new Promise<void>(r => scheduleTimeout(r, 260));
        }
      }
    }

    for (let stepIdx = 0; stepIdx < puzzle.solution.length; stepIdx++) {
      const step = puzzle.solution[stepIdx];
      if (!demoRef.current) break;
      if (step.isEnvironmentAction) {
        if (step.isBoatTrade) {
          currentPath.push({ x: 50, y: 18, depth: 3, zone: 1 });
          setPathHistory([...currentPath]);
          if (SURFACING_REVERTS_MERMAN && level.id === 'underwater' && transformedSim) {
            transformedSim = false;
            setIsTransformed(false);
          }
          airRef.current = maxAir;
          setAir(maxAir);
          const stepDef = level.items.find(i => i.id === step.itemId);
          setFlyingItem({ itemId: stepDef?.spriteId || step.itemId, spriteSrc: stepDef?.spriteSrc, emoji: stepDef?.emoji || '', x: 50, y: 16 });
          await new Promise<void>(r => scheduleTimeout(r, ACTION_ANIM_MS));
          if (!demoRef.current) break;
          setFlyingItem(null);
          if (step.reqItem && currentInv.includes(step.reqItem)) {
            currentInv.splice(currentInv.indexOf(step.reqItem), 1);
          }
        } else if (step.itemId && isFishItem(step.itemId)) {
          setEnvItemState('caught');
          setEnvItemCaughtPos({ x: 50, y: 53 });
          await new Promise<void>(r => scheduleTimeout(r, ACTION_ANIM_MS));
          if (!demoRef.current) break;
          setEnvItemState('hidden');
        } else {
          const stepDef = level.items.find(i => i.id === step.itemId);
          setFlyingItem({ itemId: stepDef?.spriteId || step.itemId, spriteSrc: stepDef?.spriteSrc, emoji: stepDef?.emoji || '', x: 50, y: 19 });
          await new Promise<void>(r => scheduleTimeout(r, ACTION_ANIM_MS));
          if (!demoRef.current) break;
          setFlyingItem(null);
        }
        if (step.itemId) {
          currentInv.push(step.itemId);
        }
        inventoryRef.current = [...currentInv];
        setInventory([...currentInv]);
        await new Promise<void>(r => scheduleTimeout(r, 400));
        continue;
      }

      const entity = puzzle.puzzleEntities.find(e => e.id === step.entityId);
      if (!entity) continue;

      if (chestConfig.enabled) {
        const neededItems = step.reqType === 'AND'
          ? [...(step.usedItems || [])]
          : (step.itemId ? [step.itemId] : []);
        const neededSet = new Set(neededItems);
        const neededCounts: Record<string, number> = {};
        neededItems.forEach((id) => { neededCounts[id] = (neededCounts[id] || 0) + 1; });

        const missingFromChest = Object.entries(neededCounts).some(([id, reqCount]) => {
          const haveCount = currentInv.filter((x) => x === id).length;
          return haveCount < reqCount && currentCampItems.some((ci) => isCampChestItem(level.id, ci) && ci.id === id);
        });

        const preSeg = isSegmentedRock(entity);
        const prePortal = isSectionedPortal(entity);
        const preSegIdx = preSeg
          ? (typeof step.segmentIndex === 'number' ? step.segmentIndex : (pickDefaultRockSegmentIndex(entity, currentDefeated) ?? -1))
          : -1;
        const preSegReward = preSeg ? (entity.rockSegments?.find(s => s.index === preSegIdx)?.reward || null) : null;
        const preNextToken = preSeg
          ? `${entity.id}#s${preSegIdx}`
          : prePortal && typeof step.segmentIndex === 'number'
            ? `${entity.id}#sec${step.segmentIndex}`
            : getNextPhaseDefeatToken(entity, currentDefeated);
        const preFinal = preSeg
          ? !currentDefeated.includes(entity.id) && isSegmentedRockPassable(entity, [...currentDefeated, preNextToken])
          : prePortal
            ? !currentDefeated.includes(entity.id) && isSectionedPortalComplete(entity, [...currentDefeated, preNextToken])
            : preNextToken === entity.id;
        const preReward = preSeg ? preSegReward : (preFinal ? entity.reward : null);
        const preRewardCount = preSeg ? 1 : Math.max(1, Number(entity.rewardCount) || 1);

        const futureSteps = puzzle.solution.slice(stepIdx + 1);
        const keepSetSim = new Set(entity.keepRequires || []);
        const consumedItemsSim = neededItems.filter(id => !keepSetSim.has(id));
        const simulateNeedsChestVisit = (() => {
          if (missingFromChest) return true;
          return !canFitInInventory(currentInv, consumedItemsSim, preReward ?? null, MAX_UNIQUE_ITEMS, preRewardCount).fits;
        })();

        if (simulateNeedsChestVisit) {
          await walkDemoTo(effectiveCampPos, 1);
          if (!demoRef.current) break;
          setIsCampChestOpen(true);

          for (const [reqId, reqCount] of Object.entries(neededCounts)) {
            while (
              currentInv.filter((x) => x === reqId).length < reqCount &&
              currentCampItems.some((ci) => isCampChestItem(level.id, ci) && ci.id === reqId)
            ) {
              if (!canFitInInventory(currentInv, [], reqId, MAX_UNIQUE_ITEMS, 1).fits) {
                const stashId = pickStashCandidate(currentInv, neededSet, futureSteps);
                if (!stashId) break;
                const storeRes = storeItemInCampChest(currentInv, currentCampItems, stashId, effectiveCampPos, true);
                if (!storeRes.changed) break;
                currentInv = storeRes.nextInventory;
                currentCampItems = storeRes.nextCampItems;
              }
              const takeRes = takeItemFromCampChest(currentInv, currentCampItems, level.id, reqId, false);
              if (!takeRes.ok) break;
              currentInv = takeRes.nextInventory;
              currentCampItems = takeRes.nextCampItems;
            }
          }

          while (!canFitInInventory(currentInv, neededItems, preReward ?? null, MAX_UNIQUE_ITEMS, preRewardCount).fits) {
            const stashId = pickStashCandidate(currentInv, neededSet, futureSteps);
            if (!stashId) break;
            const storeRes = storeItemInCampChest(currentInv, currentCampItems, stashId, effectiveCampPos, true);
            if (!storeRes.changed) break;
            currentInv = storeRes.nextInventory;
            currentCampItems = storeRes.nextCampItems;
          }

          inventoryRef.current = [...currentInv];
          setInventory([...currentInv]);
          setCampItems([...currentCampItems]);
          await new Promise<void>(r => scheduleTimeout(r, 340));
          setIsCampChestOpen(false);
          if (!demoRef.current) break;
        }
      }

      let waypoints: Waypoint[] = [];
      let demoWalkPath: Point2D[] | null = null;
      if (useIsotropic && puzzle.geometry) {
        const simSegs = level.getObstacleSegments
          ? level.getObstacleSegments(
              puzzle.puzzleEntities,
              Array.from(unlockedZonesSim),
              currentDefeated,
              screens,
              puzzle.geometry,
              transformedSim
            )
          : getProceduralObstacleSegments(puzzle.puzzleEntities, puzzle.geometry, currentDefeated);
        const startPos = currentPath[currentPath.length - 1];
        let goalX = entity.x;
        let goalY = entity.y;
        if (entity.collarBounds) {
          const cb = entity.collarBounds;
          if (cb.orientation === 'vertical') {
            goalY = (cb.yTop + cb.yBottom) / 2;
            goalX = startPos.x <= entity.x ? (cb.xLeft - 4.0) : (cb.xRight + 4.0);
          } else {
            goalX = (cb.xLeft + cb.xRight) / 2;
            goalY = startPos.y <= entity.y ? (cb.yTop - 4.0) : (cb.yBottom + 4.0);
          }
        } else {
          const dx = goalX - startPos.x;
          const dy = goalY - startPos.y;
          const d = Math.hypot(dx, dy);
          if (d > DEEP_CAVE_HERO_RADIUS + 1.5) {
            goalX -= (dx / d) * (DEEP_CAVE_HERO_RADIUS + 1.5);
            goalY -= (dy / d) * (DEEP_CAVE_HERO_RADIUS + 1.5);
          }
        }
        demoWalkPath = findGlobalPath(
          startPos,
          { x: goalX, y: goalY },
          simSegs,
          { width: worldWidth, height: worldHeight },
          puzzle.geometry.obstaclePolygons || [],
          2.5,
          { radius: DEEP_CAVE_HERO_RADIUS, maxIters: 25000, cornerClearance: 1.5 }
        );
      } else if (level.mechanics.hasWalls && level.getObstacleSegments) {
        const simSegs = level.getObstacleSegments(
          puzzle.puzzleEntities,
          Array.from(unlockedZonesSim),
          currentDefeated,
          screens,
          puzzle.geometry,
          transformedSim
        );
        const startPos = currentPath[currentPath.length - 1];
        const dx = entity.x - startPos.x;
        const dy = entity.y - startPos.y;
        const d = Math.hypot(dx, dy);
        let goalX = entity.x;
        let goalY = entity.y;
        if (d > 3.5) {
          goalX -= (dx / d) * 3.5;
          goalY -= (dy / d) * 3.5;
        }
        const isCompact2DWorld = !useIsotropic && worldHeight <= 120;
        const rawDemoPath = findGlobalPath(
          { x: startPos.x, y: startPos.y * yScale },
          { x: goalX, y: goalY * yScale },
          simSegs,
          { width: 100, height: worldHeight },
          obstaclePolygons,
          isCompact2DWorld ? 1.5 : 3,
          isCompact2DWorld ? { radius: 1.4, maxIters: 20000, cornerClearance: 0.9 } : {}
        );
        demoWalkPath = rawDemoPath.map(p => ({ x: p.x, y: p.y / yScale }));
      } else {
        waypoints = computeWaypoints(currentZoneSim, entity.zone);
      }

      for (const wp of waypoints) {
        if (!demoRef.current) break;
        currentPath.push(wp);
        setPathHistory([...currentPath]);
        currentZoneSim = wp.zone;
        await new Promise<void>(r => scheduleTimeout(r, 400));
      }

      if (demoWalkPath && demoWalkPath.length > 0) {
        for (const wp of demoWalkPath) {
          if (!demoRef.current) break;
          currentPath.push({ x: wp.x, y: wp.y, depth: entity.depth || 3, zone: entity.zone });
          setPathHistory([...currentPath]);
          await new Promise<void>(r => scheduleTimeout(r, 280));
        }
        currentZoneSim = entity.zone;
      }

      await new Promise<void>(r => scheduleTimeout(r, 600));
      if (!demoRef.current) break;

      if (step.reqType === 'AND') {
        setSelectedItemTypes(Array.from(new Set(step.usedItems || [])));
      } else if (step.itemId) {
        setSelectedItemTypes([step.itemId]);
      }

      await new Promise<void>(r => scheduleTimeout(r, 600));
      if (!demoRef.current) break;

      if (level.id === 'ninja_garden') {
        setNinjaFoundIds(prev => (prev.includes(entity.id) ? prev : [...prev, entity.id]));
        setNinjaAdaptationMoves(resolvedNinjaGardenSettings.adaptMoves);
      }

      if (!demoWalkPath) {
        const lastSimPos = currentPath[currentPath.length - 1];
        const prevPoint = waypoints.length > 0 ? waypoints[waypoints.length - 1] : lastSimPos;
        const liveNinjaSpot = level.id === 'ninja_garden' && entity.id.startsWith('ninja_')
          ? HIDING_SPOTS.find(s => s.id === (ninjaSlotsRef.current[entity.id] || entity.hidingSpotId))
          : null;
        let targetX = liveNinjaSpot
          ? liveNinjaSpot.x
          : (entity.roamClass && !entity.roamClass.includes('elevator')) ? 50 : entity.x;
        let targetY = liveNinjaSpot ? liveNinjaSpot.y : entity.y;

        if (!entity.roamClass) {
          const dx = targetX - prevPoint.x;
          const dy = targetY - prevPoint.y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist > 0) {
            targetX = targetX - (dx / dist) * 3.5;
            targetY = targetY - (dy / dist) * 3.5;
          }
        }

        currentPath.push({ x: targetX, y: targetY, depth: entity.depth || 3, zone: entity.zone });
        setPathHistory([...currentPath]);
        currentZoneSim = entity.zone;
      }
      await new Promise<void>(r => scheduleTimeout(r, ACTION_ANIM_MS));
      if (!demoRef.current) break;

      const demoKeepSet = new Set(entity.keepRequires || []);
      if (step.reqType === 'AND') {
        (step.usedItems || []).forEach(req => {
          if (demoKeepSet.has(req)) return;
          const idx = currentInv.indexOf(req);
          if (idx > -1) currentInv.splice(idx, 1);
        });
      } else if (step.itemId && !demoKeepSet.has(step.itemId)) {
        const idx = currentInv.indexOf(step.itemId);
        if (idx > -1) currentInv.splice(idx, 1);
      }

      setInventory([...currentInv]);
      inventoryRef.current = [...currentInv];
      setSelectedItemTypes([]);

      const demoSegmentedRock = isSegmentedRock(entity);
      const demoSectionedPortal = isSectionedPortal(entity);
      const demoSegIdx = demoSegmentedRock
        ? (typeof step.segmentIndex === 'number'
            ? step.segmentIndex
            : (pickDefaultRockSegmentIndex(entity, currentDefeated) ?? -1))
        : -1;
      const demoPortalIdx = demoSectionedPortal && typeof step.segmentIndex === 'number'
        ? step.segmentIndex
        : -1;
      const demoSegReward = demoSegmentedRock
        ? (entity.rockSegments?.find(s => s.index === demoSegIdx)?.reward || null)
        : null;
      const nextPhaseToken = demoSegmentedRock
        ? `${entity.id}#s${demoSegIdx}`
        : demoSectionedPortal && demoPortalIdx >= 0
          ? `${entity.id}#sec${demoPortalIdx}`
          : getNextPhaseDefeatToken(entity, currentDefeated);
      const isFinalPhaseDefeat = demoSegmentedRock
        ? !currentDefeated.includes(entity.id) && isSegmentedRockPassable(entity, [...currentDefeated, nextPhaseToken])
        : demoSectionedPortal
          ? !currentDefeated.includes(entity.id) && isSectionedPortalComplete(entity, [...currentDefeated, nextPhaseToken])
          : nextPhaseToken === entity.id;

      if (demoSectionedPortal && demoPortalIdx >= 0) {
        const targetSec = entity.portalSections?.find(s => s.index === demoPortalIdx);
        const placedItemId = step.usedItems?.[0] || targetSec?.requiredItem;
        if (placedItemId) {
          setNinjaPortalPlaced(prev => ({ ...prev, [demoPortalIdx]: placedItemId }));
          setNinjaPortalOrientations(prev => ({
            ...prev,
            [demoPortalIdx]: {
              rotation: targetSec?.targetRotation ?? 0,
              flipped: false
            }
          }));
        }
      }

      if (demoSegmentedRock && demoSegIdx >= 0) {
        setBreakingRockSegment(prev => ({ ...prev, [entity.id]: demoSegIdx }));
        scheduleTimeout(() => {
          setBreakingRockSegment(prev => {
            const copy = { ...prev };
            delete copy[entity.id];
            return copy;
          });
        }, 700);
      }

      const demoReward = demoSegmentedRock ? demoSegReward : (isFinalPhaseDefeat ? entity.reward : null);

      if (isFinalPhaseDefeat) {
        if (entity.id === 'sea_witch') {
          transformedSim = (level.id === 'shipwreck' || level.id === 'shipwreck_v2') ? false : true;
          setIsTransformed(transformedSim);
          if (level.id === 'underwater') {
            hasUnlockedMermanRef.current = true;
            setHasUnlockedMerman(true);
          }
        }
        if (entity.isGoal && level.mechanics.hasTransformation) {
          hasTreasureSim = true;
          setHasDeepTreasure(true);
        }
      }

      if (demoReward) {
        const entityX = entity.roamClass ? 50 : entity.x;
        const rewardDef = level.items.find(i => i.id === demoReward);
        const rCount = demoSegmentedRock ? 1 : Math.max(1, Number(entity.rewardCount) || 1);
        const burstId = ++massLootBurstIdRef.current;
        const { items: demoBurst, maxDelayMs } = buildFlyingRewardBurst({
          itemId: rewardDef?.spriteId || demoReward,
          spriteSrc: rewardDef?.spriteSrc,
          emoji: rewardDef?.emoji || '',
          x: entityX,
          y: entity.y,
          count: rCount,
          burstId
        });
        if (demoBurst.length <= 1) {
          setFlyingItem(demoBurst[0]);
          await new Promise<void>(r => scheduleTimeout(r, ACTION_ANIM_MS));
          if (!demoRef.current) break;
          setFlyingItem(null);
        } else {
          setMassFlyingTreasures(demoBurst);
          await new Promise<void>(r => scheduleTimeout(r, ACTION_ANIM_MS + maxDelayMs));
          if (!demoRef.current) break;
          if (massLootBurstIdRef.current === burstId) {
            setMassFlyingTreasures([]);
          }
        }
        for (let rc = 0; rc < rCount; rc++) {
          currentInv.push(demoReward);
        }
        inventoryRef.current = [...currentInv];
        setInventory([...currentInv]);
      }

      if (entity.id !== 'sea_witch') {
        if (!currentDefeated.includes(nextPhaseToken)) {
          currentDefeated.push(nextPhaseToken);
        }
        if ((demoSegmentedRock || demoSectionedPortal) && isFinalPhaseDefeat && !currentDefeated.includes(entity.id)) {
          currentDefeated.push(entity.id);
        }
        setDefeated([...currentDefeated]);
      }
      setSelectedEntityId(null);
      setSelectedRockSegment(null);

      if (isFinalPhaseDefeat && entity.isGatekeeper && entity.unlocksZones) {
        entity.unlocksZones.forEach(z => unlockedZonesSim.add(z));
        unlockedZonesSim.add(entity.zone);
        setUnlockedZones(Array.from(unlockedZonesSim));
      }

      if (isFinalPhaseDefeat && entity.id === puzzle.goalEntityId && (level.id === 'underwater' || !level.mechanics.hasTransformation || level.mechanics.startsTransformed)) {
        if (level.id === 'shipwreck_v2' && entity.id === 'marooned_spirit') {
          const chestPos = puzzle.geometry?.chestPos || SHIPWRECK_V2_CHEST_POS;
          await new Promise<void>(r => scheduleTimeout(r, 550));
          if (!demoRef.current) break;
          currentPath.push({ x: chestPos.x, y: chestPos.y, depth: 3, zone: 5 });
          setPathHistory([...currentPath]);
          for (let c = 1; c <= 3; c++) {
            if (!demoRef.current) break;
            setShipwreckChestClicks(c);
            if (c < 3) {
              setIsChestShaking(true);
              await new Promise<void>(r => scheduleTimeout(r, 420));
              setIsChestShaking(false);
            }
          }
          if (demoRef.current) {
            await new Promise<void>((resolve) => {
              launchStrongroomChestFinale(chestPos, () => {
                triggerVictory();
                resolve();
              });
            });
          }
          continue;
        }
        if (level.mechanics.isCaveType) {
          const exitEnt = puzzle.puzzleEntities.find(e => e.isExit);
          if (exitEnt) {
            currentPath.push({ x: exitEnt.x, y: exitEnt.y, depth: 3, zone: exitEnt.zone });
            setPathHistory([...currentPath]);
            currentDefeated.push(exitEnt.id);
            setDefeated([...currentDefeated]);
            await new Promise<void>(r => scheduleTimeout(r, ACTION_ANIM_MS));
          } else {
            const allTreasures = puzzle.puzzleEntities.filter(t => t.isTreasure);
            setMassFlyingTreasures(allTreasures.map((t, idx) => ({ itemId: t.reward || t.id, spriteSrc: t.spriteSrc, emoji: t.emoji || '💎', x: t.x, y: t.y, delay: idx * 150 })));
            currentDefeated.push(...allTreasures.map(t => t.id));
            setDefeated([...currentDefeated]);
            await new Promise<void>(r => scheduleTimeout(r, ACTION_ANIM_MS));
            setMassFlyingTreasures([]);
          }
        }
        if (level.id === 'home_village') {
          triggerRiverRaftVictory();
        } else {
          triggerVictory();
        }
      } else if (level.mechanics.hasTransformation && !level.mechanics.startsTransformed && hasTreasureSim && !transformedSim && step.isReturnTrip) {
        currentPath.push({ x: level.campPos.x, y: level.campPos.y, depth: 3, zone: 1 });
        setPathHistory([...currentPath]);
        await new Promise<void>(r => scheduleTimeout(r, ACTION_ANIM_MS));
        triggerVictory();
      }
    }
    setIsDemonstrating(false);
    demoRef.current = false;
  };

  const spookFishById = useCallback((fishId: string | number) => {
    const now = Date.now();
    let nextSpookedDuration = 4000;
    let spookBurst: { x: number; y: number; flipX: boolean } | null = null;
    const nextList = schoolsOfFishRef.current.map(f => {
      if (f.id !== fishId) return f;
      const livePos = getSchoolFishPosition(f, now);
      const spooked = createSpookedFishState(f, now);
      nextSpookedDuration = ((spooked.speed || 3) * 1000) + 400;
      const fleeRight = Boolean(spooked.isRight);
      spookBurst = {
        x: livePos.x + (fleeRight ? -3 : 3),
        y: livePos.y,
        flipX: fleeRight
      };
      return spooked;
    });
    schoolsOfFishRef.current = nextList;
    setSchoolsOfFish(nextList);

    if (spookBurst) {
      const burstInfo: { x: number; y: number; flipX: boolean } = spookBurst;
      const spookIndicatorId = `spook_${fishId}_${now}`;
      setClickIndicator({
        x: burstInfo.x,
        y: burstInfo.y,
        isValid: false,
        kind: 'fish_spook',
        flipX: burstInfo.flipX,
        id: spookIndicatorId
      });
      scheduleTimeout(() => {
        setClickIndicator(prev => prev?.id === spookIndicatorId ? null : prev);
      }, 650);
    }

    const key = String(fishId);
    if (fishCleanupTimersRef.current[key]) {
      clearTimeout(fishCleanupTimersRef.current[key]);
    }
    fishCleanupTimersRef.current[key] = scheduleTimeout(() => {
      delete fishCleanupTimersRef.current[key];
      setSchoolsOfFish(prev => {
        const filtered = prev.filter(f => f.id !== fishId);
        schoolsOfFishRef.current = filtered;
        return filtered;
      });
    }, nextSpookedDuration);
  }, [scheduleTimeout]);

  const handleConfirmOutOfAir = useCallback((keepItemId: string | null) => {
    if (!outOfAirModal) return;
    if (outOfAirModal.lostAtSea) {
      setOutOfAirModal(null);
      resetGameState();
      return;
    }
    const { nextInventory, droppedFloatingItems } = resolveOutOfAirDrop(
      outOfAirModal.items,
      keepItemId,
      outOfAirModal.dropPos,
      Date.now(),
      getOutOfAirDropBounds(level),
      { sinkToSeabed: level.id === 'underwater' }
    );

    inventoryRef.current = nextInventory;
    setInventory(nextInventory);
    if (droppedFloatingItems.length > 0) {
      setCampItems(prev => [...prev, ...droppedFloatingItems]);
    }
    setSelectedItemTypes([]);
    setOutOfAirModal(null);

    if (dolphinStateRef.current === 'idle_deep') {
      startDolphinReturn(false);
    }
    setAttachedEntityId(null);
    setIsAnimatingLoot(true);

    const curPos = stateRefs.current.pathHistory[stateRefs.current.pathHistory.length - 1] || level.campPos;
    const startPos: Point2D = { x: curPos.x, y: curPos.y };
    const isShipwreck = level.id === 'shipwreck' || level.id === 'shipwreck_v2';
    const shipwreckResolution = isShipwreck
      ? resolveShipwreckDrowningTarget(outOfAirModal.dropPos, level.id)
      : null;
    const targetNode = shipwreckResolution?.targetPos || { ...level.campPos, zone: 1 };
    const precomputedReturnPath = isShipwreck
      ? navigateTo(targetNode.x, targetNode.y, targetNode.zone, 3, false)
      : [];
    const floatWaypoints: Point2D[] = [
      startPos,
      ...(precomputedReturnPath.length > 0 ? precomputedReturnPath : [targetNode])
    ];
    const segLengths = floatWaypoints.slice(1).map((pt, idx) =>
      Math.hypot(pt.x - floatWaypoints[idx].x, pt.y - floatWaypoints[idx].y)
    );
    const totalLen = segLengths.reduce((sum, d) => sum + d, 0);

    const startTime = performance.now();
    let lastRenderTime = 0;
    let lastBubbleStep = -1;
    let splashFired = false;

    if (drowningRafRef.current) {
      cancelAnimationFrame(drowningRafRef.current);
      drowningRafRef.current = 0;
    }
    setDrowningFloatPos(startPos);

    const stepAscent = () => {
      const now = performance.now();
      const elapsed = now - startTime;
      const progress = Math.min(1, Math.max(0, elapsed / DROWNING_RETURN_DELAY_MS));
      const ease = 0.5 - Math.cos(Math.PI * progress) / 2;

      const shouldCommitFrame = now - lastRenderTime >= 40 || progress >= 1;
      if (shouldCommitFrame) {
        lastRenderTime = now;
        let curX: number;
        let curY: number;
        if (isShipwreck && totalLen > 0) {
          let remaining = ease * totalLen;
          let segIdx = 0;
          while (segIdx < segLengths.length - 1 && remaining > segLengths[segIdx]) {
            remaining -= segLengths[segIdx];
            segIdx++;
          }
          const segD = Math.max(0.0001, segLengths[segIdx] || 1);
          const t = Math.min(1, Math.max(0, remaining / segD));
          const a = floatWaypoints[segIdx];
          const b = floatWaypoints[segIdx + 1] || a;
          curX = a.x + (b.x - a.x) * t;
          curY = a.y + (b.y - a.y) * t;
          if (!splashFired && isShipwreckAirPocketPos(level.id, curX, curY)) {
            splashFired = true;
            if (level.id === 'shipwreck_v2') {
              triggerWaterSplash(
                Math.max(AIR_POCKET_LEFT_WORLD.x + 6, Math.min(AIR_POCKET_RIGHT_WORLD.x - 6, curX)),
                AIR_POCKET_Y_V2,
                'normal'
              );
            } else {
              triggerWaterSplash(Math.max(68, Math.min(91, curX)), AIR_POCKET_Y, 'normal');
            }
          }
        } else {
          const swayX = Math.sin(progress * Math.PI * 3.5) * 4.5 * Math.sin(progress * Math.PI);
          curX = Math.max(10, Math.min(90, startPos.x + (targetNode.x - startPos.x) * ease + swayX));
          curY = startPos.y + (targetNode.y - startPos.y) * ease;
          if (!splashFired && !isHeroSubmerged(level, { x: curX, y: curY })) {
            splashFired = true;
            maybeTriggerWaterSplash(startPos, { x: curX, y: curY });
          }
        }

        setDrowningFloatPos({ x: curX, y: curY });

        const bubbleStep = Math.floor(progress * 5);
        if (bubbleStep > lastBubbleStep && progress < 0.92) {
          lastBubbleStep = bubbleStep;
          triggerAirLossBubbles(curX, curY, true, 6);
        }
      }

      if (progress < 1) {
        drowningRafRef.current = requestAnimationFrame(stepAscent);
      } else {
        drowningRafRef.current = 0;
      }
    };

    if (typeof requestAnimationFrame === 'function') {
      drowningRafRef.current = requestAnimationFrame(stepAscent);
    }

    scheduleTimeout(() => {
      if (drowningRafRef.current) {
        cancelAnimationFrame(drowningRafRef.current);
        drowningRafRef.current = 0;
      }
      setDrowningFloatPos(null);
      const returnPath = isShipwreck
        ? precomputedReturnPath
        : navigateTo(targetNode.x, targetNode.y, targetNode.zone, 3, false);
      const nextCampPoint = returnPath.length > 0
        ? returnPath
        : [{ x: targetNode.x, y: targetNode.y, depth: 3, zone: targetNode.zone }];
      setPathHistory(prev => [...prev, ...nextCampPoint]);
      setIsAnimatingLoot(false);
      setAlertEntityId(null);
      setIsRefillingAir(true);
    }, DROWNING_RETURN_DELAY_MS);
  }, [outOfAirModal, startDolphinReturn, navigateTo, level, scheduleTimeout, triggerAirLossBubbles, triggerWaterSplash, maybeTriggerWaterSplash]);

  const handleResolveFishingCatch = useCallback((caught: boolean) => {
    const active = fishingCatch;
    setFishingCatch(null);
    if (!active) {
      setIsAnimatingLoot(false);
      return;
    }

    const updatedFish = schoolsOfFishRef.current.filter(f => f.id !== active.fish.id);
    schoolsOfFishRef.current = updatedFish;
    setSchoolsOfFish(updatedFish);

    let nextInv = inventoryRef.current;
    if (caught) {
      nextInv = [...inventoryRef.current, active.fish.type];
      inventoryRef.current = nextInv;
      setInventory(nextInv);
    }

    setIsAnimatingLoot(false);
    handlePostActionAir(active.targetPos.y, false, {
      nextInventory: nextInv,
      wasFullBeforeMove: active.wasFullBeforeMove,
      dropPos: active.targetPos
    });
  }, [fishingCatch, handlePostActionAir]);

  const handleFlushKelp = useCallback((habitat: ReefKelpHabitat, e: MouseEvent) => {
    e.stopPropagation();
    if (isVictorious || isDemonstrating || isAnimatingLoot || isRefillingAir || alertEntityId === 'out_of_air' || outOfAirModal || fishingCatch) {
      return;
    }
    const now = Date.now();
    if (now - (kelpCooldownsRef.current[habitat.id] || 0) < 2500) return;
    kelpCooldownsRef.current[habitat.id] = now;

    setRustlingKelpId(habitat.id);
    scheduleTimeout(() => {
      setRustlingKelpId(prev => (prev === habitat.id ? null : prev));
    }, 600);

    const id = `kelp_fish_${fishUidRef.current++}`;
    const speed = habitat.fishType === 'fish' ? 12 : habitat.fishType === 'gold_fish' ? 10 : 12;
    const isRight = habitat.x < 50;
    const startX = habitat.x;
    const endX = habitat.fishType === 'blowfish'
      ? (isRight ? 128 : -28)
      : (isRight ? 115 : -15);
    const yPos = Math.max(18, Math.min(habitat.fishType === 'blowfish' ? 95 : 62, habitat.y));

    const flushedFish: SchoolFishState = {
      id,
      type: habitat.fishType,
      y: yPos,
      depth: 3,
      isRight,
      speed,
      spawnTime: now,
      startX,
      endX,
      isSpooked: false,
      spookCount: 0
    };

    setSchoolsOfFish(prev => {
      const next = [...prev.slice(-11), flushedFish];
      schoolsOfFishRef.current = next;
      return next;
    });
    fishCleanupTimersRef.current[String(id)] = scheduleTimeout(() => {
      delete fishCleanupTimersRef.current[String(id)];
      setSchoolsOfFish(prev => {
        const next = prev.filter(f => f.id !== id);
        schoolsOfFishRef.current = next;
        return next;
      });
    }, Math.round(speed * 1000) + 400);
  }, [isVictorious, isDemonstrating, isAnimatingLoot, isRefillingAir, alertEntityId, outOfAirModal, fishingCatch, scheduleTimeout]);

  useEffect(() => {
    if (!isRefillingAir) return;
    const timer = setInterval(() => {
      setAir(prev => {
        if (prev >= maxAir - 1) {
          clearInterval(timer);
          setIsRefillingAir(false);
          airRef.current = maxAir;
          return maxAir;
        }
        const nextVal = prev + 1;
        airRef.current = nextVal;
        return nextVal;
      });
    }, AIR_REFILL_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [isRefillingAir, maxAir]);

  const handleCatchRiverFish = (e: MouseEvent) => {
    e.stopPropagation();
    if (outOfAirModal || alertEntityId === 'out_of_air') return;
    const { fits } = canFitInInventory(inventoryRef.current, [], 'fish');
    if (!fits) {
      triggerInventoryFullAlert('river_fish');
      return;
    }
    if (envItemState !== 'active' || isDemonstrating || isAnimatingLoot || isRefillingAir) return;
    const parentRect = e.currentTarget.parentElement?.getBoundingClientRect();
    if (!parentRect) return;
    saveHistory();
    setEnvItemCaughtPos({ x: ((e.clientX - parentRect.left) / parentRect.width) * 100, y: ((e.clientY - parentRect.top) / parentRect.height) * 100 });
    setEnvItemState('caught');
    scheduleTimeout(() => {
      setEnvItemState('hidden');
      const nextInv = [...inventoryRef.current, 'fish'];
      inventoryRef.current = nextInv;
      setInventory(nextInv);
      handlePostActionAir(53, false, { nextInventory: nextInv });
    }, ACTION_ANIM_MS);
  };

  const handleCatchSchoolFish = (e: MouseEvent, fishObj: SchoolFishState) => {
    e.stopPropagation();
    if (outOfAirModal || fishingCatch || alertEntityId === 'out_of_air') return;
    const { fits } = canFitInInventory(inventoryRef.current, [], fishObj.type);
    if (!fits) {
      triggerInventoryFullAlert('school_fish');
      return;
    }
    if (isDemonstrating || isAnimatingLoot || isRefillingAir) return;
    if (!mapRef.current) return;

    if (fishingMode === 'timing_ring') {
      const rect = (innerMapRef.current || mapRef.current).getBoundingClientRect();
      const preMoveItemCount = inventoryRef.current.length;
    const wasFullBeforeMove = isHeavyDivingLoad(level, inventoryRef.current, isTransformedRef.current);
      const swimDuration = isDivingLevel(level)
        ? getDivingMoveDurationMs(level, 650, inventoryRef.current, isTransformedRef.current, wasFullBeforeMove)
        : 700;
      setMoveDurationMs(swimDuration);

      saveHistory(); setIsAnimatingLoot(true);
      const currentZone = pathHistory[pathHistory.length - 1].zone || 1;
      const startPos = pathHistory[pathHistory.length - 1];
      triggerAirLossBubbles(startPos.x, startPos.y, wasFullBeforeMove);
      const rawTargetX = ((e.clientX - rect.left) / rect.width) * 100;
      const targetX = Math.max(10, Math.min(90, rawTargetX));
      const targetY = fishObj.y;
      maybeTriggerWaterSplash(startPos, { x: targetX, y: targetY });
      setPathHistory(prev => [...prev, { x: targetX, y: targetY, depth: fishObj.depth, zone: currentZone }]);
      scheduleTimeout(() => {
        setFishingCatch({
          fish: fishObj,
          wasFullBeforeMove,
          targetPos: { x: targetX, y: targetY }
        });
      }, swimDuration);
      return;
    }

    // Spatial Chase Mode ('chase'):
    // Clicking a distant fish startles it into a guaranteed miss; swim ahead into its path and grab it up close!
    const clickRefEl = innerMapRef.current || mapRef.current;
    const rect = clickRefEl.getBoundingClientRect();
    const preMoveItemCount = inventoryRef.current.length;
    const wasFullBeforeMove = isHeavyDivingLoad(level, inventoryRef.current, isTransformedRef.current);
    const startPos = pathHistory[pathHistory.length - 1];
    const currentZone = startPos.zone || 1;
    const now = Date.now();
    const liveFishPos = getSchoolFishPosition(fishObj, now);
    const isSw2 = level.id === 'shipwreck_v2';
    const rawTargetX = rect.width > 0
      ? ((e.clientX - rect.left) / rect.width) * (useIsotropic ? worldWidth : 100)
      : liveFishPos.x;
    let targetX = useIsotropic
      ? Math.max(6, Math.min(worldWidth - 6, Number.isFinite(rawTargetX) ? rawTargetX : liveFishPos.x))
      : Math.max(10, Math.min(90, Number.isFinite(rawTargetX) ? rawTargetX : 50));
    const maxFishY = fishObj.type === 'blowfish' ? 96 : 66;
    let targetY = isSw2
      ? Math.max(10, Math.min(worldHeight - 10, liveFishPos.y))
      : Math.max(14, Math.min(maxFishY, liveFishPos.y));

    if (isSw2) {
      const fishNav = navigateTo(liveFishPos.x, liveFishPos.y, currentZone, 3, false);
      if (fishNav.length > 0) {
        targetX = fishNav[fishNav.length - 1].x;
        targetY = fishNav[fishNav.length - 1].y;
      } else {
        targetX = startPos.x;
        targetY = startPos.y;
      }
    }

    const dist = Math.hypot(targetX - startPos.x, targetY - startPos.y);
    const baseDuration = Math.min(800, Math.max(250, Math.round(dist * (isSw2 ? 12 : 35))));
    const swimDuration = getDivingMoveDurationMs(level, baseDuration, inventoryRef.current, isTransformedRef.current, wasFullBeforeMove);
    setMoveDurationMs(swimDuration);

    const targetPos = { x: targetX, y: targetY };
    const isMerman = isTransformedRef.current;
    const canGrab = canDirectGrabFish(fishObj, startPos, now, isMerman);
    const showFishGrabHint = targetSteps < SEA_PRESETS.expert.targetSteps;

    if (!canGrab) {
      spookFishById(fishObj.id);
      if (showFishGrabHint) {
        const cueId = now;
        const rawGrabDist = getDirectGrabRadius(fishObj.type, isMerman, fishObj.endY !== undefined);
        const radiusCqw = useIsotropic ? (rawGrabDist / worldWidth) * 100 : rawGrabDist;
        setFishReachCue({
          id: cueId,
          radiusCqw
        });
        scheduleTimeout(() => {
          setFishReachCue(prev => (prev?.id === cueId ? null : prev));
        }, 650);
      }
    }

    saveHistory();
    setIsAnimatingLoot(true);
    triggerAirLossBubbles(startPos.x, startPos.y, wasFullBeforeMove);
    maybeTriggerWaterSplash(startPos, targetPos);
    setPathHistory(prev => [...prev, { x: targetX, y: targetY, depth: fishObj.depth || 3, zone: currentZone }]);

    scheduleTimeout(() => {
      const arrivalNow = Date.now();
      let caughtFish: SchoolFishState | null = null;
      if (canGrab) {
        const live = schoolsOfFishRef.current.find(f => f.id === fishObj.id);
        caughtFish = live ? findInterceptedFish([live], targetPos, arrivalNow, isMerman) : null;
      }
      let nextInv = inventoryRef.current;

      if (caughtFish) {
        const catchFit = canFitInInventory(inventoryRef.current, [], caughtFish.type);
        if (!catchFit.fits) {
          setIsAnimatingLoot(false);
          triggerInventoryFullAlert('school_fish');
          handlePostActionAir(targetY, false, { wasFullBeforeMove, dropPos: targetPos });
          return;
        }

        const cKey = String(caughtFish.id);
        if (fishCleanupTimersRef.current[cKey]) {
          clearTimeout(fishCleanupTimersRef.current[cKey]);
          delete fishCleanupTimersRef.current[cKey];
        }
        const remainingFish = schoolsOfFishRef.current.filter(f => f.id !== caughtFish.id);
        schoolsOfFishRef.current = remainingFish;
        setSchoolsOfFish(remainingFish);

        nextInv = [...inventoryRef.current, caughtFish.type];
        inventoryRef.current = nextInv;
        setInventory(nextInv);

        const fishDef = level.items.find(i => i.id === caughtFish.type);
        const fishEmoji = fishDef?.emoji || '🐟';
        setFlyingItem({ itemId: fishDef?.spriteId || caughtFish.type, spriteSrc: fishDef?.spriteSrc, emoji: fishEmoji, x: targetX, y: targetY, zIndex: 90 });
        scheduleTimeout(() => setFlyingItem(null), Math.round(ACTION_ANIM_MS * 0.6));
      } else if (canGrab) {
        const missId = Date.now();
        setClickIndicator({
          x: targetX,
          y: targetY,
          isValid: false,
          kind: 'fish_whiff',
          flipX: isSchoolFishFacingRight(fishObj, arrivalNow),
          id: missId
        });
        scheduleTimeout(() => setClickIndicator(prev => prev?.id === missId ? null : prev), 650);
      }

      setIsAnimatingLoot(false);
      handlePostActionAir(targetY, false, {
        nextInventory: nextInv,
        wasFullBeforeMove,
        dropPos: targetPos
      });
    }, swimDuration);
  };

  const handleBoatTrade = (e: MouseEvent, boat: RoamingBoatState) => {
    e.stopPropagation();
    if (outOfAirModal || fishingCatch || alertEntityId === 'out_of_air') return;
    const tradeReq = boat.reqItem || 'fish';
    const { fits } = canFitInInventory(inventoryRef.current, [tradeReq], boat.offeredItem);

    if (inventoryRef.current.includes(tradeReq) && !fits) {
      triggerInventoryFullAlert(boat.id);
      return;
    }

    if (!inventoryRef.current.includes(tradeReq) || !fits || isDemonstrating || isAnimatingLoot || isRefillingAir) {
      setAlertEntityId(boat.id);
      scheduleTimeout(() => clearAlertIfStill(boat.id), ALERT_DURATION_MS);
      return;
    }
    const preMoveItemCount = inventoryRef.current.length;
    const wasFullBeforeMove = isHeavyDivingLoad(level, inventoryRef.current, isTransformedRef.current);
    const swimDuration = isDivingLevel(level)
      ? getDivingMoveDurationMs(level, 650, inventoryRef.current, isTransformedRef.current, wasFullBeforeMove)
      : 700;
    setMoveDurationMs(swimDuration);

    saveHistory(); setIsAnimatingLoot(true);
    const startPos = pathHistory[pathHistory.length - 1];
    triggerAirLossBubbles(startPos.x, startPos.y, wasFullBeforeMove);
    const elapsed = Date.now() - (boat.spawnTime || Math.floor(boat.id));
    const progress = Math.min(1, Math.max(0, elapsed / 20000));
    const boatX = boat.isRight ? (-20 + progress * 140) : (120 - progress * 140);
    const clampedBoatX = Math.max(10, Math.min(90, boatX));
    maybeTriggerWaterSplash(startPos, { x: clampedBoatX, y: 19 });
    setPathHistory(prev => [...prev, { x: clampedBoatX, y: 19, depth: 3, zone: 1 }]);

    scheduleTimeout(() => {
      const nextInv = [...inventoryRef.current];
      const idx = nextInv.indexOf(tradeReq);
      if (idx > -1) nextInv.splice(idx, 1);
      nextInv.push(boat.offeredItem);
      inventoryRef.current = nextInv;
      setInventory(nextInv);

      setRoamingBoats(prev => prev.filter(b => b.id !== boat.id));
      const offeredDef = level.items.find(i => i.id === boat.offeredItem);
      setFlyingItem({ itemId: offeredDef?.spriteId || boat.offeredItem, spriteSrc: offeredDef?.spriteSrc, emoji: offeredDef?.emoji || '', x: clampedBoatX, y: 19 });
      scheduleTimeout(() => {
        setFlyingItem(null);
        setIsAnimatingLoot(false);
        handlePostActionAir(19, false, { nextInventory: nextInv, wasFullBeforeMove });
      }, ACTION_ANIM_MS);
    }, swimDuration);
  };

  const campChestItems = useMemo(
    () => getCampChestItems(level, campItems),
    [level, campItems]
  );

  const handleStoreToCampChest = useCallback((itemId: string, moveAll = false) => {
    if (!chestConfig.enabled || isVictorious || isDemonstrating || isAnimatingLoot) return;
    const result = storeItemInCampChest(
      inventoryRef.current,
      stateRefs.current.campItems || [],
      itemId,
      effectiveCampPos,
      moveAll
    );
    if (!result.changed) return;
    saveHistory();
    inventoryRef.current = result.nextInventory;
    setInventory(result.nextInventory);
    setCampItems(result.nextCampItems);
    if (!result.nextInventory.includes(itemId)) {
      setSelectedItemTypes((prev) => prev.filter((t) => t !== itemId));
    }
  }, [chestConfig.enabled, isVictorious, isDemonstrating, isAnimatingLoot, saveHistory, effectiveCampPos]);

  const handleTakeFromCampChest = useCallback((itemId: string, moveAll = false): boolean => {
    if (!chestConfig.enabled || isVictorious || isDemonstrating || isAnimatingLoot) return false;
    const result = takeItemFromCampChest(
      inventoryRef.current,
      stateRefs.current.campItems || [],
      level.id,
      itemId,
      moveAll
    );
    if (!result.ok) return false;

    saveHistory();
    setCampItems(result.nextCampItems);
    inventoryRef.current = result.nextInventory;
    setInventory(result.nextInventory);
    return true;
  }, [chestConfig.enabled, level.id, isVictorious, isDemonstrating, isAnimatingLoot, saveHistory]);

  const handleDropItemInWater = useCallback((itemId: string) => {
    if (level.id !== 'underwater' || isVictorious || isDemonstrating || isAnimatingLoot || outOfAirModal || fishingCatch) return;
    const curInv = inventoryRef.current;
    const idx = curInv.indexOf(itemId);
    if (idx < 0) return;

    saveHistory();
    const nextInv = [...curInv];
    nextInv.splice(idx, 1);
    inventoryRef.current = nextInv;
    setInventory(nextInv);
    if (!nextInv.includes(itemId)) {
      setSelectedItemTypes((prev) => prev.filter((t) => t !== itemId));
    }

    const curPos = pathHistory[pathHistory.length - 1] || effectiveCampPos;
    if (curPos.y <= 20) {
      setCampItems((prev) => [
        ...prev,
        { id: itemId, x: effectiveCampPos.x, y: effectiveCampPos.y, uid: Date.now() + Math.random(), isFloating: false, isSunken: false, inChest: true }
      ]);
      return;
    }

    if (isFishItem(itemId)) {
      triggerAirLossBubbles(curPos.x, curPos.y, false, 6);
      return;
    }

    if (isFloatingUnderwaterItem(itemId)) {
      const dropX = Number(Math.max(14, Math.min(86, curPos.x)).toFixed(2));
      const dropY = Number(Math.max(24, Math.min(88, curPos.y)).toFixed(2));
      setCampItems((prev) => [
        ...prev,
        { id: itemId, x: dropX, y: dropY, uid: Date.now() + Math.random(), isFloating: true, isSunken: false }
      ]);
      return;
    }

    const sinkPos = computeSeabedSinkPos(curPos.x, 0);
    setCampItems((prev) => [
      ...prev,
      { id: itemId, x: sinkPos.x, y: sinkPos.y, uid: Date.now() + Math.random(), isFloating: false, isSunken: true }
    ]);
  }, [level.id, isVictorious, isDemonstrating, isAnimatingLoot, outOfAirModal, fishingCatch, saveHistory, pathHistory, effectiveCampPos, triggerAirLossBubbles]);

  const goToCamp = async (e: MouseEvent, openChestOnArrival = false) => {
    if (outOfAirModal || fishingCatch || alertEntityId === 'out_of_air') return;
    const itemToDrop = openChestOnArrival ? undefined : selectedItemTypes[0];
    if (!openChestOnArrival && !itemToDrop && !level.mechanics.hasAir && !chestConfig.enabled) return;

    e.stopPropagation();
    if (isVictorious || isDemonstrating || isAnimatingLoot || isCutsceneActive || isRefillingAir) return;
    if (level.id === 'ninja_garden' && Boolean(ninjaSurrenderOffer)) return;

    const lastPos = pathHistory[pathHistory.length - 1];
    const alreadyAtCamp = isHeroAtCamp(level, lastPos, effectiveCampPos, yScale);
    if (alreadyAtCamp && !itemToDrop) {
      if (level.mechanics.hasAir && isAtAirRefillZone(level, lastPos, effectiveCampPos)) {
        revertMermanOnSurface();
        airRef.current = maxAir;
        setAir(maxAir);
      }
      if (chestConfig.enabled) {
        setIsCampChestOpen(true);
      }
      return;
    }

    const preMoveItemCount = inventoryRef.current.length;
    const wasFullBeforeMove = isHeavyDivingLoad(level, inventoryRef.current, isTransformedRef.current);
    const swimDuration = isDivingLevel(level)
      ? getDivingMoveDurationMs(level, 650, inventoryRef.current, isTransformedRef.current, wasFullBeforeMove)
      : ACTION_ANIM_MS;

    const isCaveOrWalled = Boolean(level.mechanics.isCaveType || level.mechanics.hasWalls);
    let newPath: Waypoint[];
    if (alreadyAtCamp) {
      newPath = [{ x: lastPos.x, y: lastPos.y, depth: effectiveCampPos.depth || 3, zone: 1 }];
    } else {
      newPath = navigateTo(effectiveCampPos.x, effectiveCampPos.y, 1, effectiveCampPos.depth || 3, false);
      if (!newPath || newPath.length === 0) {
        if (isCaveOrWalled) return;
        newPath = [{ x: effectiveCampPos.x, y: effectiveCampPos.y, depth: effectiveCampPos.depth || 3, zone: 1 }];
      }
    }

    if (isDivingLevel(level)) setMoveDurationMs(swimDuration);

    if (dolphinStateRef.current === 'idle_deep') {
      startDolphinReturn(false);
    }
    setAttachedEntityId(null);
    saveHistory();

    const finalPos = newPath[newPath.length - 1];
    const applyCampArrival = () => {
      if (itemToDrop) {
        if (chestConfig.enabled) {
          const storeRes = storeItemInCampChest(
            inventoryRef.current,
            stateRefs.current.campItems || [],
            itemToDrop,
            effectiveCampPos,
            false
          );
          if (storeRes.changed) {
            inventoryRef.current = storeRes.nextInventory;
            setInventory(storeRes.nextInventory);
            setCampItems(storeRes.nextCampItems);
          }
        } else {
          const nextInv = [...inventoryRef.current];
          const idx = nextInv.indexOf(itemToDrop);
          if (idx > -1) nextInv.splice(idx, 1);
          inventoryRef.current = nextInv;
          setInventory(nextInv);
          const offsetX = effectiveCampPos.x + (Math.random() * 14 - 7);
          const offsetY = effectiveCampPos.y + (useIsotropic ? (Math.random() * 8 + 4) : (Math.random() * 8 - 4));
          setCampItems(prev => [...prev, { id: itemToDrop, x: offsetX, y: offsetY, uid: Date.now() + Math.random() }]);
        }
        setSelectedItemTypes([]);
      }
      setIsAnimatingLoot(false);
      if (level.mechanics.hasAir) {
        const landedPos = finalPos || lastPos;
        if (isAtAirRefillZone(level, landedPos, effectiveCampPos)) {
          revertMermanOnSurface();
          airRef.current = maxAir;
          setAir(maxAir);
        } else if (!alreadyAtCamp) {
          handlePostActionAir(landedPos.y, false, {
            nextInventory: inventoryRef.current,
            wasFullBeforeMove,
            preMoveItemCount,
            dropPos: landedPos
          });
        }
      }
      if (level.id === 'ninja_garden' && finalPos) {
        updateGardenAdaptationAt(finalPos, stateRefs.current.litBraziers, lastPos, stateRefs.current.litBraziers);
      }
      if (chestConfig.enabled && (openChestOnArrival || (!itemToDrop && !level.mechanics.hasAir))) {
        setIsCampChestOpen(true);
      }
    };

    if (isCaveOrWalled && newPath.length > 1) {
      if (lastPos && finalPos && (lastPos.x !== finalPos.x || lastPos.y !== finalPos.y)) {
        triggerAirLossBubbles(lastPos.x, lastPos.y, wasFullBeforeMove);
      }
      const completed = await walkWaypointsStepByStep(newPath, lastPos, wasFullBeforeMove);
      if (!completed) return;
      applyCampArrival();
      return;
    }

    setIsAnimatingLoot(true);
    if (lastPos && finalPos && (lastPos.x !== finalPos.x || lastPos.y !== finalPos.y)) {
      triggerAirLossBubbles(lastPos.x, lastPos.y, wasFullBeforeMove);
      maybeTriggerWaterSplash(lastPos, finalPos);
    }

    setPathHistory(prev => {
      if (lastPos && finalPos && lastPos.x === finalPos.x && lastPos.y === finalPos.y) return prev;
      return [...prev, ...newPath];
    });

    scheduleTimeout(applyCampArrival, swimDuration);
  };

  const handleCampClick = (e: MouseEvent) => goToCamp(e, false);
  const handleOpenCampChest = (e: MouseEvent) => goToCamp(e, true);

  const spawnAutoDroppedItems = (
    itemId: string,
    count: number,
    anchorPos: PathHistoryPoint | Point2D,
    towardPos?: Point2D
  ) => {
    const safeCount = Math.max(1, Math.floor(count || 1));
    const baseY = level.id === 'underground'
      ? Math.max(2, Math.min(98.5, anchorPos.y))
      : anchorPos.y;
    const baseX = anchorPos.x;
    const nudgeDx = towardPos ? Math.max(-2.5, Math.min(2.5, (towardPos.x - baseX) * 0.25)) : 0;
    const nudgeDy = towardPos ? Math.max(-1.8, Math.min(1.8, (towardPos.y - baseY) * 0.25)) : 0;
    const anchorZone = 'zone' in anchorPos && typeof anchorPos.zone === 'number'
      ? anchorPos.zone
      : inferTargetZone(level, baseX, baseY, pathHistory[pathHistory.length - 1]?.zone || 1, puzzle?.geometry);

    const existing = stateRefs.current.campItems || [];
    const newDrops: CampItemState[] = [];
    const batchTs = Date.now();

    for (let i = 0; i < safeCount; i++) {
      const fanX = safeCount > 1 ? (i - (safeCount - 1) / 2) * 4.5 : 0;
      let dropX = baseX + nudgeDx + fanX;
      let dropY = baseY + nudgeDy;

      const allPlaced = [...existing, ...newDrops];
      if (allPlaced.some(ci => Math.hypot(ci.x - dropX, ci.y - dropY) < 3)) {
        dropX += (i % 2 === 0 ? 3.5 : -3.5);
        dropY += 1.2;
      }

      if (level.id === 'underground') {
        dropY = Math.max(2, Math.min(98.5, dropY));
        const bounds = getCorridorBounds(dropY, CAVE_WALL_VERTICES, dropX >= 50);
        const minSafe = bounds.xLeft + 3;
        const maxSafe = bounds.xRight - 3;
        dropX = minSafe <= maxSafe
          ? Math.max(minSafe, Math.min(maxSafe, dropX))
          : (bounds.xLeft + bounds.xRight) * 0.5;
      } else if (!useIsotropic) {
        dropX = Math.max(6, Math.min(94, dropX));
      }

      newDrops.push({
        uid: `drop_${batchTs}_${i}_${Math.random().toString(36).slice(2, 7)}`,
        id: itemId,
        x: dropX,
        y: dropY,
        zone: anchorZone
      });
    }

    setCampItems(prev => [...prev, ...newDrops]);
  };

  const handleCampItemClick = async (e: MouseEvent, campItem: CampItemState) => {
    e.stopPropagation();
    if (isVictorious || isDemonstrating || isAnimatingLoot || isRefillingAir || alertEntityId === 'out_of_air' || outOfAirModal || fishingCatch) return;

    const { fits } = canFitInInventory(inventoryRef.current, [], campItem.id);
    if (!fits) {
      triggerInventoryFullAlert(campItem.uid);
      return;
    }

    const preMoveItemCount = inventoryRef.current.length;
    const wasFullBeforeMove = isHeavyDivingLoad(level, inventoryRef.current, isTransformedRef.current);
    const swimDuration = isDivingLevel(level)
      ? getDivingMoveDurationMs(level, 650, inventoryRef.current, isTransformedRef.current, wasFullBeforeMove)
      : ACTION_ANIM_MS;

    const isCaveOrWalled = Boolean(level.mechanics.isCaveType || level.mechanics.hasWalls);
    const lastPos = pathHistory[pathHistory.length - 1];
    const currentZone = lastPos?.zone || 1;
    const targetZone = campItem.zone ?? inferTargetZone(level, campItem.x, campItem.y, currentZone, puzzle?.geometry);
    let newPath = navigateTo(campItem.x, campItem.y, targetZone, level.campPos.depth || 3, false);
    if (!newPath || newPath.length === 0) {
      if (isCaveOrWalled) {
        const distToItem = lastPos ? Math.hypot(campItem.x - lastPos.x, campItem.y - lastPos.y) : Infinity;
        if (distToItem > 8) return;
        newPath = [{ x: lastPos.x, y: lastPos.y, depth: level.campPos.depth || 3, zone: targetZone }];
      } else {
        newPath = [{ x: campItem.x, y: campItem.y, depth: level.campPos.depth || 3, zone: targetZone }];
      }
    }

    if (isDivingLevel(level)) setMoveDurationMs(swimDuration);

    if (dolphinStateRef.current === 'idle_deep') {
      startDolphinReturn(false);
    }
    setAttachedEntityId(null);
    saveHistory();

    const finalPos = newPath[newPath.length - 1];
    const applyCampItemPickup = () => {
      setCampItems(prev => prev.filter(i => i.uid !== campItem.uid));
      const nextInv = [...inventoryRef.current, campItem.id];
      inventoryRef.current = nextInv;
      setInventory(nextInv);
      setIsAnimatingLoot(false);
      if (level.mechanics.hasAir) {
        handlePostActionAir(campItem.y, false, {
          nextInventory: nextInv,
          wasFullBeforeMove,
          dropPos: { x: finalPos.x, y: finalPos.y }
        });
      }
    };

    if (level.mechanics.isCaveType && newPath.length > 1) {
      if (lastPos && finalPos && (lastPos.x !== finalPos.x || lastPos.y !== finalPos.y)) {
        triggerAirLossBubbles(lastPos.x, lastPos.y, wasFullBeforeMove);
      }
      const completed = await walkWaypointsStepByStep(newPath, lastPos, wasFullBeforeMove);
      if (!completed) return;
      applyCampItemPickup();
      return;
    }

    setIsAnimatingLoot(true);
    if (lastPos && finalPos && (lastPos.x !== finalPos.x || lastPos.y !== finalPos.y)) {
      triggerAirLossBubbles(lastPos.x, lastPos.y, wasFullBeforeMove);
      maybeTriggerWaterSplash(lastPos, finalPos);
    }

    setPathHistory(prev => {
      if (lastPos && finalPos && lastPos.x === finalPos.x && lastPos.y === finalPos.y) return prev;
      return [...prev, ...newPath];
    });

    scheduleTimeout(applyCampItemPickup, swimDuration);
  };

  const triggerAirPocketBlocked = useCallback(() => {
    setSelectedItemTypes([]);
    setSelectedEntityId(null);
    setSelectedRockSegment(null);
    const curPos = pathHistory[pathHistory.length - 1];
    const isSw2 = level.id === 'shipwreck_v2';
    const targetY = isSw2 ? AIR_POCKET_Y_V2 : AIR_POCKET_Y;
    const bounceTarget = isSw2 ? SHIPWRECK_V2_AIR_BOUNCE_POS : { x: 80, y: 37, zone: 4 };
    const shouldApproach = isSw2
      ? Boolean(curPos && !isInShipwreckV2AirPocket(curPos.x, curPos.y))
      : Boolean(curPos && curPos.y > targetY + 1);
    if (shouldApproach && curPos) {
      const approachPath = navigateTo(bounceTarget.x, bounceTarget.y, bounceTarget.zone, 3, false);
      if (isSw2 && approachPath && approachPath.length > 1) {
        setAlertEntityId('air_pocket_blocked');
        const wasFull = isHeavyDivingLoad(level, inventoryRef.current, isTransformedRef.current);
        void walkWaypointsStepByStep(approachPath, curPos, wasFull).then((completed) => {
          if (!completed) return;
          setIsAnimatingLoot(false);
          triggerWaterSplash(bounceTarget.x, targetY, 'bounce');
          scheduleTimeout(() => {
            setAlertEntityId(prev => (prev === 'air_pocket_blocked' ? null : prev));
          }, 1800);
        });
        return;
      }
      if (approachPath && approachPath.length > 0) {
        setPathHistory(prev => [...prev, ...approachPath]);
      }
    }
    triggerWaterSplash(bounceTarget.x, targetY, 'bounce');
    setAlertEntityId('air_pocket_blocked');
    scheduleTimeout(() => {
      setAlertEntityId(prev => (prev === 'air_pocket_blocked' ? null : prev));
    }, 1800);
  }, [level, pathHistory, navigateTo, walkWaypointsStepByStep, scheduleTimeout, triggerWaterSplash]);

  const triggerNinjaScatter = useCallback((excludeSpotIds: string[] = [], extraDecoySpot?: { x: number; y: number } | null) => {
    if (!puzzle || level.id !== 'ninja_garden') return;
    const unfoundIds = puzzle.puzzleEntities
      .filter(e => e.id.startsWith('ninja_') && !ninjaFoundRef.current.includes(e.id) && !stateRefs.current.defeated.includes(e.id))
      .map(e => e.id);
    if (unfoundIds.length === 0) return;

    ninjaScatterNonceRef.current += 1;
    const activePolys = computeBrazierLightPolygons(stateRefs.current.litBraziers, ninjaObstacleSegments, GARDEN_SCREENS);
    const { nextSlotMap, vanishGhosts } = scatterHiddenNinjas(
      unfoundIds,
      ninjaSlotsRef.current,
      activePolys,
      `${puzzle.seed || 'ng'}_scatter_${ninjaScatterNonceRef.current}`,
      excludeSpotIds,
      GARDEN_SCREENS
    );
    setNinjaHidingSlots(nextSlotMap);
    setNinjaVanishGhosts(vanishGhosts);
    const nextHideUntil = Date.now() + 1800;
    const hideMap: Record<string, number> = {};
    unfoundIds.forEach(id => { hideMap[id] = nextHideUntil; });
    setNinjaHideUntilMap(hideMap);
    scheduleTimeout(() => setNinjaVanishGhosts(prev => (prev === vanishGhosts ? [] : prev)), 1150);

    if (resolvedNinjaGardenSettings.hasKawarimiDecoy) {
      const decoyPoints = [
        ...(extraDecoySpot ? [extraDecoySpot] : []),
        ...vanishGhosts.slice(0, 2).map(g => ({ x: g.x, y: g.y }))
      ];
      const nextLogs = decoyPoints.map((pt, idx) => ({
        id: `log_${ninjaScatterNonceRef.current}_${idx}`,
        x: pt.x,
        y: pt.y
      }));
      setNinjaDecoyLogs(nextLogs);
      scheduleTimeout(() => setNinjaDecoyLogs(prev => (prev === nextLogs ? [] : prev)), 2200);
    }
  }, [puzzle, level.id, ninjaObstacleSegments, resolvedNinjaGardenSettings.hasKawarimiDecoy, scheduleTimeout]);

  const updateGardenAdaptationAt = useCallback((
    pos: Point2D,
    nextBraziers: readonly string[],
    prevPos?: Point2D,
    prevBraziers?: readonly string[]
  ) => {
    if (level.id !== 'ninja_garden') return;
    const polys = computeBrazierLightPolygons(nextBraziers, ninjaObstacleSegments, GARDEN_SCREENS);
    const inLight = isPointInBrazierLight(pos, polys, GARDEN_SCREENS);
    if (inLight) {
      setNinjaAdaptationMoves(0);
      return;
    }
    if (prevPos && prevBraziers) {
      const prevPolys = computeBrazierLightPolygons(prevBraziers, ninjaObstacleSegments, GARDEN_SCREENS);
      if (isPointInBrazierLight(prevPos, prevPolys, GARDEN_SCREENS)) {
        // Stepping out of or extinguishing light starts eyes dazzled at 0
        setNinjaAdaptationMoves(0);
        return;
      }
    }
    setNinjaAdaptationMoves(prev => Math.min(resolvedNinjaGardenSettings.adaptMoves, prev + 1));
  }, [level.id, ninjaObstacleSegments, resolvedNinjaGardenSettings.adaptMoves]);

  // Gentle passive dark-adaptation recovery when standing quietly in moonlight/shadows outside Tōrō light
  useEffect(() => {
    if (level.id !== 'ninja_garden') return;
    if (ninjaAdaptationMoves >= resolvedNinjaGardenSettings.adaptMoves) return;
    if (isNinjaHeroWalking || isAnimatingLoot) return;
    if (typeof process !== 'undefined' && process.env?.NODE_ENV === 'test') return;
    const curPos = pathHistory[pathHistory.length - 1];
    if (curPos && isPointInBrazierLight(curPos, ninjaBrazierPolys, GARDEN_SCREENS)) return;
    const timer = window.setTimeout(() => {
      setNinjaAdaptationMoves(prev => Math.min(resolvedNinjaGardenSettings.adaptMoves, prev + 1));
    }, 6500);
    return () => window.clearTimeout(timer);
  }, [level.id, ninjaAdaptationMoves, resolvedNinjaGardenSettings.adaptMoves, isNinjaHeroWalking, isAnimatingLoot, pathHistory, ninjaBrazierPolys]);

  // Occasional autonomous nocturnal critter movement (natural garden life & subtle misdirection)
  useEffect(() => {
    if (level.id !== 'ninja_garden' || isVictorious || Boolean(ninjaSurrenderOffer)) return;
    if (typeof process !== 'undefined' && process.env?.NODE_ENV === 'test') return;
    const timer = window.setInterval(() => {
      const current = ninjaCrittersRef.current;
      if (current.length === 0) return;
      ninjaScatterNonceRef.current += 1;
      const picked = current[ninjaScatterNonceRef.current % current.length];
      setNinjaCritters(prev =>
        hopCritters(prev, `critter_auto_${ninjaScatterNonceRef.current}`, picked.id, {
          startled: false,
          nowMs: Date.now()
        })
      );
    }, 7600);
    return () => window.clearInterval(timer);
  }, [level.id, isVictorious, ninjaSurrenderOffer]);

  // Realistic randomized multi-stroke storm lightning flash (1-4 return strokes, irregular cadence)
  useEffect(() => {
    if (level.id !== 'ninja_garden' || isVictorious || !puzzle || ninjaPortalCutsceneStage !== 'idle') return;
    if (typeof process !== 'undefined' && process.env?.NODE_ENV === 'test') return;
    const shrines = puzzle.puzzleEntities.filter(e => e.id.startsWith('shrine_'));
    const restoredCount = shrines.filter(s => defeated.includes(s.id)).length;
    const isRainingNow = restoredCount < Math.min(2, Math.max(1, shrines.length));
    let nextTimer: number | null = null;
    let tickTimer: number | null = null;
    let cancelled = false;

    const scheduleNext = () => {
      if (cancelled) return;
      const delayMs = computeNextLightningDelayMs(isRainingNow);
      nextTimer = window.setTimeout(() => {
        if (!cancelled) triggerMultiStrokeFlash();
      }, delayMs);
    };

    const triggerMultiStrokeFlash = () => {
      const profile = generateLightningFlashProfile();
      const startedAt = Date.now();
      setNinjaLightningActive(true);
      setNinjaLightningIntensity(computeLightningFlashIntensity(0, profile));

      // Scotopic photostress: bright storm flash momentarily bumps eye adaptation down 1 step when in darkness
      const curPos = stateRefs.current.pathHistory[stateRefs.current.pathHistory.length - 1];
      const polys = computeBrazierLightPolygons(stateRefs.current.litBraziers, ninjaObstacleSegments, GARDEN_SCREENS);
      const inLanternLight = curPos ? isPointInBrazierLight(curPos, polys, GARDEN_SCREENS) : false;
      if (!inLanternLight && ninjaAdaptRef.current > 0) {
        setNinjaAdaptationMoves(prev => Math.max(0, prev - 1));
      }

      if (tickTimer !== null) window.clearInterval(tickTimer);
      tickTimer = window.setInterval(() => {
        const elapsed = Date.now() - startedAt;
        const intensity = computeLightningFlashIntensity(elapsed, profile);
        if (elapsed >= profile.totalDurationMs || intensity <= 0) {
          setNinjaLightningIntensity(0);
          setNinjaLightningActive(false);
          if (tickTimer !== null) {
            window.clearInterval(tickTimer);
            tickTimer = null;
          }
          scheduleNext();
        } else {
          setNinjaLightningIntensity(intensity);
        }
      }, 16);
    };

    scheduleNext();
    return () => {
      cancelled = true;
      if (nextTimer !== null) window.clearTimeout(nextTimer);
      if (tickTimer !== null) window.clearInterval(tickTimer);
    };
  }, [level.id, isVictorious, puzzle, defeated, ninjaObstacleSegments, ninjaPortalCutsceneStage]);

  const handleTriggerGardenSweep = () => {
    if (level.id !== 'ninja_garden' || isVictorious || Boolean(ninjaSurrenderOffer) || ninjaSweepActive || ninjaSweepCoolingDown) return;
    setNinjaSweepActive(true);
    scheduleTimeout(() => {
      setNinjaSweepActive(false);
      setNinjaSweepCoolingDown(true);
      scheduleTimeout(() => setNinjaSweepCoolingDown(false), SWEEP_COOLDOWN_MS);
    }, SWEEP_DURATION_MS);
  };

  const handleMoveToGardenBrazier = (brazier: GardenBrazierSpec, _e: MouseEvent) => {
    if (level.id !== 'ninja_garden' || isVictorious || isAnimatingLoot || isDemonstrating || Boolean(ninjaSurrenderOffer)) return;
    saveHistory();
    const lastPos = pathHistory[pathHistory.length - 1] || effectiveCampPos;
    walkNinjaGardenNonBlocking(lastPos, brazier, brazier.zone, (arrivedPt) => {
      const currentBraziers = stateRefs.current.litBraziers;
      updateGardenAdaptationAt(arrivedPt, currentBraziers, lastPos, currentBraziers);
    });
  };

  const handleToggleGardenBrazier = async (brazier: GardenBrazierSpec, _e: MouseEvent) => {
    if (level.id !== 'ninja_garden' || isVictorious || isAnimatingLoot || isDemonstrating || Boolean(ninjaSurrenderOffer)) return;
    saveHistory();
    const lastPos = pathHistory[pathHistory.length - 1] || effectiveCampPos;
    walkNinjaGardenNonBlocking(lastPos, brazier, brazier.zone, (arrivedPt) => {
      const prevBraziers = stateRefs.current.litBraziers;
      const alreadyLit = prevBraziers.includes(brazier.id);
      const nextBraziers = alreadyLit
        ? prevBraziers.filter(id => id !== brazier.id)
        : [...prevBraziers, brazier.id];
      setLitBraziers(nextBraziers);
      updateGardenAdaptationAt(
        arrivedPt,
        nextBraziers,
        arrivedPt,
        prevBraziers
      );

      if (!alreadyLit && puzzle) {
        const nextPolys = computeBrazierLightPolygons(nextBraziers, ninjaObstacleSegments, GARDEN_SCREENS);
        const unfoundIds = puzzle.puzzleEntities
          .filter(e => e.id.startsWith('ninja_') && !ninjaFoundRef.current.includes(e.id) && !stateRefs.current.defeated.includes(e.id))
          .map(e => e.id);
        if (unfoundIds.length > 0) {
          ninjaScatterNonceRef.current += 1;
          const { fledIds, nextSlotMap, vanishGhosts } = fleeNinjasFromLight(
            unfoundIds,
            ninjaSlotsRef.current,
            nextPolys,
            `${puzzle.seed || 'ng'}_flee_${ninjaScatterNonceRef.current}`,
            GARDEN_SCREENS
          );
          if (fledIds.length > 0) {
            setNinjaHidingSlots(nextSlotMap);
            setNinjaVanishGhosts(vanishGhosts);
            const until = Date.now() + 1500;
            setNinjaHideUntilMap(prev => {
              const copy = { ...prev };
              fledIds.forEach(id => { copy[id] = until; });
              return copy;
            });
            scheduleTimeout(() => setNinjaVanishGhosts(prev => (prev === vanishGhosts ? [] : prev)), 1350);
          }
        }
      }
    });
  };

  const handleCatchGardenNinja = (ninja: PuzzleEntity, spot: HidingSpotSpec, _e: MouseEvent) => {
    if (level.id !== 'ninja_garden' || isVictorious || isAnimatingLoot || isDemonstrating || Boolean(ninjaSurrenderOffer)) return;
    if (ninjaFoundRef.current.includes(ninja.id) || defeated.includes(ninja.id)) return;

    const lastPos = pathHistory[pathHistory.length - 1] || effectiveCampPos;
    const spotInLight = isPointInBrazierLight(spot, ninjaBrazierPolys, GARDEN_SCREENS);
    const sweepPolyNow = ninjaSweepActiveRef.current
      ? computeSweepLightPolygon(lastPos, ninjaObstacleSegments, GARDEN_SCREENS)
      : null;
    const spotInSweep = Boolean(
      sweepPolyNow && isPointInVisibilityPolygon({ x: spot.x, y: spot.y * GARDEN_SCREENS }, sweepPolyNow)
    );
    const clickNow = Date.now();
    const peekDurMs = resolvedNinjaGardenSettings.glintDurationMs + 1450;
    const heroTooClose = isHeroTooCloseToSpot(lastPos, spot, GARDEN_SCREENS);
    const peekPhase = getNinjaPeekPhase(
      ninja.id,
      spot,
      clickNow,
      ninjaHideUntilRef.current[ninja.id] || 0,
      spotInLight,
      peekDurMs,
      resolvedNinjaGardenSettings.glintIntervalMs,
      spotInSweep,
      heroTooClose
    );
    const peekGracePhase = getNinjaPeekPhase(
      ninja.id,
      spot,
      Math.max(0, clickNow - 260),
      ninjaHideUntilRef.current[ninja.id] || 0,
      spotInLight,
      peekDurMs,
      resolvedNinjaGardenSettings.glintIntervalMs,
      spotInSweep,
      heroTooClose
    );
    const isPeekingNow =
      peekPhase.state === 'peeking' ||
      peekPhase.state === 'exposed_light' ||
      peekGracePhase.state === 'peeking';

    const nextAdapt = spotInLight
      ? 0
      : Math.min(resolvedNinjaGardenSettings.adaptMoves, ninjaAdaptRef.current + 1);

    const catchable = isNinjaCatchableAtSpot(
      spot,
      ninjaBrazierPolys,
      nextAdapt,
      resolvedNinjaGardenSettings.adaptMoves,
      isPeekingNow,
      GARDEN_SCREENS,
      spotInSweep
    );

    saveHistory();
    const heroApproachX = Math.max(8, Math.min(92, spot.x + (spot.x > 50 ? -6.5 : 6.5)));
    const heroApproachPt = { x: heroApproachX, y: spot.y, depth: 3, zone: spot.zone };
    walkNinjaGardenNonBlocking(lastPos, heroApproachPt, spot.zone, () => {
      if (ninjaFoundRef.current.includes(ninja.id) || stateRefs.current.defeated.includes(ninja.id)) return;
      setNinjaAdaptationMoves(nextAdapt);

      if (!catchable) {
        const reason =
          spot.kind === 'behind' && spotInLight
            ? 'bright'
            : !isPeekingNow
              ? 'hidden'
              : 'adapting';
        setNinjaSpookReason(reason);
        setNinjaSpookedSpotId(spot.id);
        const spookId = ++ninjaSpookNonceRef.current;
        scheduleTimeout(() => {
          if (ninjaSpookNonceRef.current !== spookId) return;
          setNinjaSpookedSpotId(null);
          setNinjaSpookReason(null);
        }, 1050);
        if (reason === 'adapting') {
          const until = Date.now() + 1400;
          setNinjaHideUntilMap(prev => ({ ...prev, [ninja.id]: until }));
        }
        return;
      }

      // Caught! Cutscene zoom in -> ninja steps out -> bows & presents truthful offer (player clicks to accept)
      setCinematicZoom({
        scale: 1.65,
        worldX: (spot.x + heroApproachX) * 0.5,
        worldY: spot.y,
        durationMs: 550
      });
      setNinjaSurrenderOffer({
        ninjaId: ninja.id,
        spotId: spot.id,
        x: spot.x,
        y: spot.y,
        stage: 'stepping_out',
        requires: ninja.requires || [],
        reward: ninja.reward || null,
        isDirectGift: !ninja.requires || ninja.requires.length === 0
      });

      scheduleTimeout(() => {
        setNinjaSurrenderOffer(prev => (
          prev && prev.ninjaId === ninja.id ? { ...prev, stage: 'bowing_offer' } : prev
        ));
      }, 450);
    });
  };

  const handleAcceptNinjaOffer = (_e: MouseEvent) => {
    const offer = ninjaSurrenderOffer;
    if (!offer || offer.stage !== 'bowing_offer' || !puzzle) return;

    const caughtEnt = puzzle.puzzleEntities.find(ent => ent.id === offer.ninjaId);
    const destX = (caughtEnt?.meditateX as number | undefined) ?? caughtEnt?.x ?? 12;
    const destY = (caughtEnt?.meditateY as number | undefined) ?? caughtEnt?.y ?? 80;
    const isDirectGift = !caughtEnt?.requires || caughtEnt.requires.length === 0;

    setNinjaSurrenderOffer(null);
    setCinematicZoom(null);

    const nextFound = ninjaFoundRef.current.includes(offer.ninjaId)
      ? ninjaFoundRef.current
      : [...ninjaFoundRef.current, offer.ninjaId];
    ninjaFoundRef.current = nextFound;
    setNinjaFoundIds(nextFound);

    if (isDirectGift) {
      const nextDefeated = stateRefs.current.defeated.includes(offer.ninjaId)
        ? stateRefs.current.defeated
        : [...stateRefs.current.defeated, offer.ninjaId];
      stateRefs.current.defeated = nextDefeated;
      setDefeated(nextDefeated);

      const giftItem = caughtEnt?.reward || 'banded_basalt';
      const giftDef = level.items.find(it => it.id === giftItem);
      const nextInv = [...inventoryRef.current, giftItem];
      inventoryRef.current = nextInv;
      setInventory(nextInv);

      setFlyingItem({ itemId: giftItem, emoji: giftDef?.emoji || '🪨', x: offer.x, y: offer.y, zIndex: 216 });
      scheduleTimeout(() => setFlyingItem(null), 500);
    }

    // Caught ninja walks slowly with animated sprite to their nearby Meditation Cushion
    const walkWaypoints = computeGardenWalkPath(
      { x: offer.x, y: offer.y },
      { x: destX, y: destY },
      GARDEN_SCREENS
    );
    const walkDist = Math.hypot(destX - offer.x, (destY - offer.y) * GARDEN_SCREENS);
    const walkDurationMs = Math.min(3600, Math.max(1500, Math.round(walkDist * 85)));
    const walkEntry: NinjaWalkOffState = {
      ninjaId: offer.ninjaId,
      fromX: offer.x,
      fromY: offer.y,
      toX: destX,
      toY: destY,
      waypoints: walkWaypoints.length > 0 ? walkWaypoints : undefined,
      startedAt: Date.now(),
      durationMs: walkDurationMs
    };
    setNinjaWalkOffs(prev => [...prev, walkEntry]);
    scheduleTimeout(() => {
      setNinjaWalkOffs(prev => prev.filter(w => w.ninjaId !== offer.ninjaId));
    }, walkDurationMs + 50);
  };

  const handleClickGardenCritter = (critter: NinjaCritterState, _e: MouseEvent) => {
    if (level.id !== 'ninja_garden' || isVictorious || isAnimatingLoot || isDemonstrating || Boolean(ninjaSurrenderOffer)) return;
    saveHistory();
    const perch = CRITTER_PERCHES.find(p => p.id === critter.perchId);
    const lastPos = pathHistory[pathHistory.length - 1] || effectiveCampPos;
    const triggerHop = () => {
      ninjaScatterNonceRef.current += 1;
      setNinjaCritters(prev =>
        hopCritters(prev, `critter_hop_${ninjaScatterNonceRef.current}`, critter.id, {
          startled: true,
          nowMs: Date.now()
        })
      );
    };
    if (perch) {
      const heroApproachX = perch.x + (perch.x > 50 ? -6.5 : 6.5);
      const approachPt = { x: heroApproachX, y: perch.y, depth: 3, zone: 1 };
      walkNinjaGardenNonBlocking(lastPos, approachPt, 1, (arrivedPt) => {
        updateGardenAdaptationAt(arrivedPt, stateRefs.current.litBraziers, lastPos, stateRefs.current.litBraziers);
        triggerHop();
      });
    } else {
      triggerHop();
    }
  };

  const walkToGardenGong = (onArrive?: () => void) => {
    saveHistory();
    const lastPos = pathHistory[pathHistory.length - 1] || effectiveCampPos;
    const approachPt = { x: TEMPLE_GONG_POS.x + (lastPos.x < TEMPLE_GONG_POS.x ? -5 : 5), y: TEMPLE_GONG_POS.y + 3, depth: 3, zone: 1 };
    walkNinjaGardenNonBlocking(lastPos, approachPt, 1, (arrivedPt) => {
      updateGardenAdaptationAt(arrivedPt, stateRefs.current.litBraziers, lastPos, stateRefs.current.litBraziers);
      onArrive?.();
    });
  };

  const handleMoveToGardenGong = () => {
    if (level.id !== 'ninja_garden' || isVictorious || isAnimatingLoot || isDemonstrating || isCutsceneActive || Boolean(ninjaSurrenderOffer)) return;
    walkToGardenGong();
  };

  const handleRingGardenGong = () => {
    if (level.id !== 'ninja_garden' || isVictorious || isAnimatingLoot || isDemonstrating || isCutsceneActive || ninjaBellCoolingDown) return;
    walkToGardenGong(() => {
      const now = Date.now();
      setNinjaBellRippleAt(now);
      setNinjaBellCoolingDown(true);
      scheduleTimeout(() => setNinjaBellRippleAt(prev => (prev === now ? null : prev)), 1550);
      scheduleTimeout(() => setNinjaBellCoolingDown(false), 2200);
      triggerNinjaScatter();
    });
  };

  const handleCellClick = async (e: MouseEvent, targetX: number, targetY: number) => {
    e.stopPropagation();
    if (isVictorious || isDemonstrating || isAnimatingLoot || isCutsceneActive || isRefillingAir || alertEntityId === 'out_of_air' || outOfAirModal || fishingCatch) return;

    if (screens > 1 || screensX > 1 || useIsotropic || level.id === 'ninja_garden' || level.mechanics.allowFreeMovement) {
      const effectiveWorldH = level.id === 'underground' ? Math.max(worldHeight, 295) : worldHeight;
      let isValidClick = true;
      let effectiveTargetX = targetX;
      let effectiveTargetY = targetY;
      let darkStepClamped = false;

      if (level.id === 'ninja_garden') {
        if (inspectedPortalSection !== null) {
          setInspectedPortalSection(null);
          return;
        }
        const curPos = pathHistory[pathHistory.length - 1] || effectiveCampPos;
        if (
          targetY < 4.5 ||
          targetX < 6.5 ||
          targetX > 93.5 ||
          isPointInGardenWallOrPond({ x: targetX, y: targetY })
        ) {
          // Outer courtyard wall/fence, terrace retaining walls, and Koi Pond water are impassable
          isValidClick = false;
        } else {
          const darkStep = clampGardenDarkStep(
            { x: targetX, y: targetY },
            curPos,
            ninjaBrazierPolys,
            ninjaSweepPoly,
            ninjaAdaptationMoves,
            resolvedNinjaGardenSettings.adaptMoves,
            ninjaLightningActive,
            GARDEN_SCREENS
          );
          effectiveTargetX = darkStep.point.x;
          effectiveTargetY = darkStep.point.y;
          darkStepClamped = darkStep.clamped;
        }
      }

      let hasCaveReveal = true;
      if (level.mechanics.isCaveType && polyPoints) {
        const testPt = { x: targetX, y: targetY * yScale };
        const inCurrentLight =
          isPointInVisibilityPolygon(testPt, polyPoints) ||
          extraLightPolygons.some(lp => isPointInVisibilityPolygon(testPt, lp.polygon));
        const inExploredFog =
          caveDarknessMode === 'fog' &&
          exploredPolygonPointsList.some((pts) => (
            pts.length >= 3 && isPointInVisibilityPolygon(testPt, pts)
          ));
        hasCaveReveal = caveDarknessMode === 'revealed' || inCurrentLight || inExploredFog;
      }

      if (level.id === 'shipwreck_v2') {
        if (isInsideShipwreckV2HullShell(targetX, targetY)) {
          isValidClick = false;
        } else if (isInsideShipwreckV2Hull(targetX, targetY)) {
          const curPos = pathHistory[pathHistory.length - 1];
          const testPt = { x: targetX, y: targetY * yScale };
          const inCurrentLight =
            Boolean(polyPoints && isPointInVisibilityPolygon(testPt, polyPoints)) ||
            extraLightPolygons.some(lp => isPointInVisibilityPolygon(testPt, lp.polygon));
          const inExploredFog = exploredPolygonPointsList.some((pts) => (
            pts.length >= 3 && isPointInVisibilityPolygon(testPt, pts)
          ));
          const nearAndClear = Boolean(
            curPos &&
            Math.hypot(targetX - curPos.x, targetY - curPos.y) <= 26 &&
            !checkCollision(curPos, { x: targetX, y: targetY }, wallSegments)
          );
          if (!inCurrentLight && !inExploredFog && !nearAndClear) {
            isValidClick = false;
          }
        }
      }

      const resolveBreachClick = () =>
        level.mechanics.isCaveType && puzzle
          ? findSegmentedRockBreachTarget({
              lastPos: pathHistory[pathHistory.length - 1],
              targetX,
              targetY,
              puzzleEntities: puzzle.puzzleEntities,
              defeated,
              caveWallVertices: useIsotropic ? null : CAVE_WALL_VERTICES,
              obstacleSegments,
              obstaclePolygons,
              worldWidth,
              worldHeight: effectiveWorldH,
              yScale,
              useIsotropic,
              levelId: level.id
            })
          : null;

      let directPeekBreach = null;
      if ((!isValidClick || (level.mechanics.isCaveType && !hasCaveReveal)) && level.mechanics.isCaveType && puzzle) {
        const candidateBreach = resolveBreachClick();
        if (
          candidateBreach &&
          candidateBreach.intent === 'peek' &&
          (!visibleEntitiesSet || visibleEntitiesSet.has(candidateBreach.rock.id))
        ) {
          directPeekBreach = candidateBreach;
          isValidClick = true;
        }
      }

      const indicatorId = Date.now();
      const indicatorX = directPeekBreach ? directPeekBreach.peepPoint.x : effectiveTargetX;
      const indicatorY = directPeekBreach ? directPeekBreach.peepPoint.y : effectiveTargetY;
      const showClickIndicator = (x: number, y: number, isValid: boolean) => {
        setClickIndicator({ x, y, isValid, id: indicatorId });
        scheduleTimeout(() => {
          setClickIndicator(prev => prev?.id === indicatorId ? null : prev);
        }, 750);
      };
      if (darkStepClamped) {
        setNinjaDarkStepCue({ x: effectiveTargetX, y: effectiveTargetY, id: indicatorId });
        scheduleTimeout(() => {
          setNinjaDarkStepCue(prev => prev?.id === indicatorId ? null : prev);
        }, 950);
      }

      if (!isValidClick) {
        showClickIndicator(indicatorX, indicatorY, false);
        return;
      }

      if ((level.id === 'shipwreck' || level.id === 'shipwreck_v2') && isTransformedRef.current && isShipwreckAirPocketPos(level.id, effectiveTargetX, effectiveTargetY)) {
        showClickIndicator(indicatorX, indicatorY, false);
        triggerAirPocketBlocked();
        return;
      }

      const preMoveItemCount = inventoryRef.current.length;
      const wasFullBeforeMove = isHeavyDivingLoad(level, inventoryRef.current, isTransformedRef.current);

      if (dolphinStateRef.current === 'idle_deep') {
        startDolphinReturn(false);
      }
      setAttachedEntityId(null);

      const currentZone = pathHistory[pathHistory.length - 1].zone || 1;
      const targetZone = inferTargetZone(level, effectiveTargetX, effectiveTargetY, currentZone, puzzle?.geometry);

      const startP = pathHistory[pathHistory.length - 1];
      let newPath = directPeekBreach
        ? directPeekBreach.path
        : navigateTo(effectiveTargetX, effectiveTargetY, targetZone, 3, false);

      if (
        newPath &&
        newPath.length > 0 &&
        level.mechanics.isCaveType &&
        polyPoints &&
        !hasCaveReveal &&
        !directPeekBreach
      ) {
        const stepLimit = Math.max(18, activeTorchRadius * 0.9);
        const clampedStep = clampCaveWaypointsToLightRadius(startP, newPath, stepLimit, yScale);
        newPath = clampedStep.waypoints;
        if (newPath.length > 0) {
          const clampedEnd = newPath[newPath.length - 1];
          effectiveTargetX = clampedEnd.x;
          effectiveTargetY = clampedEnd.y;
        }
      }

      if (!newPath || newPath.length === 0) {
        if (directPeekBreach) {
          showClickIndicator(indicatorX, indicatorY, true);
          return; // Already centered in the peek spot
        }
        const blockedBreach = resolveBreachClick();
        if (blockedBreach) {
          setClickIndicator(
            blockedBreach.path.length > 0
              ? { x: blockedBreach.peepPoint.x, y: blockedBreach.peepPoint.y, isValid: true, id: indicatorId }
              : null
          );
          if (blockedBreach.path.length > 0) {
            scheduleTimeout(() => {
              setClickIndicator(prev => prev?.id === indicatorId ? null : prev);
            }, 750);
            saveHistory();
            const completed = await walkWaypointsStepByStep(blockedBreach.path, startP, wasFullBeforeMove);
            if (!completed) return;
            setIsAnimatingLoot(false);
          }
          if (blockedBreach.intent === 'squeeze') {
            triggerSqueezeFeedback(blockedBreach.rock.id, blockedBreach.nudgePoint, blockedBreach.rock.zone);
          }
          return;
        }
        if (level.id === 'home_village' && !unlockedZones.includes(2) && targetZone === 2) {
          const trollEnt = puzzle?.puzzleEntities.find(e => e.id === 'troll');
          if (trollEnt) {
            setSelectedEntityId('troll');
            setAlertEntityId('troll');
            scheduleTimeout(() => clearAlertIfStill('troll'), ALERT_DURATION_MS);
          }
        }
        if (level.mechanics.hasWalls || level.mechanics.isCaveType) {
          showClickIndicator(targetX, targetY, false);
        }
        return;
      }

      const finalDest = newPath[newPath.length - 1];
      showClickIndicator(
        directPeekBreach ? directPeekBreach.peepPoint.x : finalDest.x,
        directPeekBreach ? directPeekBreach.peepPoint.y : finalDest.y,
        true
      );

      saveHistory();

      triggerAirLossBubbles(startP.x, startP.y, wasFullBeforeMove);

    const lastP: Point2D = newPath[newPath.length - 1];
      const onFloorArrive = () => {
        setIsAnimatingLoot(false);
        if ((level.id === 'underwater' || level.id === 'shipwreck_v2') && fishingMode === 'chase') {
          const arrivalNow = Date.now();
          const fishToSpook = schoolsOfFishRef.current.filter(f =>
            shouldSpookFishFromPoint(f, lastP, arrivalNow, isTransformedRef.current)
          );
          fishToSpook.forEach(f => spookFishById(f.id));
        }

        if (level.mechanics.hasAir) {
          handlePostActionAir(effectiveTargetY, false, { wasFullBeforeMove, dropPos: lastP });
        }
        if (level.id === 'ninja_garden') {
          updateGardenAdaptationAt(lastP, stateRefs.current.litBraziers, startP, stateRefs.current.litBraziers);
          ninjaScatterNonceRef.current += 1;
          if (ninjaScatterNonceRef.current % 3 === 0) {
            setNinjaCritters(prev => {
              if (prev.length === 0) return prev;
              const picked = prev[ninjaScatterNonceRef.current % prev.length];
              return hopCritters(prev, `critter_walk_${ninjaScatterNonceRef.current}`, picked.id, {
                startled: false,
                nowMs: Date.now()
              });
            });
          }
        }
      };

      if (level.id === 'ninja_garden') {
        walkWaypointsStepByStep(newPath, startP, wasFullBeforeMove, onFloorArrive);
        return;
      }

      const completed = await walkWaypointsStepByStep(newPath, startP, wasFullBeforeMove);
      if (!completed) return;
      onFloorArrive();
    } else {
      if (level.id === 'underwater' && Math.abs(targetY - level.campPos.y) < 5) {
        handlePostActionAir(targetY);
      }
    }
  };

  const toggleInventoryType = (itemId: string) => {
    if (isDemonstrating || isAnimatingLoot || isCutsceneActive || isRefillingAir || outOfAirModal || fishingCatch) return;
    if (chestConfig.enabled && isCampChestOpen) {
      handleStoreToCampChest(itemId, false);
      return;
    }
    setInspectedPortalSection(null);
    if (selectedItemTypes.includes(itemId)) setSelectedItemTypes(prev => prev.filter(i => i !== itemId));
    else setSelectedItemTypes(prev => [...prev, itemId]);
  };

  const getCustomEntityMovement = useCallback((ent: PuzzleEntity): CustomEntityMovement | null => {
    if (ent.id === 'sea_witch' && transformCinematic && !witchCameoActive) {
      return {
        x: transformCinematic.fromX,
        y: transformCinematic.fromY,
        rotate: 0,
        flip: transformCinematic.fromX > transformCinematic.heroX,
        isActiveMotion: false
      };
    }
    if (level.id !== 'underwater') return null;
    if (ent.id === 'dolphin_1') {
      const state = dolphinStateRef.current;

      if (state === 'diving') {
        const startY = dolphinAnimRef.current.startY || 22;
        const targetY = dolphinAnimRef.current.targetY || 58;
        const rawProg = Math.min(1, Math.max(0, (dolphinYPos - startY) / Math.max(1, targetY - startY)));
        const waveX = 50 + Math.sin(rawProg * Math.PI * 2.5) * 14;
        const isMovingLeft = Math.cos(rawProg * Math.PI * 2.5) < 0;
        const diveTilt = 28 * (isMovingLeft ? -1 : 1);
        return { x: waveX, y: dolphinYPos, rotate: diveTilt, flip: !isMovingLeft, isActiveMotion: true };
      }

      if (state === 'rising') {
        const startY = dolphinAnimRef.current.startY || 58;
        const targetY = dolphinAnimRef.current.targetY || 22;
        const rawProg = Math.min(1, Math.max(0, (startY - dolphinYPos) / Math.max(1, startY - targetY)));
        const waveX = 50 + Math.sin(rawProg * Math.PI * 2.5) * 14;
        const isMovingLeft = Math.cos(rawProg * Math.PI * 2.5) < 0;
        const riseTilt = -28 * (isMovingLeft ? -1 : 1);
        return { x: waveX, y: dolphinYPos, rotate: riseTilt, flip: !isMovingLeft, isActiveMotion: true };
      }

      if (state === 'idle_deep') {
        return { x: 50, y: 58, rotate: 0, flip: false, isActiveMotion: false };
      }

      return { x: ent.x || 50, y: ent.y || 22, rotate: 0, flip: false, isActiveMotion: false };
    }
    return null;
  }, [level.id, defeated, transformCinematic, witchCameoActive, dolphinYPos]);

  const handleInteractRef = useRef<((entity: PuzzleEntity, e: MouseEvent, segmentIndex?: number) => void) | null>(null);
  const handleInteractStable = useCallback(
    (entity: PuzzleEntity, e: MouseEvent, segmentIndex?: number) => {
      handleInteractRef.current?.(entity, e, segmentIndex);
    },
    []
  );

  const handleLightBrazier = async (brazier: CaveBrazier, e: MouseEvent) => {
    e.stopPropagation();
    if (isVictorious || isDemonstrating || isAnimatingLoot || isRefillingAir || alertEntityId === 'out_of_air' || outOfAirModal || fishingCatch) return;
    if (!puzzle) return;

    if (!unlockedZones.includes(brazier.zone)) {
      const blockingGate = puzzle.puzzleEntities.find(
        ent => ent.isGatekeeper && !defeated.includes(ent.id) && ent.unlocksZones?.includes(brazier.zone)
      );
      const blockingGateId = blockingGate?.id ?? null;
      setAlertEntityId(blockingGateId);
      scheduleTimeout(() => clearAlertIfStill(blockingGateId), ALERT_DURATION_MS);
      return;
    }

    const newPath = navigateTo(brazier.x, brazier.y, brazier.zone, 3, false);
    if (!newPath || newPath.length === 0) return;

    saveHistory();
    const lastPos = pathHistory[pathHistory.length - 1];
    const finalPos = newPath[newPath.length - 1];
    if (level.mechanics.isCaveType && newPath.length > 1) {
      const completed = await walkWaypointsStepByStep(newPath, lastPos, false);
      if (!completed) return;
      setIsAnimatingLoot(false);
      setLitBraziers(prev => (prev.includes(brazier.id) ? prev : [...prev, brazier.id]));
      return;
    }

    const moveDist = lastPos && finalPos ? Math.hypot(finalPos.x - lastPos.x, finalPos.y - lastPos.y) : 0;
    setMoveDurationMs(Math.min(700, Math.max(180, Math.round(moveDist * 14))));
    setPathHistory(prev => {
      if (lastPos && finalPos && lastPos.x === finalPos.x && lastPos.y === finalPos.y) return prev;
      return [...prev, ...newPath];
    });
    setLitBraziers(prev => (prev.includes(brazier.id) ? prev : [...prev, brazier.id]));
  };

  const handleInteract = async (entity: PuzzleEntity, e: MouseEvent, segmentIndex?: number) => {
    e.stopPropagation();
    if (isVictorious || isDemonstrating || isAnimatingLoot || isCutsceneActive || isRefillingAir || alertEntityId === 'out_of_air' || outOfAirModal || fishingCatch) return;
    if (!puzzle) return;

    const preMoveItemCount = inventoryRef.current.length;
    const wasFullBeforeMove = isHeavyDivingLoad(level, inventoryRef.current, isTransformedRef.current);
    const interactSwimDuration = isDivingLevel(level)
      ? getDivingMoveDurationMs(level, 500, inventoryRef.current, isTransformedRef.current, wasFullBeforeMove)
      : ACTION_ANIM_MS;

    if (attachedEntityId && attachedEntityId !== entity.id) setAttachedEntityId(null);
    if (dolphinStateRef.current === 'idle_deep' && entity.id !== 'dolphin_1') {
      startDolphinReturn(false);
    }

    const isReverseAccess = entity.isGatekeeper && entity.unlocksZones && entity.unlocksZones.some(z => unlockedZones.includes(z));
    let targetY = entity.y;

    if (level.id === 'underwater' && entity.id === 'dolphin_1') {
      const cm = getCustomEntityMovement(entity);
      if (cm) targetY = cm.y;
    }

    if ((level.id === 'shipwreck' || level.id === 'shipwreck_v2') && isTransformedRef.current && (entity.requiresHuman || isShipwreckAirPocketPos(level.id, entity.x, targetY))) {
      triggerAirPocketBlocked();
      return;
    }

    const witchEnt = level.mechanics.hasTransformation ? puzzle.puzzleEntities.find(ent => ent.id === 'sea_witch') : null;
    const isBlockedByTransformation = Boolean(level.id !== 'underwater' && !level.mechanics.startsTransformed && witchEnt && !isTransformed && entity.zone > (witchEnt.zone || 2));

    if (isBlockedByTransformation && selectedItemTypes.length === 0) {
      setSelectedEntityId(prev => prev === entity.id ? null : entity.id);
      return;
    }

    if ((level.id !== 'ninja_garden' && level.id !== 'underwater' && level.id !== 'shipwreck' && level.id !== 'shipwreck_v2' && !unlockedZones.includes(entity.zone) && !isReverseAccess) || isBlockedByTransformation) {
      // In cave levels, clicking a visible creature across a barrier with empty hands shows what it wants without moving or blocking
      if (
        level.mechanics.isCaveType &&
        !isBlockedByTransformation &&
        !entity.isPreset &&
        selectedItemTypes.length === 0 &&
        !defeated.includes(entity.id) &&
        entity.requires &&
        entity.requires.length > 0
      ) {
        setSelectedRockSegment(null);
        setSelectedEntityId(prev => prev === entity.id ? null : entity.id);
        return;
      }

      setSelectedItemTypes([]);
      setSelectedEntityId(prev => prev === entity.id ? null : entity.id);

      const targetAlert = (isBlockedByTransformation && witchEnt)
        ? witchEnt
        : (puzzle.puzzleEntities.filter(ent =>
            ent.isGatekeeper && !defeated.includes(ent.id) &&
            (ent.unlocksZones?.includes(entity.zone) || (ent.zone === entity.zone && ent.unlocksZones?.some(z => unlockedZones.includes(z))))
          ).sort((a, b) => Math.abs(a.y - pathHistory[pathHistory.length - 1].y) - Math.abs(b.y - pathHistory[pathHistory.length - 1].y))[0] || entity);

      if (level.mechanics.isCaveType && !isBlockedByTransformation) {
        const effectiveWorldH = level.id === 'underground' ? Math.max(worldHeight, 295) : worldHeight;
        const startPos = pathHistory[pathHistory.length - 1];
        const breach = findSegmentedRockBreachTarget({
          lastPos: startPos,
          targetX: entity.x,
          targetY,
          puzzleEntities: puzzle.puzzleEntities,
          defeated,
          caveWallVertices: useIsotropic ? null : CAVE_WALL_VERTICES,
          obstacleSegments,
          obstaclePolygons,
          worldWidth,
          worldHeight: effectiveWorldH,
          yScale,
          useIsotropic,
          levelId: level.id
        });
        if (breach) {
          if (breach.path.length > 0) {
            saveHistory();
            const completed = await walkWaypointsStepByStep(breach.path, startPos, wasFullBeforeMove);
            if (!completed) return;
            setIsAnimatingLoot(false);
          }
          triggerSqueezeFeedback(breach.rock.id, breach.nudgePoint, breach.rock.zone);
          return;
        }
        setAlertReason(null);
        setAlertEntityId(targetAlert.id);
        scheduleTimeout(() => clearAlertIfStill(targetAlert.id), ALERT_DURATION_MS);
        return;
      }

      if (useIsotropic && !isBlockedByTransformation) {
        setAlertEntityId(targetAlert.id);
        scheduleTimeout(() => clearAlertIfStill(targetAlert.id), ALERT_DURATION_MS);
        return;
      }

      setIsAnimatingLoot(true);

      const prevPoint = pathHistory[pathHistory.length - 1];
      let alertX = (targetAlert.roamClass && !targetAlert.roamClass.includes('elevator')) ? 50 : targetAlert.x;
      let alertY = targetAlert.roamClass?.includes('elevator') ? targetY : targetAlert.y;

      if (!targetAlert.roamClass) {
        const dx = alertX - prevPoint.x;
        const dy = alertY - prevPoint.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist > 0) {
          alertX = alertX - (dx / dist) * 3.5;
          alertY = alertY - (dy / dist) * 3.5;
        }
      }

      setTempPlayerPos({ x: alertX, y: alertY, depth: 3 });
      scheduleTimeout(() => {
        setAlertEntityId(targetAlert.id);
        scheduleTimeout(() => {
          clearAlertIfStill(targetAlert.id);
          setTempPlayerPos(null);
          scheduleTimeout(() => setIsAnimatingLoot(false), 700);
        }, ALERT_DURATION_MS);
      }, 700);
      return;
    }

    const segmentedRock = isSegmentedRock(entity);
    const brokenSegIndices = segmentedRock ? getBrokenRockSegmentIndices(entity, defeated) : [];
    const targetSegIndex = segmentedRock
      ? (typeof segmentIndex === 'number' && !brokenSegIndices.includes(segmentIndex)
          ? segmentIndex
          : (pickDefaultRockSegmentIndex(entity, defeated) ?? -1))
      : -1;
    if (segmentedRock && targetSegIndex < 0) return;

    const isOctopusGoal = entity.id === 'giant_octopus';
    const segCenter = (segmentedRock && targetSegIndex >= 0)
      ? getSegmentedRockSegmentCenter(entity, targetSegIndex, useIsotropic ? null : CAVE_WALL_VERTICES)
      : null;
    const targetX = isOctopusGoal ? 54 : (segCenter ? segCenter.x : entity.x);
    const approachY = isOctopusGoal ? 89 : (segCenter ? segCenter.y : targetY);
    const lastPos = pathHistory[pathHistory.length - 1];
    if (
      level.id === 'ninja_garden' &&
      entity.id.startsWith('pickup_') &&
      !entity.isShiny &&
      lastPos &&
      !isGardenPointClickable(
        { x: entity.x, y: targetY },
        lastPos,
        ninjaBrazierPolys,
        ninjaSweepPoly,
        ninjaAdaptationMoves,
        resolvedNinjaGardenSettings.adaptMoves,
        ninjaLightningActive,
        GARDEN_SCREENS
      )
    ) {
      const indicatorId = Date.now();
      setClickIndicator({ x: entity.x, y: targetY, isValid: false, id: indicatorId });
      scheduleTimeout(() => setClickIndicator(prev => prev?.id === indicatorId ? null : prev), 750);
      return;
    }
    const distToEntity = lastPos ? Math.hypot(entity.x - lastPos.x, targetY - lastPos.y) : Infinity;
    const targetSegmentSpec = segmentedRock
      ? (entity.rockSegments?.find(s => s.index === targetSegIndex) || null)
      : null;

    const nextPhaseToken = segmentedRock
      ? `${entity.id}#s${targetSegIndex}`
      : getNextPhaseDefeatToken(entity, defeated);
    const isFinalPhaseHit = segmentedRock
      ? !defeated.includes(entity.id) && isSegmentedRockPassable(entity, [...defeated, nextPhaseToken])
      : nextPhaseToken === entity.id;
    const tradeEvalEntity = segmentedRock
      ? { ...entity, reward: targetSegmentSpec?.reward || null, rewardCount: targetSegmentSpec?.reward ? 1 : 0 }
      : (isFinalPhaseHit ? entity : { ...entity, reward: null, rewardCount: 1 });
    if (level.id === 'ninja_garden' && isSectionedPortal(entity)) {
      const sections = entity.portalSections || [];
      if (selectedItemTypes.length === 0) {
        const firstTarget =
          sections.find(s => !ninjaPortalPlacedRef.current[s.index]) ||
          sections.find(
            s =>
              !isPortalSectionMatched(
                s,
                ninjaPortalPlacedRef.current[s.index],
                ninjaPortalOrientationsRef.current[s.index]
              )
          );
        if (firstTarget) {
          setInspectedPortalSection(prev => (prev === firstTarget.index ? null : firstTarget.index));
        }
      } else {
        setAlertEntityId(entity.id);
        scheduleTimeout(() => clearAlertIfStill(entity.id), 650);
      }
      return;
    }

    const effectiveSelection = selectedItemTypes;
    const tradeResult = evaluateEntityTrade(
      inventoryRef.current,
      tradeEvalEntity,
      effectiveSelection,
      {
        levelId: level.id,
        isTransformed: isTransformedRef.current,
        hasUnlockedMerman: hasUnlockedMermanRef.current,
        hasDeepTreasure
      }
    );

    // If tapping an entity with no item selected to inspect its requirement bubble, toggle/walk-up to show requirement (no auto-use)
    const isInspectOnly =
      (!defeated.includes(entity.id) || (segmentedRock && targetSegIndex >= 0)) &&
      !entity.isPreset &&
      !tradeResult.isFreeUnTransform &&
      selectedItemTypes.length === 0 &&
      entity.requires &&
      entity.requires.length > 0;

    const effectiveInspectRadius = getUnderwaterInspectRadius(inventoryRef.current);
    const isWildLit = isPointIlluminatedByWildLight(level, entity, wildLightSourcesRef.current);

    const shouldAllowFreeInspect =
      selectedEntityId === entity.id ||
      entity.id === 'giant_octopus' ||
      ((!isDivingLevel(level) || !UNDERWATER_INSPECT_MOVES_HERO) &&
        (distToEntity <= effectiveInspectRadius || isWildLit));

    if (isInspectOnly && shouldAllowFreeInspect) {
      if (isClamEntity(entity) && selectedEntityId !== entity.id && !buriedEntities.includes(entity.id)) {
        saveHistory();
        setBuriedEntities(prev => (prev.includes(entity.id) ? prev : [...prev, entity.id]));
      }
      if (segmentedRock && targetSegIndex >= 0) {
        const sameSegSelected =
          selectedEntityId === entity.id &&
          selectedRockSegment?.entityId === entity.id &&
          selectedRockSegment.segmentIndex === targetSegIndex;
        if (sameSegSelected) {
          setSelectedEntityId(null);
          setSelectedRockSegment(null);
        } else {
          setSelectedEntityId(entity.id);
          setSelectedRockSegment({ entityId: entity.id, segmentIndex: targetSegIndex });
        }
      } else {
        setSelectedRockSegment(null);
        const wasAlreadySelected = selectedEntityId === entity.id;
        setSelectedEntityId(prev => prev === entity.id ? null : entity.id);
        if (entity.isGatekeeper && !defeated.includes(entity.id) && wasAlreadySelected) {
          setAlertEntityId(entity.id);
          scheduleTimeout(() => clearAlertIfStill(entity.id), ALERT_DURATION_MS);
        }
      }
      return;
    }

    const isChasm = Boolean(entity.isGatekeeper && entity.gateType === 'chasm');
    const isGuardian = Boolean(entity.isGatekeeper && entity.gateType === 'guardian');
    const isRock = (entity.isGatekeeper && level.mechanics.hasPickaxe && entity.id !== 'final_gate' && !isChasm && !isGuardian) || entity.isExtraRock;
    const occluderType = isRock ? 'rock' : isChasm ? 'chasm' : isGuardian ? 'guardian' : null;
    const newPath = navigateTo(targetX, approachY, entity.zone, 3, true, occluderType, entity.collarBounds || null);
    if (!newPath || newPath.length === 0) return;
    const finalPos = newPath[newPath.length - 1];
    const preWalkPathHistory = [...stateRefs.current.pathHistory];
    const shouldStepCaveWalk = Boolean((level.mechanics.isCaveType || level.id === 'shipwreck_v2') && newPath.length > 1);
    const shouldStepGardenWalk =
      level.id === 'ninja_garden' &&
      newPath.length > 0 &&
      Boolean(
        lastPos &&
          finalPos &&
          Math.hypot(finalPos.x - lastPos.x, (finalPos.y - lastPos.y) * GARDEN_SCREENS) > 2.5
      );
    const historyPathOverride = (shouldStepCaveWalk || shouldStepGardenWalk) ? preWalkPathHistory : undefined;

    const completeInteractAtArrival = () => {
      if (level.id === 'ninja_garden' && finalPos && (!lastPos || lastPos.x !== finalPos.x || lastPos.y !== finalPos.y)) {
        updateGardenAdaptationAt(finalPos, stateRefs.current.litBraziers, lastPos, stateRefs.current.litBraziers);
      }

      const isSearchableContainer = entity.containerType === 'crate' || entity.containerType === 'mound';
    const triggerTransientContainerOpen = (durationMs: number, finishPostAction: boolean) => {
      setOpeningCrateIds(prev => ({ ...prev, [entity.id]: true }));
      setAnimatingEntities(prev => (prev.includes(entity.id) ? prev : [...prev, entity.id]));
      scheduleTimeout(() => {
        setOpeningCrateIds(prev => {
          const copy = { ...prev };
          delete copy[entity.id];
          return copy;
        });
        setAnimatingEntities(prev => prev.filter(id => id !== entity.id));
        if (finishPostAction) {
          setIsAnimatingLoot(false);
          handlePostActionAir(targetY, false, { wasFullBeforeMove, preMoveItemCount, dropPos: finalPos });
        }
      }, durationMs);
    };

    if ((defeated.includes(entity.id) && !(segmentedRock && targetSegIndex >= 0)) || (entity.isVent && selectedItemTypes.length === 0)) {
      if (isSearchableContainer) {
        setIsAnimatingLoot(true);
        saveHistory(historyPathOverride);
        triggerTransientContainerOpen(550, true);
        return;
      }
      if (entity.id === 'dolphin_1') {
        if (dolphinStateRef.current === 'idle_deep' || dolphinYPosRef.current > 40) {
          startDolphinReturn(true);
        } else {
          startDolphinDive();
        }
        return;
      }
      if (entity.roamClass?.includes('elevator')) {
        setAttachedEntityId(entity.id);
      }
      if (level.id === 'underwater' && entity.isVent) {
        setIsAnimatingLoot(true);
        setAnimatingEntities(prev => [...prev, entity.id]);
        scheduleTimeout(() => {
          setIsAnimatingLoot(false);
          setAnimatingEntities(prev => prev.filter(id => id !== entity.id));
          handlePostActionAir(targetY, true, { wasFullBeforeMove, preMoveItemCount, dropPos: finalPos });
        }, interactSwimDuration);
      } else {
        handlePostActionAir(targetY, Boolean(entity.isVent), { wasFullBeforeMove, preMoveItemCount, dropPos: finalPos });
      }
      return;
    }

    if (entity.isPreset && !entity.isGatekeeper) {
      const rewardCount = Math.max(1, Number(entity.rewardCount) || 1);
      const { fits } = canFitInInventory(inventoryRef.current, [], entity.reward, undefined, rewardCount);
      const dropCrateRewardOnFloor = Boolean(isSearchableContainer && entity.reward && !fits);
      if (entity.reward && !fits && !isSearchableContainer) {
        triggerInventoryFullAlert(entity.id);
        return;
      }

      setIsAnimatingLoot(true); saveHistory(historyPathOverride);

      if (entity.isExit) {
        setDefeated(prev => (prev.includes(entity.id) ? prev : [...prev, entity.id]));
        scheduleTimeout(() => {
          triggerVictory();
          setIsAnimatingLoot(false);
          handlePostActionAir(targetY, false, { wasFullBeforeMove, dropPos: finalPos });
        }, ACTION_ANIM_MS);
        return;
      }

      if (level.mechanics.isCaveType && entity.isTreasure) {
        const allTreasures = puzzle.puzzleEntities.filter(t => t.isTreasure);
        setMassFlyingTreasures(allTreasures.map((t, idx) => ({ itemId: t.reward || t.id, spriteSrc: t.spriteSrc, emoji: t.emoji || '💎', x: t.x, y: t.y, delay: idx * 150 })));
        setDefeated(prev => [...prev, ...allTreasures.map(t => t.id)]);
        scheduleTimeout(() => {
          triggerVictory();
          setMassFlyingTreasures([]);
          setIsAnimatingLoot(false);
          handlePostActionAir(targetY, false, { wasFullBeforeMove, dropPos: finalPos });
        }, ACTION_ANIM_MS + (allTreasures.length * 150));
        return;
      }

      if (entity.reward) {
        if (isSearchableContainer) {
          setOpeningCrateIds(prev => ({ ...prev, [entity.id]: true }));
        }
        setAnimatingEntities(prev => [...prev, entity.id]);
        if (!entity.isVent && !entity.isRepeatable) {
          setDefeated(prev => {
            const newDef = [...prev, entity.id];
            if (level.mechanics.isVertical && entity.isTreasure) {
              const allTreasures = puzzle.puzzleEntities.filter(t => t.isTreasure);
              if (allTreasures.every(t => newDef.includes(t.id))) triggerVictory();
            }
            return newDef;
          });
        }

        const rewardId = entity.reward;
        const entityX = (entity.roamClass && !entity.roamClass.includes('elevator')) ? 50 : entity.x;
        const rewardDef = level.items.find(i => i.id === rewardId);
        const rewardEmoji = rewardDef?.emoji || entity.emoji || '';
        launchFlyingReward(
          {
            itemId: rewardDef?.spriteId || rewardId,
            spriteSrc: rewardDef?.spriteSrc,
            emoji: rewardEmoji,
            x: entityX,
            y: targetY,
            count: rewardCount,
            zIndex: 60
          },
          ACTION_ANIM_MS,
          () => {
            let nextInv = inventoryRef.current;
            if (dropCrateRewardOnFloor) {
              spawnAutoDroppedItems(rewardId, rewardCount, finalPos, { x: entityX, y: targetY });
            } else {
              nextInv = [...inventoryRef.current];
              for (let rc = 0; rc < rewardCount; rc++) {
                nextInv.push(rewardId);
              }
              inventoryRef.current = nextInv;
              setInventory(nextInv);
            }
            setIsAnimatingLoot(false);
            setAnimatingEntities(prev => prev.filter(id => id !== entity.id));
            if (isSearchableContainer) {
              setOpeningCrateIds(prev => {
                const copy = { ...prev };
                delete copy[entity.id];
                return copy;
              });
            }
            handlePostActionAir(targetY, Boolean(entity.isVent), {
              nextInventory: nextInv,
              wasFullBeforeMove,
              dropPos: finalPos
            });
          }
        );
      } else if (isSearchableContainer) {
        triggerTransientContainerOpen(550, true);
      } else {
        setAnimatingEntities(prev => [...prev, entity.id]);
        if (!entity.isVent) {
          setDefeated(prev => [...prev, entity.id]);
        }
        setIsAnimatingLoot(false);
        scheduleTimeout(() => setAnimatingEntities(prev => prev.filter(id => id !== entity.id)), ACTION_ANIM_MS);
        handlePostActionAir(targetY, Boolean(entity.isVent), { wasFullBeforeMove, dropPos: finalPos });
      }
      return;
    }

    if (isInspectOnly) {
      saveHistory(historyPathOverride);
      setSelectedEntityId(entity.id);
      setSelectedRockSegment(
        segmentedRock && targetSegIndex >= 0
          ? { entityId: entity.id, segmentIndex: targetSegIndex }
          : null
      );
      if (isClamEntity(entity) && !buriedEntities.includes(entity.id)) {
        setBuriedEntities(prev => (prev.includes(entity.id) ? prev : [...prev, entity.id]));
      }
      if (isDivingLevel(level)) {
        setIsAnimatingLoot(true);
        scheduleTimeout(() => {
          setIsAnimatingLoot(false);
          handlePostActionAir(targetY, false, { wasFullBeforeMove, dropPos: finalPos });
        }, interactSwimDuration);
      } else {
        handlePostActionAir(targetY, false, { wasFullBeforeMove, dropPos: finalPos });
        setIsAnimatingLoot(false);
      }
      return;
    }

    const autoDropRockReward = Boolean(
      (segmentedRock || isRock) &&
      tradeResult.exceedsCapacity &&
      tradeResult.itemsToConsume.length > 0
    );
    if (tradeResult.exceedsCapacity && !autoDropRockReward) {
      triggerInventoryFullAlert(entity.id);
      return;
    }

    if (tradeResult.canDefeat || autoDropRockReward) {
      const { itemsToConsume } = tradeResult;
      let transformedJustEnded = false;

      if (
        level.id === 'underwater' &&
        entity.id === puzzle.goalEntityId &&
        !isTransformedRef.current &&
        airRef.current - getDivingAirCost(level, inventoryRef.current, false, wasFullBeforeMove, preMoveItemCount) <= 0
      ) {
        setSelectedItemTypes([]);
        setSelectedEntityId(null);
        setIsAnimatingLoot(true);
        scheduleTimeout(() => {
          setIsAnimatingLoot(false);
          handlePostActionAir(targetY, false, { wasFullBeforeMove, preMoveItemCount, dropPos: finalPos });
        }, interactSwimDuration);
        return;
      }

      let isSeaWitchTransform = false;
      const startSeaWitchTransformCutscene = (toMerman: boolean, onFlipForm: () => void) => {
        isSeaWitchTransform = true;
        const heroStage = toMerman
          ? { x: 36, y: 56, zone: 2 }
          : level.id === 'shipwreck_v2'
            ? { x: Math.max(12, entity.x - 14), y: entity.y + 4, zone: 1 }
            : { x: 26, y: 74, zone: 1 };
        const witchStage = toMerman
          ? { x: 64, y: 56 }
          : level.id === 'shipwreck_v2'
            ? { x: entity.x, y: entity.y }
            : { x: 10, y: 69 };

        setIsMagicAnimating(true);
        setMoveDurationMs(450);
        setTempPlayerPos(heroStage);
        setCinematicZoom({
          scale: 1.42,
          worldX: (witchStage.x + heroStage.x) / 2,
          worldY: (witchStage.y + heroStage.y) / 2,
          durationMs: 700
        });
        setTransformCinematic({
          stage: 'pose',
          fromX: witchStage.x,
          fromY: witchStage.y,
          heroX: heroStage.x,
          heroY: heroStage.y,
          toMerman
        });
        scheduleTimeout(() => {
          setTransformCinematic((prev) => (prev ? { ...prev, stage: 'beam' } : null));
        }, 420);
        scheduleTimeout(() => {
          setTransformCinematic((prev) => (prev ? { ...prev, stage: 'burst' } : null));
        }, 1150);
        scheduleTimeout(() => {
          onFlipForm();
        }, 1380);
        scheduleTimeout(() => {
          setCinematicZoom(null);
          setTempPlayerPos(null);
        }, 1850);
        scheduleTimeout(() => {
          setTransformCinematic(null);
          setIsMagicAnimating(false);
          setIsAnimatingLoot(false);
          setAnimatingEntities(prev => prev.filter(id => id !== entity.id));
        }, 2350);
      };

      if (level.id === 'underwater') {
        if (entity.id === 'sea_witch') {
          if (!isTransformedRef.current) {
            startSeaWitchTransformCutscene(true, () => {
              isTransformedRef.current = true;
              setIsTransformed(true);
              hasUnlockedMermanRef.current = true;
              setHasUnlockedMerman(true);
              hasTransformedOnceRef.current = true;
            });
          } else {
            setAlertEntityId(entity.id);
            scheduleTimeout(() => clearAlertIfStill(entity.id), ALERT_DURATION_MS);
            return;
          }
        }
        if (entity.isGoal) {
          setHasDeepTreasure(true);
        }
      } else if ((level.id === 'shipwreck' || level.id === 'shipwreck_v2') && entity.id === 'sea_witch') {
        transformedJustEnded = true;
        startSeaWitchTransformCutscene(false, () => {
          isTransformedRef.current = false;
          setIsTransformed(false);
          airRef.current = maxAir;
          setAir(maxAir);
        });
      }

      setIsAnimatingLoot(true); saveHistory(historyPathOverride);
      if (isClamEntity(entity)) {
        setBuriedEntities(prev => prev.filter(id => id !== entity.id));
      }
      if (!entity.roamClass?.includes('elevator')) {
        setAnimatingEntities(prev => [...prev, entity.id]);
      }

      const postConsumeInv = [...inventoryRef.current];
      itemsToConsume.forEach(itemToDel => {
        const idx = postConsumeInv.indexOf(itemToDel);
        if (idx > -1) postConsumeInv.splice(idx, 1);
      });
      inventoryRef.current = postConsumeInv;
      setInventory(postConsumeInv);

      if (segmentedRock) {
        const liveDefeatedList = stateRefs.current.defeated;
        const liveBroken = getBrokenRockSegmentIndices(entity, liveDefeatedList);
        const liveSegIdx =
          typeof segmentIndex === 'number' && !liveBroken.includes(segmentIndex)
            ? segmentIndex
            : (pickDefaultRockSegmentIndex(entity, liveDefeatedList) ?? -1);
        if (liveSegIdx < 0) {
          setIsAnimatingLoot(false);
          setAnimatingEntities(prev => prev.filter(id => id !== entity.id));
          return;
        }
        const liveSegToken = `${entity.id}#s${liveSegIdx}`;
        const liveSegSpec = entity.rockSegments?.find(s => s.index === liveSegIdx) || null;
        const liveSegReward = liveSegSpec?.reward || null;
        const opensGapNow =
          !liveDefeatedList.includes(entity.id) &&
          isSegmentedRockPassable(entity, [...liveDefeatedList, liveSegToken]);

        setBreakingRockSegment(prev => ({ ...prev, [entity.id]: liveSegIdx }));
        scheduleTimeout(() => {
          setBreakingRockSegment(prev => {
            const copy = { ...prev };
            delete copy[entity.id];
            return copy;
          });
        }, 750);

        setDefeated(prev => {
          const next = prev.includes(liveSegToken) ? [...prev] : [...prev, liveSegToken];
          if (isSegmentedRockPassable(entity, next) && !next.includes(entity.id)) {
            next.push(entity.id);
            if (entity.isGatekeeper && entity.unlocksZones) {
              setUnlockedZones(uz => computeUnlockedZones(uz, entity));
            }
          }
          return next;
        });

        setSelectedItemTypes([]);
        setSelectedEntityId(null);
        setSelectedRockSegment(null);

        if (liveSegReward) {
          const rewardDef = level.items.find(i => i.id === liveSegReward);
          const segRewardFits = canFitInInventory(postConsumeInv, [], liveSegReward).fits;
          setFlyingItem({
            itemId: rewardDef?.spriteId || liveSegReward,
            spriteSrc: rewardDef?.spriteSrc,
            emoji: rewardDef?.emoji || '💎',
            x: entity.x,
            y: targetY,
            zIndex: 60
          });
          scheduleTimeout(() => {
            let nextInv = postConsumeInv;
            if (segRewardFits) {
              nextInv = [...inventoryRef.current, liveSegReward];
              inventoryRef.current = nextInv;
              setInventory(nextInv);
            } else {
              spawnAutoDroppedItems(liveSegReward, 1, finalPos, { x: entity.x, y: targetY });
            }
            setFlyingItem(null);
            setIsAnimatingLoot(false);
            setAnimatingEntities(prev => prev.filter(id => id !== entity.id));
            handlePostActionAir(targetY, false, { nextInventory: nextInv, wasFullBeforeMove, preMoveItemCount, dropPos: finalPos });
          }, ACTION_ANIM_MS);
        } else {
          scheduleTimeout(() => {
            setIsAnimatingLoot(false);
            setAnimatingEntities(prev => prev.filter(id => id !== entity.id));
          }, opensGapNow ? 550 : 450);
          handlePostActionAir(targetY, false, { nextInventory: postConsumeInv, wasFullBeforeMove, preMoveItemCount, dropPos: finalPos });
        }
        return;
      }

      const liveNextToken = getNextPhaseDefeatToken(entity, stateRefs.current.defeated);
      const isFinalDefeat = liveNextToken === entity.id;

      if (!isFinalDefeat) {
        if (isRock) {
          setCrackingRockIds(prev => ({ ...prev, [entity.id]: true }));
          scheduleTimeout(() => {
            setCrackingRockIds(prev => {
              const copy = { ...prev };
              delete copy[entity.id];
              return copy;
            });
          }, 700);
        }
        setDefeated(prev => (prev.includes(liveNextToken) ? prev : [...prev, liveNextToken]));
        setSelectedItemTypes([]);
        setSelectedEntityId(null);
        setSelectedRockSegment(null);
        scheduleTimeout(() => {
          setIsAnimatingLoot(false);
          setAnimatingEntities(prev => prev.filter(id => id !== entity.id));
        }, 450);
        handlePostActionAir(targetY, false, { nextInventory: postConsumeInv, wasFullBeforeMove, preMoveItemCount, dropPos: finalPos });
        return;
      }

      if (isRock) {
        setBreakingRockIds(prev => ({ ...prev, [entity.id]: true }));
        scheduleTimeout(() => {
          setBreakingRockIds(prev => {
            const copy = { ...prev };
            delete copy[entity.id];
            return copy;
          });
        }, 1000);
      } else if (isChasm) {
        setBridgingChasmIds(prev => ({ ...prev, [entity.id]: true }));
        scheduleTimeout(() => {
          setBridgingChasmIds(prev => {
            const copy = { ...prev };
            delete copy[entity.id];
            return copy;
          });
        }, 900);
      }

      setDefeated(prev => {
        if ((entity.id === 'sea_witch' && level.id === 'underwater') || entity.id === 'dolphin_1' || entity.isRepeatable) return prev;
        const newDef = [...prev, entity.id];
        if (entity.isGatekeeper && entity.unlocksZones) {
          setUnlockedZones(uz => computeUnlockedZones(uz, entity));
        }
        return newDef;
      });

      if (entity.id === 'dolphin_1') {
        if (dolphinStateRef.current === 'idle_deep' || dolphinYPosRef.current > 40) {
          startDolphinReturn(true);
        } else {
          startDolphinDive();
        }
        setSelectedItemTypes([]); setSelectedEntityId(null);
        return;
      } else if (entity.roamClass?.includes('elevator')) {
        setAttachedEntityId(entity.id);
      }

      setSelectedItemTypes([]); setSelectedEntityId(null);

      const postActionDelay = isDivingLevel(level) ? Math.max(ACTION_ANIM_MS, interactSwimDuration) : ACTION_ANIM_MS;
      const refillsMaxAir = shouldRefillAirOnTrade(entity, transformedJustEnded);

      if (entity.reward) {
        const rewardId = entity.reward;
        const rewardCount = Math.max(1, Number(entity.rewardCount) || 1);
        const entityX = (entity.roamClass && !entity.roamClass.includes('elevator')) ? 50 : entity.x;
        const rewardDef = level.items.find(i => i.id === rewardId);
        const rewardFitsAfterConsume = canFitInInventory(postConsumeInv, [], rewardId, undefined, rewardCount).fits;
        launchFlyingReward(
          {
            itemId: rewardDef?.spriteId || rewardId,
            spriteSrc: rewardDef?.spriteSrc,
            emoji: rewardDef?.emoji || '',
            x: entityX,
            y: targetY,
            count: rewardCount,
            zIndex: 60
          },
          postActionDelay,
          () => {
            let nextInv = postConsumeInv;
            if (rewardFitsAfterConsume) {
              nextInv = [...inventoryRef.current];
              for (let rc = 0; rc < rewardCount; rc++) {
                nextInv.push(rewardId);
              }
              inventoryRef.current = nextInv;
              setInventory(nextInv);
            } else if (isRock) {
              spawnAutoDroppedItems(rewardId, rewardCount, finalPos, { x: entityX, y: targetY });
            }
            setIsAnimatingLoot(false);
            setAnimatingEntities(prev => prev.filter(id => id !== entity.id));
            if (refillsMaxAir && isDivingLevel(level)) {
              airRef.current = maxAir;
              setAir(maxAir);
            } else {
              handlePostActionAir(targetY, false, { nextInventory: nextInv, wasFullBeforeMove, preMoveItemCount, dropPos: finalPos });
            }
            if (level.id === 'waterfall_cove' && entity.id === 'cave_dwarf') {
              const cavernEnt = puzzle.puzzleEntities.find((e) => e.id === 'hidden_cavern');
              if (cavernEnt) {
                setDefeated((prev) => (prev.includes(cavernEnt.id) ? prev : [...prev, cavernEnt.id]));
                setIsAnimatingLoot(true);
                setWaterfallOutcome('cave');
                setMoveDurationMs(420);
                setTempPlayerPos({ x: cavernEnt.x, y: cavernEnt.y, zone: 2 });
                scheduleTimeout(() => {
                  setIsAnimatingLoot(false);
                  triggerVictory('cave');
                }, 480);
                return;
              }
            }
            if ((!level.mechanics.isVertical || !level.mechanics.hasPickaxe) && entity.id === puzzle.goalEntityId && (!isDivingLevel(level) || isTransformedRef.current || airRef.current > 0)) {
              if (level.id === 'underwater') triggerUnderwaterGoalVictory();
              else triggerVictory();
            }
          }
        );
      } else {
        if (!isSeaWitchTransform) {
          setIsAnimatingLoot(false);
          scheduleTimeout(() => setAnimatingEntities(prev => prev.filter(id => id !== entity.id)), ACTION_ANIM_MS);
        }
        if (refillsMaxAir && isDivingLevel(level)) {
          airRef.current = maxAir;
          setAir(maxAir);
        } else {
          handlePostActionAir(targetY, false, { nextInventory: postConsumeInv, wasFullBeforeMove, preMoveItemCount, dropPos: finalPos });
        }
        if (level.id === 'shipwreck' && entity.id === puzzle.goalEntityId) {
          setFlyingItem({ itemId: 'crown', emoji: '👑', x: entity.x, y: targetY, zIndex: 120 });
          scheduleTimeout(() => setFlyingItem(null), ACTION_ANIM_MS);
        }
        if (level.id === 'waterfall_cove' && entity.id === 'waterfall_ledge') {
          setMoveDurationMs(420);
          setPathHistory(prev => [...prev, { x: 46, y: 23, zone: 2 }]);
        }
        const endsDirectlyOnGoal = !(level.id === 'shipwreck_v2' && entity.id === 'marooned_spirit');
        const isWaterfallDualExit = level.id === 'waterfall_cove' && (entity.id === 'raft_outlet' || entity.id === 'hidden_cavern');
        if (endsDirectlyOnGoal && (!level.mechanics.isVertical || !level.mechanics.hasPickaxe) && (entity.id === puzzle.goalEntityId || isWaterfallDualExit) && (!isDivingLevel(level) || isTransformedRef.current || airRef.current > 0)) {
          if (level.id === 'ninja_garden' && isFinalPhaseHit) {
            triggerNinjaGardenPortalVictory({ x: entity.x, y: entity.y });
          } else if (level.id === 'home_village') {
            triggerRiverRaftVictory();
          } else if (level.id === 'waterfall_cove' && entity.id === 'raft_outlet') {
            setIsAnimatingLoot(true);
            setWaterfallOutcome('sea');
            setMoveDurationMs(280);
            setTempPlayerPos({ x: entity.x, y: entity.y, zone: 1 });
            scheduleTimeout(() => {
              setWaterfallRaftSailing(true);
            }, 300);
            scheduleTimeout(() => {
              setMoveDurationMs(620);
              setTempPlayerPos({ x: 91, y: 95, zone: 1 });
            }, 350);
            scheduleTimeout(() => {
              setIsAnimatingLoot(false);
              triggerVictory('sea');
            }, 1020);
          } else if (level.id === 'waterfall_cove' && entity.id === 'hidden_cavern') {
            setIsAnimatingLoot(true);
            setWaterfallOutcome('cave');
            setMoveDurationMs(450);
            setTempPlayerPos({ x: entity.x, y: entity.y, zone: 2 });
            scheduleTimeout(() => {
              setIsAnimatingLoot(false);
              triggerVictory('cave');
            }, 500);
          } else if (level.id === 'underwater') {
            triggerUnderwaterGoalVictory();
          } else {
            triggerVictory();
          }
        }
      }

    } else {
      if (entity.id.startsWith('octopus') && !defeated.includes(entity.id)) {
        const sprayRadius = 25;
        const affected = puzzle.puzzleEntities.filter(e => {
          const dist = Math.sqrt(Math.pow(e.x - entity.x, 2) + Math.pow(e.y - entity.y, 2));
          return dist < sprayRadius && e.id !== entity.id;
        });
        setInkFogEntities(prev => {
          const next = new Set(prev);
          affected.forEach(e => next.add(e.id));
          return next;
        });
        setAlertEntityId(`ink_${entity.id}`);
        scheduleTimeout(() => {
          clearAlertIfStill(`ink_${entity.id}`);
          scheduleTimeout(() => {
            setInkFogEntities(prev => {
              const next = new Set(prev);
              affected.forEach(e => next.delete(e.id));
              return next;
            });
          }, INK_FOG_DURATION_MS);
        }, ALERT_DURATION_MS);
        setIsAnimatingLoot(false);
        setSelectedItemTypes([]);
      } else {
        setAlertEntityId(entity.id);
        scheduleTimeout(() => clearAlertIfStill(entity.id), ALERT_DURATION_MS);
        setSelectedItemTypes([]);
        setIsAnimatingLoot(false);
      }
      handlePostActionAir(targetY, false, { wasFullBeforeMove, preMoveItemCount, dropPos: finalPos });
    }
    };

    if (shouldStepGardenWalk) {
      walkWaypointsStepByStep(newPath, lastPos, wasFullBeforeMove, () => {
        setIsAnimatingLoot(false);
        completeInteractAtArrival();
      });
      return;
    }

    if (shouldStepCaveWalk) {
      if (lastPos && finalPos && (lastPos.x !== finalPos.x || lastPos.y !== finalPos.y)) {
        triggerAirLossBubbles(lastPos.x, lastPos.y, wasFullBeforeMove);
      }
      const completed = await walkWaypointsStepByStep(newPath, lastPos, wasFullBeforeMove);
      if (!completed) return;
      setIsAnimatingLoot(false);
    } else {
      if (isDivingLevel(level) && entity.id !== 'dolphin_1') {
        setMoveDurationMs(interactSwimDuration);
      } else if (level.id === 'ninja_garden' && lastPos && finalPos) {
        setMoveDurationMs(computeGardenWalkDurationMs(lastPos, finalPos, GARDEN_SCREENS));
      }

      if (lastPos && finalPos && (lastPos.x !== finalPos.x || lastPos.y !== finalPos.y)) {
        triggerAirLossBubbles(lastPos.x, lastPos.y, wasFullBeforeMove);
        maybeTriggerWaterSplash(lastPos, finalPos);
      }

      setPathHistory(prev => {
        if (lastPos && finalPos && lastPos.x === finalPos.x && lastPos.y === finalPos.y) return prev;
        return [...prev, ...newPath];
      });
    }

    completeInteractAtArrival();
  };
  handleInteractRef.current = handleInteract;

  const syncNinjaPortalProgress = useCallback((
    entity: PuzzleEntity,
    nextPlaced: Record<number, string>,
    nextOrientations: Record<number, PortalStoneOrientation>
  ) => {
    const sections = entity.portalSections || [];
    const matchedTokens = new Set<string>();
    for (const s of sections) {
      if (isPortalSectionMatched(s, nextPlaced[s.index], nextOrientations[s.index])) {
        matchedTokens.add(`${entity.id}#sec${s.index}`);
      }
    }

    const prefix = `${entity.id}#sec`;
    let nextDef = stateRefs.current.defeated.filter(id => !id.startsWith(prefix) && id !== entity.id);
    for (const tok of matchedTokens) {
      nextDef.push(tok);
    }

    const allMatched = sections.length > 0 && sections.every(s => isPortalSectionMatched(s, nextPlaced[s.index], nextOrientations[s.index]));
    if (allMatched) {
      nextDef.push(entity.id);
      stateRefs.current.defeated = nextDef;
      setDefeated(nextDef);
      setInspectedPortalSection(null);
      triggerNinjaGardenPortalVictory({ x: entity.x, y: entity.y });
      return;
    }

    stateRefs.current.defeated = nextDef;
    setDefeated(nextDef);

    const allFilled = sections.length > 0 && sections.every(s => Boolean(nextPlaced[s.index]));
    if (allFilled) {
      const mismatched = sections
        .filter(s => !isPortalSectionMatched(s, nextPlaced[s.index], nextOrientations[s.index]))
        .map(s => s.index);
      if (mismatched.length > 0) {
        setPortalSputterIndices(mismatched);
        scheduleTimeout(() => setPortalSputterIndices([]), 650);
      }
    }
  }, [scheduleTimeout, triggerNinjaGardenPortalVictory]);

  const handlePortalSectionClick = useCallback((entity: PuzzleEntity, sectionIndex: number, _e: MouseEvent) => {
    if (level.id !== 'ninja_garden' || !puzzle || !isSectionedPortal(entity)) return;
    if (isVictorious || isDemonstrating || isAnimatingLoot || isCutsceneActive) return;

    const sections = entity.portalSections || [];
    const sec = sections.find(s => s.index === sectionIndex);
    if (!sec) return;

    const currentPlacedMap = ninjaPortalPlacedRef.current;
    const currentOrientMap = ninjaPortalOrientationsRef.current;
    const currentlyPlaced = currentPlacedMap[sectionIndex];
    if (defeated.includes(entity.id)) return;

    const curPos = pathHistory[pathHistory.length - 1] || effectiveCampPos;
    const portalApproachPt = { x: entity.x, y: entity.y + 4.8, depth: 3, zone: 1 };

    // Empty-handed click on a socket: toggle inspection/adjuster popover
    if (selectedItemTypes.length === 0) {
      setInspectedPortalSection(prev => (prev === sectionIndex ? null : sectionIndex));
      return;
    }

    // Placing or swapping a selected item into this socket
    const chosenItem = selectedItemTypes.find(id => inventoryRef.current.includes(id));
    if (!chosenItem) {
      setSelectedItemTypes([]);
      return;
    }
    if (chosenItem === currentlyPlaced) {
      setSelectedItemTypes([]);
      setInspectedPortalSection(sectionIndex);
      return;
    }

    // Check inventory fit if swapping out a previously placed item
    if (currentlyPlaced) {
      const swapFit = canFitInInventory(inventoryRef.current, [chosenItem], currentlyPlaced);
      if (!swapFit.fits) {
        triggerInventoryFullAlert(entity.id);
        return;
      }
    }

    saveHistory();
    const applyPortalPlace = () => {
      if (stateRefs.current.defeated.includes(entity.id)) return;
      const livePlacedMap = ninjaPortalPlacedRef.current;
      const liveOrientMap = ninjaPortalOrientationsRef.current;
      const liveCurrent = livePlacedMap[sectionIndex];
      const nextInv = [...inventoryRef.current];
      const consumeIdx = nextInv.indexOf(chosenItem);
      if (consumeIdx < 0) return;
      nextInv.splice(consumeIdx, 1);
      if (liveCurrent) nextInv.push(liveCurrent);
      inventoryRef.current = nextInv;
      setInventory(nextInv);
      setSelectedItemTypes([]);

      const nextPlaced: Record<number, string> = { ...livePlacedMap, [sectionIndex]: chosenItem };
      const nextOrientations: Record<number, PortalStoneOrientation> = {
        ...liveOrientMap,
        [sectionIndex]: { ...DEFAULT_PORTAL_ORIENTATION }
      };
      ninjaPortalPlacedRef.current = nextPlaced;
      ninjaPortalOrientationsRef.current = nextOrientations;
      setNinjaPortalPlaced(nextPlaced);
      setNinjaPortalOrientations(nextOrientations);
      setInspectedPortalSection(sectionIndex);

      syncNinjaPortalProgress(entity, nextPlaced, nextOrientations);
    };

    if (Math.hypot(curPos.x - portalApproachPt.x, (curPos.y - portalApproachPt.y) * GARDEN_SCREENS) > 12) {
      walkNinjaGardenNonBlocking(curPos, portalApproachPt, 1, (arrivedPt) => {
        updateGardenAdaptationAt(arrivedPt, stateRefs.current.litBraziers, curPos, stateRefs.current.litBraziers);
        applyPortalPlace();
      });
      return;
    }

    applyPortalPlace();
  }, [
    level.id,
    puzzle,
    isVictorious,
    isDemonstrating,
    isAnimatingLoot,
    isCutsceneActive,
    defeated,
    pathHistory,
    effectiveCampPos,
    selectedItemTypes,
    saveHistory,
    walkNinjaGardenNonBlocking,
    updateGardenAdaptationAt,
    syncNinjaPortalProgress
  ]);

  const handleRotatePortalSection = useCallback((entity: PuzzleEntity, sectionIndex: number, _e?: MouseEvent) => {
    if (level.id !== 'ninja_garden' || !puzzle || !isSectionedPortal(entity)) return;
    if (isVictorious || isDemonstrating || isAnimatingLoot || isCutsceneActive || defeated.includes(entity.id)) return;
    const currentPlaced = ninjaPortalPlacedRef.current;
    if (!currentPlaced[sectionIndex]) return;
    const currentOrient = ninjaPortalOrientationsRef.current;
    const nextOrient: Record<number, PortalStoneOrientation> = {
      ...currentOrient,
      [sectionIndex]: rotatePortalOrientation(currentOrient[sectionIndex] ?? DEFAULT_PORTAL_ORIENTATION)
    };
    ninjaPortalOrientationsRef.current = nextOrient;
    setNinjaPortalOrientations(nextOrient);
    syncNinjaPortalProgress(entity, currentPlaced, nextOrient);
  }, [level.id, puzzle, isVictorious, isDemonstrating, isAnimatingLoot, isCutsceneActive, defeated, syncNinjaPortalProgress]);

  const handleRemovePortalSection = useCallback((entity: PuzzleEntity, sectionIndex: number, _e?: MouseEvent) => {
    if (level.id !== 'ninja_garden' || !puzzle || !isSectionedPortal(entity)) return;
    if (isVictorious || isDemonstrating || isAnimatingLoot || isCutsceneActive || defeated.includes(entity.id)) return;
    const currentPlacedMap = ninjaPortalPlacedRef.current;
    const currentlyPlaced = currentPlacedMap[sectionIndex];
    if (!currentlyPlaced) return;

    const fit = canFitInInventory(inventoryRef.current, [], currentlyPlaced);
    if (!fit.fits) {
      triggerInventoryFullAlert(entity.id);
      return;
    }

    const curPos = pathHistory[pathHistory.length - 1] || effectiveCampPos;
    const portalApproachPt = { x: entity.x, y: entity.y + 4.8, depth: 3, zone: 1 };
    saveHistory();
    const applyPortalRemove = () => {
      if (stateRefs.current.defeated.includes(entity.id)) return;
      const livePlacedMap = ninjaPortalPlacedRef.current;
      const liveRemoved = livePlacedMap[sectionIndex];
      if (!liveRemoved) return;
      const liveFit = canFitInInventory(inventoryRef.current, [], liveRemoved);
      if (!liveFit.fits) {
        triggerInventoryFullAlert(entity.id);
        return;
      }

      const nextPlaced = { ...livePlacedMap };
      delete nextPlaced[sectionIndex];
      const nextOrient = { ...ninjaPortalOrientationsRef.current };
      delete nextOrient[sectionIndex];
      ninjaPortalPlacedRef.current = nextPlaced;
      ninjaPortalOrientationsRef.current = nextOrient;
      setNinjaPortalPlaced(nextPlaced);
      setNinjaPortalOrientations(nextOrient);

      const nextInv = [...inventoryRef.current, liveRemoved];
      inventoryRef.current = nextInv;
      setInventory(nextInv);
      setInspectedPortalSection(null);

      syncNinjaPortalProgress(entity, nextPlaced, nextOrient);
    };

    if (Math.hypot(curPos.x - portalApproachPt.x, (curPos.y - portalApproachPt.y) * GARDEN_SCREENS) > 12) {
      walkNinjaGardenNonBlocking(curPos, portalApproachPt, 1, (arrivedPt) => {
        updateGardenAdaptationAt(arrivedPt, stateRefs.current.litBraziers, curPos, stateRefs.current.litBraziers);
        applyPortalRemove();
      });
      return;
    }

    applyPortalRemove();
  }, [
    level.id,
    puzzle,
    isVictorious,
    isDemonstrating,
    isAnimatingLoot,
    isCutsceneActive,
    defeated,
    pathHistory,
    effectiveCampPos,
    saveHistory,
    walkNinjaGardenNonBlocking,
    updateGardenAdaptationAt,
    syncNinjaPortalProgress
  ]);

  const handleClosePortalInspect = useCallback(() => {
    setInspectedPortalSection(null);
  }, []);

  useEffect(() => {
    if (
      level.id !== 'ninja_garden' ||
      inspectedPortalSection === null ||
      !puzzle ||
      isVictorious ||
      isDemonstrating ||
      isAnimatingLoot ||
      isCutsceneActive
    ) {
      return;
    }
    const portalEnt = puzzle.puzzleEntities.find(e => e.id === 'zen_cairn' || isSectionedPortal(e));
    if (!portalEnt) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setInspectedPortalSection(null);
        return;
      }
      if (!ninjaPortalPlacedRef.current[inspectedPortalSection]) return;
      if (e.key === 'r' || e.key === 'R' || e.key === 'ArrowRight') {
        e.preventDefault();
        handleRotatePortalSection(portalEnt, inspectedPortalSection);
      } else if (e.key === 'Backspace' || e.key === 'Delete') {
        e.preventDefault();
        handleRemovePortalSection(portalEnt, inspectedPortalSection);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    level.id,
    inspectedPortalSection,
    puzzle,
    isVictorious,
    isDemonstrating,
    isAnimatingLoot,
    isCutsceneActive,
    handleRotatePortalSection,
    handleRemovePortalSection
  ]);

  const ninjaHandlersRef = useRef({
    onCatchNinja: handleCatchGardenNinja,
    onAcceptSurrender: handleAcceptNinjaOffer,
    onClickCritter: handleClickGardenCritter,
    onMoveToBrazier: handleMoveToGardenBrazier,
    onToggleBrazier: handleToggleGardenBrazier,
    onMoveToGong: handleMoveToGardenGong,
    onRingGong: handleRingGardenGong
  });
  ninjaHandlersRef.current = {
    onCatchNinja: handleCatchGardenNinja,
    onAcceptSurrender: handleAcceptNinjaOffer,
    onClickCritter: handleClickGardenCritter,
    onMoveToBrazier: handleMoveToGardenBrazier,
    onToggleBrazier: handleToggleGardenBrazier,
    onMoveToGong: handleMoveToGardenGong,
    onRingGong: handleRingGardenGong
  };
  const stableCatchNinja = useCallback((n: PuzzleEntity, s: HidingSpotSpec, e: MouseEvent) => ninjaHandlersRef.current.onCatchNinja(n, s, e), []);
  const stableAcceptSurrender = useCallback((e: MouseEvent) => ninjaHandlersRef.current.onAcceptSurrender(e), []);
  const stableClickCritter = useCallback((c: NinjaCritterState, e: MouseEvent) => ninjaHandlersRef.current.onClickCritter(c, e), []);
  const stableMoveToBrazier = useCallback((b: GardenBrazierSpec, e: MouseEvent) => ninjaHandlersRef.current.onMoveToBrazier(b, e), []);
  const stableToggleBrazier = useCallback((b: GardenBrazierSpec, e: MouseEvent) => ninjaHandlersRef.current.onToggleBrazier(b, e), []);
  const stableMoveToGong = useCallback(() => ninjaHandlersRef.current.onMoveToGong(), []);
  const stableRingGong = useCallback(() => ninjaHandlersRef.current.onRingGong(), []);
  const ninjaHeroTransitionEasing = isMidMultiWaypoint
    ? 'linear'
    : isMultiWaypointWalk
      ? 'ease-out'
      : 'ease-in-out';

  const isNinjaNightVision =
    level.id === 'ninja_garden' &&
    !isPointInBrazierLight(ninjaSweepOrigin, ninjaBrazierPolys, GARDEN_SCREENS);

  const memoizedNinjaGardenProps = useMemo(() => {
    if (level.id !== 'ninja_garden' || !puzzle) return null;
    return {
      puzzleEntities: puzzle.puzzleEntities,
      defeated,
      foundNinjaIds: ninjaFoundIds,
      heroPos: ninjaSweepOrigin,
      heroTransitionDurationMs: moveDurationMs,
      heroTransitionEasing: ninjaHeroTransitionEasing,
      litBraziers,
      adaptationMoves: ninjaAdaptationMoves,
      settings: resolvedNinjaGardenSettings,
      hidingSlots: ninjaHidingSlots,
      critters: ninjaCritters,
      vanishGhosts: ninjaVanishGhosts,
      hideUntilMap: ninjaHideUntilMap,
      decoyLogs: ninjaDecoyLogs,
      surrenderOffer: ninjaSurrenderOffer,
      walkOffs: ninjaWalkOffs,
      sweepActive: ninjaSweepActive,
      lightningActive: ninjaLightningActive,
      lightningIntensity: ninjaLightningIntensity,
      portalCutsceneStage: ninjaPortalCutsceneStage,
      spookedSpotId: ninjaSpookedSpotId,
      spookReason: ninjaSpookReason,
      gameTime,
      hintedEntityId: selectedEntityId,
      bellRippleAt: ninjaBellRippleAt,
      bellCoolingDown: ninjaBellCoolingDown,
      darkStepCue: ninjaDarkStepCue,
      obstacleSegments: ninjaObstacleSegments,
      moonlightPoly: ninjaMoonlightPoly,
      brazierPolygons: ninjaBrazierPolys,
      sweepPolygon: ninjaSweepPoly,
      eyeStyle: ninjaEyeStyle,
      onCatchNinja: stableCatchNinja,
      onAcceptSurrender: stableAcceptSurrender,
      onClickCritter: stableClickCritter,
      onMoveToBrazier: stableMoveToBrazier,
      onToggleBrazier: stableToggleBrazier,
      onMoveToGong: stableMoveToGong,
      onRingGong: stableRingGong
    };
  }, [
    level.id,
    puzzle,
    defeated,
    ninjaFoundIds,
    ninjaSweepOrigin,
    moveDurationMs,
    ninjaHeroTransitionEasing,
    litBraziers,
    ninjaAdaptationMoves,
    resolvedNinjaGardenSettings,
    ninjaHidingSlots,
    ninjaCritters,
    ninjaVanishGhosts,
    ninjaHideUntilMap,
    ninjaDecoyLogs,
    ninjaSurrenderOffer,
    ninjaWalkOffs,
    ninjaSweepActive,
    ninjaLightningActive,
    ninjaLightningIntensity,
    ninjaPortalCutsceneStage,
    ninjaSpookedSpotId,
    ninjaSpookReason,
    gameTime,
    selectedEntityId,
    ninjaBellRippleAt,
    ninjaBellCoolingDown,
    ninjaDarkStepCue,
    ninjaObstacleSegments,
    ninjaMoonlightPoly,
    ninjaBrazierPolys,
    ninjaSweepPoly,
    ninjaEyeStyle,
    stableCatchNinja,
    stableAcceptSurrender,
    stableClickCritter,
    stableMoveToBrazier,
    stableToggleBrazier,
    stableRingGong
  ]);

  if (generationFailed) {
    return (
      <div className="relative min-h-screen bg-stone-900">
        <GenerationFailedScreen 
          dict={dict} 
          failureHint={generationFailureHint}
          onOpenSettings={() => { setMenuView('settings'); setIsMenuOpen(true); }} 
        />
        <GameMenu 
          isOpen={isMenuOpen}
          onClose={() => setIsMenuOpen(false)}
          menuView={menuView}
          setMenuView={setMenuView}
          dict={dict}
          lang={lang}
          levelDictionary={LEVEL_DICTIONARY}
          menuSettings={menuSettings}
          setMenuSettings={setMenuSettings}
          onReplay={handleReplay}
          onShowSolution={handleShowSolution}
          onGenerateNew={(newSettings) => { setIsMenuOpen(false); onGenerateNew(newSettings); }}
          onExportState={handleExportStateString}
          onImportState={handleImportStateString}
          isVictorious={isVictorious}
          isDemonstrating={isDemonstrating}
          isAnimatingLoot={isAnimatingLoot}
          puzzle={puzzle}
          debugMode={debugMode}
          setDebugMode={setDebugMode}
          lightingSettings={lightingSettings}
          setLightingSettings={setLightingSettings}
          currentLevelId={level.id}
          activeGameSettings={activeGameSettings}
          caveDarknessMode={caveDarknessMode}
          gameMode={gameMode}
          campaignDifficulty={campaignDifficulty}
          onReturnToMap={onReturnToMap ? () => { setIsMenuOpen(false); onReturnToMap(); } : null}
          onReturnToMainMenu={onReturnToMainMenu ? () => { setIsMenuOpen(false); onReturnToMainMenu(); } : null}
          ninjaEyeStyle={ninjaEyeStyle}
          onToggleNinjaEyeStyle={handleToggleNinjaEyeStyle}
        />
      </div>
    );
  }

  if (!puzzle) {
    return <GeneratingScreen dict={dict} isDeepCave={level.id === 'deep_cave'} />;
  }

  const playerPos = pathHistory[pathHistory.length - 1];
  const displayPlayerPos = tempPlayerPos || playerPos;
  const playerScale = heroEnteredShip ? 'scale-50 opacity-0' : 'scale-100';
  const playerFilter = '';
  const playerZ = level.id === 'ninja_garden' ? 194 : 35;

  const totalMapWidth = screensX > 1 ? `${screensX * 100}%` : '100%';
  const totalMapHeight = (level.mechanics.isVertical || useIsotropic) ? `${screens * 100}%` : '100%';
  const isDrowning = alertEntityId === 'out_of_air';
  const isDrowningAscending = Boolean(drowningFloatPos);

  let mapTranslateX = '0%';
  let scrollOffsetXPct = 0;
  if (!isLevelEditor && screensX > 1) {
    const screenPctX = 100 / screensX;
    const maxScrollPctX = Math.max(0, 100 - screenPctX);
    const _scrollX = drowningFloatPos ? drowningFloatPos.x : displayPlayerPos.x;
    const scrollXAsPct = useIsotropic ? (_scrollX / worldWidth) * 100 : _scrollX;
    let targetScrollX = scrollXAsPct - (screenPctX / 2);
    if (targetScrollX < 0) targetScrollX = 0;
    if (targetScrollX > maxScrollPctX) targetScrollX = maxScrollPctX;
    scrollOffsetXPct = targetScrollX;
    mapTranslateX = `-${targetScrollX}%`;
  }

  let mapTranslateY = '0%';
  let scrollOffsetYPct = 0;
  if (isLevelEditor) {
    scrollOffsetYPct = editorScrollY;
    mapTranslateY = `-${editorScrollY}%`;
  } else if (level.mechanics.isVertical || useIsotropic) {
    const screenPct = 100 / screens;
    const bottomOverscrollPct = level.id === 'underground' ? 18 : 0;
    const maxScrollPct = Math.max(0, 100 - screenPct + bottomOverscrollPct);
    const _attachedEnt = puzzle ? puzzle.puzzleEntities.find(e => e.id === attachedEntityId) : null;
    let _scrollY = drowningFloatPos ? drowningFloatPos.y : displayPlayerPos.y;
    if (_attachedEnt && _attachedEnt.id === 'dolphin_1') {
      _scrollY = dolphinYPos;
    }
    const scrollYAsPct = useIsotropic ? (_scrollY / worldHeight) * 100 : _scrollY;
    let targetScroll = scrollYAsPct - (screenPct / 2);
    if (targetScroll < 0) targetScroll = 0;
    if (targetScroll > maxScrollPct) targetScroll = maxScrollPct;
    scrollOffsetYPct = targetScroll;
    mapTranslateY = `-${targetScroll}%`;
  }

  const getCinematicZoomOrigin = (worldX: number, worldY: number) => {
    const wxAsPct = useIsotropic ? (worldX / worldWidth) * 100 : worldX;
    const wyAsPct = useIsotropic ? (worldY / worldHeight) * 100 : worldY;
    const screenPctX = screensX > 1 ? 100 / screensX : 100;
    const screenPctY = (level.mechanics.isVertical || useIsotropic) ? 100 / screens : 100;
    const vpX = Math.max(12, Math.min(88, ((wxAsPct - scrollOffsetXPct) / screenPctX) * 100));
    const vpY = Math.max(12, Math.min(88, ((wyAsPct - scrollOffsetYPct) / screenPctY) * 100));
    return `${vpX.toFixed(1)}% ${vpY.toFixed(1)}%`;
  };

  const playerTransition = (attachedEntityId || isDrowningAscending)
    ? 'transition-none'
    : isMidMultiWaypoint
      ? 'ease-linear'
      : level.id === 'ninja_garden'
        ? (isMultiWaypointWalk ? 'ease-out' : 'ease-in-out')
        : 'ease-out';
  const playerTransitionDuration = (attachedEntityId || isDrowningAscending) ? '0ms' : `${moveDurationMs}ms`;

  let playerVisualX = drowningFloatPos ? drowningFloatPos.x : displayPlayerPos.x;
  let playerVisualY = drowningFloatPos ? drowningFloatPos.y : displayPlayerPos.y;
  let playerRotation = isDrowning ? 180 : 0;

  if (attachedEntityId) {
    const attachedEnt = puzzle.puzzleEntities.find(e => e.id === attachedEntityId);
    if (attachedEnt) {
      const custom = getCustomEntityMovement(attachedEnt);
      if (custom) {
        const xOffset = custom.flip ? 2 : -2;
        playerVisualX = custom.x + xOffset;
        playerVisualY = custom.y - 4.5;
        playerRotation = (custom.rotate || 0) * 0.6;
      }
    }
  }

  const isHeavyUnderwater = isHeavyDivingLoad(level, inventory, isTransformed);
  const isSubmerged = isHeroSubmerged(level, { x: playerVisualX, y: playerVisualY });
  const heroFace = getAquaticHeroFace({
    isDrowning,
    isRefillingAir,
    isTransformed,
    isInventoryFullAlert,
    isSubmerged
  });

  const handleStrongroomChestClick = async (e: MouseEvent) => {
    e.stopPropagation();
    if (level.id !== 'shipwreck_v2' || !puzzle) return;
    if (isVictorious || isDemonstrating || isAnimatingLoot || isCutsceneActive || isRefillingAir || alertEntityId === 'out_of_air' || outOfAirModal || fishingCatch) return;
    if (shipwreckChestClicks >= 3) return;

    if (isTransformedRef.current) {
      triggerAirPocketBlocked();
      return;
    }

    const chestPos = puzzle.geometry?.chestPos || SHIPWRECK_V2_CHEST_POS;
    const curPos = pathHistory[pathHistory.length - 1];
    const spiritDefeated = defeated.includes('marooned_spirit');

    if (!spiritDefeated) {
      const spiritEnt = puzzle.puzzleEntities.find(ent => ent.id === 'marooned_spirit');
      if (spiritEnt && Math.hypot(curPos.x - chestPos.x, curPos.y - chestPos.y) > 22) {
        const approachPath = navigateTo(spiritEnt.x, spiritEnt.y, 5, 3, true);
        if (approachPath && approachPath.length > 0) {
          const wasFullBeforeMove = isHeavyDivingLoad(level, inventoryRef.current, false);
          saveHistory();
          const completed = await walkWaypointsStepByStep(approachPath, curPos, wasFullBeforeMove);
          setIsAnimatingLoot(false);
          if (!completed) return;
          const landed = approachPath[approachPath.length - 1];
          handlePostActionAir(landed.y, false, { wasFullBeforeMove, dropPos: landed });
        }
      }
      setAlertEntityId('marooned_spirit');
      scheduleTimeout(() => clearAlertIfStill('marooned_spirit'), ALERT_DURATION_MS);
      return;
    }

    if (!isInShipwreckV2AirPocket(curPos.x, curPos.y) || Math.hypot(curPos.x - chestPos.x, curPos.y - chestPos.y) > 20) {
      const walkPath = navigateTo(chestPos.x, chestPos.y, 5, 3, true);
      if (!walkPath || walkPath.length === 0) return;
      const wasFullBeforeMove = isHeavyDivingLoad(level, inventoryRef.current, false);
      saveHistory();
      const completed = await walkWaypointsStepByStep(walkPath, curPos, wasFullBeforeMove);
      setIsAnimatingLoot(false);
      if (!completed) return;
      const landed = walkPath[walkPath.length - 1];
      handlePostActionAir(landed.y, false, { wasFullBeforeMove, dropPos: landed });
    }

    const nextClicks = Math.min(3, shipwreckChestClicks + 1);
    setShipwreckChestClicks(nextClicks);

    if (nextClicks < 3) {
      setIsChestShaking(true);
      scheduleTimeout(() => setIsChestShaking(false), 380);
    } else {
      launchStrongroomChestFinale(chestPos);
    }
  };

  const handleSwimToSurface = async (e?: MouseEvent) => {
    e?.stopPropagation();
    if (isVictorious || isDemonstrating || isAnimatingLoot || isCutsceneActive || isRefillingAir || alertEntityId === 'out_of_air' || outOfAirModal || fishingCatch) return;
    const curPos = pathHistory[pathHistory.length - 1];
    const isShipwreckLevel = level.id === 'shipwreck' || level.id === 'shipwreck_v2';
    if (isShipwreckLevel) {
      if (isTransformedRef.current) return;
      if (isShipwreckAirPocketPos(level.id, curPos.x, curPos.y)) {
        if (airRef.current < maxAir) {
          airRef.current = maxAir;
          setAir(maxAir);
        }
        return;
      }
    } else if (curPos.y <= effectiveCampPos.y + 2) {
      return;
    }

    const airTarget = level.id === 'shipwreck_v2'
      ? { ...SHIPWRECK_V2_AIR_POCKET_RETURN_POS, depth: 3 }
      : level.id === 'shipwreck'
        ? { ...SHIPWRECK_AIR_POCKET_RETURN_POS, depth: 3 }
        : { ...effectiveCampPos, zone: 1, depth: effectiveCampPos.depth || 3 };

    const wasFullBeforeMove = isHeavyDivingLoad(level, inventoryRef.current, isTransformedRef.current);
    const returnPath = navigateTo(airTarget.x, airTarget.y, airTarget.zone, airTarget.depth || 3, false);
    if (isShipwreckLevel && returnPath.length === 0) return;

    const resolvedReturnPath = returnPath.length > 0
      ? returnPath
      : [{ x: airTarget.x, y: airTarget.y, depth: airTarget.depth || 3, zone: airTarget.zone || 1 }];

    if (dolphinStateRef.current === 'idle_deep') {
      startDolphinReturn(false);
    }
    setAttachedEntityId(null);
    saveHistory();
    setIsSwimmingToSurface(true);

    if (level.id === 'shipwreck_v2' && resolvedReturnPath.length > 1) {
      triggerAirLossBubbles(curPos.x, curPos.y, wasFullBeforeMove);
      const completed = await walkWaypointsStepByStep(resolvedReturnPath, curPos, wasFullBeforeMove);
      setIsSwimmingToSurface(false);
      setIsAnimatingLoot(false);
      if (!completed) return;
      airRef.current = maxAir;
      setAir(maxAir);
      return;
    }

    const swimDuration = getSurfaceSwimDurationMs(
      level,
      curPos,
      airTarget,
      inventoryRef.current,
      isTransformedRef.current,
      wasFullBeforeMove
    );
    setMoveDurationMs(swimDuration);
    triggerAirLossBubbles(curPos.x, curPos.y, wasFullBeforeMove);
    setIsAnimatingLoot(true);
    maybeTriggerWaterSplash(curPos, resolvedReturnPath[resolvedReturnPath.length - 1]);
    setPathHistory(prev => [...prev, ...resolvedReturnPath]);
    scheduleTimeout(() => {
      setIsSwimmingToSurface(false);
      setIsAnimatingLoot(false);
      revertMermanOnSurface();
      airRef.current = maxAir;
      setAir(maxAir);
    }, swimDuration);
  };

  return (
    <div className="h-[100dvh] w-full bg-stone-900 flex flex-col items-center justify-center p-0 sm:p-4 font-serif select-none overflow-hidden relative">
      <LevelEditorOverlay 
        isLevelEditor={isLevelEditor}
        editorNodes={editorNodes}
        setEditorNodes={setEditorNodes}
        level={level}
        innerMapRef={innerMapRef}
      />

      <MagicTransformationOverlay 
        isMagicAnimating={Boolean(isMagicAnimating && !transformCinematic)}
        playerVisualX={playerVisualX}
        playerVisualY={playerVisualY}
      />

      <div 
        className="flex flex-col w-full h-[100dvh] sm:w-auto sm:h-[95dvh] sm:aspect-[9/19.5] sm:max-w-[45dvh] sm:rounded-3xl shadow-2xl relative ring-0 sm:ring-8 ring-stone-950 overflow-hidden mx-auto" 
        style={{ containerType: 'inline-size', containerName: 'game' }}
      >
        <div 
          ref={mapRef} 
          className={`@container isolate relative w-full flex-1 ${
            useIsotropic
              ? 'bg-stone-950 flex items-center justify-center'
              : (level.id === 'underwater' || level.id === 'shipwreck')
                ? 'bg-slate-950 shadow-[inset_0_0_60px_rgba(2,6,23,0.75),0_10px_30px_rgba(0,0,0,0.5)]'
                : level.mechanics.isCaveType
                  ? 'bg-[#14100d]'
                  : 'bg-[#dcb27b] shadow-[inset_0_0_80px_rgba(100,50,0,0.6),0_10px_30px_rgba(0,0,0,0.5)]'
          } overflow-hidden cursor-pointer`}
          style={useIsotropic ? { containerType: 'size', contain: 'layout paint' } : { contain: 'layout paint' }}
          onWheel={(e) => {
            if (isLevelEditor) {
              setEditorScrollY(prev => {
                const screenPct = 100 / (screens || 1);
                const maxScrollPct = Math.max(0, 100 - screenPct);
                let newScroll = prev + (e.deltaY > 0 ? 5 : -5);
                if (newScroll < 0) newScroll = 0;
                if (newScroll > maxScrollPct) newScroll = maxScrollPct;
                return newScroll;
              });
            }
          }}
        >
          <AirIndicator 
            air={air}
            level={level}
            isTransformed={isTransformed}
            isHeavy={isHeavyUnderwater}
            airCost={getDivingAirCost(level, inventory, isTransformed)}
            onSwimToSurface={handleSwimToSurface}
          />

          <div
            className={useIsotropic ? 'relative overflow-hidden bg-[#181310]' : 'contents'}
            style={useIsotropic ? {
              width: `min(100cqw, calc(100cqh * 100 / ${CANONICAL_SCREEN_HEIGHT}))`,
              height: `min(100cqh, calc(100cqw * ${CANONICAL_SCREEN_HEIGHT} / 100))`,
              containerType: 'inline-size'
            } : undefined}
          >
            <div
              ref={zoomContainerRef}
              data-testid="zoom-viewport"
              className={`relative w-full h-full overflow-hidden ${isPanning ? 'cursor-grabbing' : zoomState.zoom > 1 ? 'cursor-grab' : ''}`}
              style={{ touchAction: isLevelEditor ? 'auto' : 'none' }}
              onPointerDown={handleZoomPointerDown}
              onDragOver={(e) => {
                if (level.id === 'underwater') e.preventDefault();
              }}
              onDrop={(e) => {
                if (level.id !== 'underwater') return;
                const dropItemId = e.dataTransfer?.getData('application/x-gt-water-drop');
                if (dropItemId) {
                  e.preventDefault();
                  e.stopPropagation();
                  handleDropItemInWater(dropItemId);
                }
              }}
              onClickCapture={(e) => {
                if (suppressNextClickRef.current) {
                  suppressNextClickRef.current = false;
                  e.stopPropagation();
                  e.preventDefault();
                }
              }}
            >
              <div
                data-testid="zoom-transform"
                data-cinematic-zoom={cinematicZoom ? String(cinematicZoom.scale) : undefined}
                className="relative w-full h-full"
                style={zoomState.zoom > 1 ? {
                  transformOrigin: '0 0',
                  transform: `translate3d(${zoomState.pan.x}px, ${zoomState.pan.y}px, 0) scale(${zoomState.zoom})`
                } : cinematicZoom ? {
                  transformOrigin: getCinematicZoomOrigin(cinematicZoom.worldX, cinematicZoom.worldY),
                  transform: `scale(${cinematicZoom.scale})`,
                  transition: `transform ${cinematicZoom.durationMs ?? 700}ms cubic-bezier(0.22, 1, 0.36, 1)`
                } : undefined}
              >
                <WorldViewport 
                  innerMapRef={innerMapRef}
              level={level}
              totalMapWidth={totalMapWidth}
              totalMapHeight={totalMapHeight}
              mapTranslateX={mapTranslateX}
              mapTranslateY={mapTranslateY}
              unlockedZones={unlockedZones}
              isTransformed={isTransformed}
              hasUnlockedMerman={hasUnlockedMerman}
              hasDeepTreasure={hasDeepTreasure}
              attachedEntityId={attachedEntityId}
              debugMode={debugMode}
              polyPoints={polyPoints}
              extraLightPolygons={extraLightPolygons}
              exploredPolygons={exploredPolygons}
              caveDarknessMode={caveDarknessMode}
              litBraziers={litBraziers}
              visibleBraziersSet={effectiveVisibleBraziersSet}
              onLightBrazier={handleLightBrazier}
              displayPlayerPos={displayPlayerPos}
              debugSegments={debugSegments}
              lightingSettings={effectiveLighting}
              gameTime={gameTime}
              isLevelEditor={isLevelEditor}
              clickIndicator={clickIndicator}
              heroBubbleBursts={heroBubbleBursts}
              waterSplashes={waterSplashes}
              envItemState={envItemState}
              envItemCaughtPos={envItemCaughtPos}
              handleCatchRiverFish={handleCatchRiverFish}
              schoolsOfFish={schoolsOfFish}
              handleCatchSchoolFish={handleCatchSchoolFish}
              roamingBoats={roamingBoats}
              handleBoatTrade={handleBoatTrade}
              alertEntityId={alertEntityId}
              alertReason={alertReason}
              isInventoryFullAlert={isInventoryFullAlert}
              pathHistory={pathHistory}
              tempPlayerPos={tempPlayerPos}
              playerPos={playerPos}
              campItems={campItems}
              visibleCampItemsSet={effectiveVisibleCampItemsSet}
              handleCampItemClick={handleCampItemClick}
              handleCampClick={handleCampClick}
              campChestCount={campChestItems.length}
              onOpenCampChest={chestConfig.enabled ? handleOpenCampChest : undefined}
              witchCameoActive={witchCameoActive}
              witchCameoPhase={witchCameoPhase}
              transformCinematic={transformCinematic}
              selectedItemTypes={selectedItemTypes}
              flyingItem={flyingItem}
              massFlyingTreasures={massFlyingTreasures}
              puzzle={puzzle}
              defeated={defeated}
              dict={dict}
              selectedEntityId={selectedEntityId}
              animatingEntities={animatingEntities}
              buriedEntities={buriedEntities}
              inkFogEntities={inkFogEntities}
              visibleEntitiesSet={effectiveVisibleEntitiesSet}
              wallSegments={wallSegments}
              breakingRockIds={breakingRockIds}
              crackingRockIds={crackingRockIds}
              breakingRockSegment={breakingRockSegment}
              selectedRockSegment={selectedRockSegment}
              openingCrateIds={openingCrateIds}
              bridgingChasmIds={bridgingChasmIds}
              inventory={inventory}
              wildLightSources={wildLightSources}
              lanternfishLightCount={getHeldLanternfishLightCount(inventory)}
              fishReachCue={fishReachCue}
              showFishGrabHint={targetSteps < SEA_PRESETS.expert.targetSteps}
              isMagicAnimating={isMagicAnimating}
              getCustomEntityMovement={getCustomEntityMovement}
              handleInteract={handleInteractStable}
              playerVisualX={playerVisualX}
              playerVisualY={playerVisualY}
              playerRotation={playerRotation}
              playerScale={playerScale}
              playerFilter={playerFilter}
              playerZ={playerZ}
              playerTransition={playerTransition}
              playerTransitionDuration={playerTransitionDuration}
              isSubmerged={isSubmerged}
              isDrowning={isDrowning}
              isDrowningAscending={isDrowningAscending}
              isSwimmingToSurface={isSwimmingToSurface}
              isMidMultiWaypoint={isMidMultiWaypoint}
              heroFace={heroFace}
              isAnimatingLoot={isAnimatingLoot}
              isHeavyUnderwater={isHeavyUnderwater}
              onFlushKelp={handleFlushKelp}
              rustlingKelpId={rustlingKelpId}
              shipwreckChestClicks={shipwreckChestClicks}
              isChestShaking={isChestShaking}
              onStrongroomChestClick={handleStrongroomChestClick}
              ninjaGardenProps={memoizedNinjaGardenProps}
              ninjaPortalPlaced={ninjaPortalPlaced}
              ninjaPortalOrientations={ninjaPortalOrientations}
              inspectedPortalSection={inspectedPortalSection}
              portalSputterIndices={portalSputterIndices}
              onPortalSectionClick={handlePortalSectionClick}
              onPortalSectionRotate={handleRotatePortalSection}
              onPortalSectionRemove={handleRemovePortalSection}
              onPortalCloseInspect={handleClosePortalInspect}
              isPortalSucking={ninjaPortalCutsceneStage === 'sucking'}
              riverRaftCutsceneStage={riverRaftCutsceneStage}
              waterfallRaftSailing={waterfallRaftSailing}
              showTrophy={showTrophy}
              onCellClick={(e) => {
                if (!innerMapRef.current) return;
                const rect = innerMapRef.current.getBoundingClientRect();
                const clickX = ((e.clientX - rect.left) / rect.width) * (useIsotropic ? worldWidth : 100);
                const clickY = ((e.clientY - rect.top) / rect.height) * (useIsotropic ? worldHeight : 100);
                handleCellClick(e, clickX, clickY);
              }}
            />
              </div>
            </div>
          </div>

          {!isLevelEditor && zoomState.zoom > 1.01 && (
            <button
              type="button"
              data-testid="zoom-reset-button"
              onClick={(e) => {
                e.stopPropagation();
                resetZoom();
              }}
              className="absolute bottom-3 right-3 z-[150] bg-stone-900/85 hover:bg-stone-800 text-amber-100 text-xs font-bold px-2.5 py-1 rounded-full border border-stone-600 shadow-lg backdrop-blur-sm flex items-center gap-1.5 transition-colors"
              title="Reset Zoom (1×)"
            >
              <span>🔍 {zoomState.zoom.toFixed(1)}×</span>
              <span className="text-stone-400">✕</span>
            </button>
          )}

          {level.id !== 'underwater' && level.id !== 'shipwreck' && level.id !== 'shipwreck_v2' && level.id !== 'ninja_garden' && (
            <div className="absolute inset-0 opacity-10 z-[140] pointer-events-none" style={{ backgroundImage: 'radial-gradient(#5c3a21 1px, transparent 1px)', backgroundSize: '30px 30px' }} />
          )}
          
          <TopBar 
            onOpenMenu={() => { setMenuSettings(activeGameSettings); setMenuView('main'); setIsMenuOpen(true); }}
          />

          {level.id === 'waterfall_cove' && waterfallRapidsActive && !isLevelEditor && (
            <WaterfallRapidsMiniGame
              dict={dict}
              isHardMode={activeGameSettings.steps >= 6}
              onComplete={handleWaterfallRapidsComplete}
            />
          )}

          <VictoryCelebration
            showVictoryMsg={showVictoryMsg}
            dict={dict}
            victoryActions={victoryActions}
            headingOverride={
              waterfallOutcome === 'cave'
                ? (dict.waterfallCaveVictoryTitle || dict.questComplete)
                : waterfallOutcome === 'sea'
                  ? (dict.waterfallSeaVictoryTitle || dict.questComplete)
                  : null
            }
            nextLevelLabel={!victoryActions && level.mechanics.nextLevelId ? dict.descendDeeper : null}
            onNextLevel={
              !victoryActions && level.mechanics.nextLevelId && onGenerateNew
                ? () => {
                    const nextId = level.mechanics.nextLevelId!;
                    if (nextId === 'deep_cave') {
                      const rawPreset = detectUndergroundPresetId(
                        (puzzle?.settings as Record<string, any>) || resolvedUndergroundSettings
                      );
                      const mappedPreset = rawPreset === 'custom' ? 'normal' : rawPreset;
                      const nextDeep = DEEP_CAVE_PRESETS[mappedPreset] || DEFAULT_DEEP_CAVE_SETTINGS;
                      onGenerateNew({
                        levelId: 'deep_cave',
                        steps: nextDeep.targetSteps,
                        diggers: nextDeep.numDiggers,
                        deepCaveSettings: nextDeep
                      });
                    } else {
                      onGenerateNew({
                        levelId: nextId,
                        steps: targetSteps,
                        diggers: numDiggers,
                        deepCaveSettings: null
                      });
                    }
                  }
                : null
            }
          />

          <DrowningVignetteOverlay
            isDrowning={isDrowning && (level.id === 'underwater' || level.id === 'shipwreck' || level.id === 'shipwreck_v2')}
            isAscending={isDrowningAscending}
            dict={dict}
          />

          {(level.id === 'shipwreck' || level.id === 'shipwreck_v2') && alertEntityId === 'air_pocket_blocked' && (
            <div
              data-testid="air-pocket-blocked-banner"
              dir={lang === 'he' ? 'rtl' : 'ltr'}
              className="absolute top-16 inset-x-4 z-[245] mx-auto max-w-xs bg-sky-950/95 border-2 border-cyan-300 text-cyan-100 px-3 py-2 rounded-2xl shadow-2xl text-center font-sans animate-bounce flex flex-col items-center gap-0.5"
            >
              <span className="text-base tracking-widest inline-flex items-center gap-1">
                <span>🧜‍♂️ 💦 🚫 ➔</span>
                <SpriteIcon id="sea_witch" emoji="😈" />
              </span>
              {level.id === 'shipwreck' && (
                <span className="text-xs sm:text-sm font-bold">{dict.airPocketBlocked}</span>
              )}
            </div>
          )}

          {fishingCatch && (
            <FishingCatchOverlay
              fishType={fishingCatch.fish.type}
              fishEmoji={level.items.find(i => i.id === fishingCatch.fish.type)?.emoji || '🐟'}
              fishName={dict.items?.[fishingCatch.fish.type] || fishingCatch.fish.type}
              isTransformed={isTransformed}
              dict={dict}
              lang={lang}
              onResolve={handleResolveFishingCatch}
            />
          )}

          {outOfAirModal && (
            <OutOfAirModal
              items={outOfAirModal.items}
              level={level}
              dict={dict}
              lang={lang}
              lostAtSea={Boolean(outOfAirModal.lostAtSea)}
              onConfirmKeep={handleConfirmOutOfAir}
              onRestartLevel={handleReplay}
            />
          )}

          {chestConfig.enabled && isCampChestOpen && (
            <CampChestModal
              chestItems={campChestItems}
              level={level}
              dict={dict}
              lang={lang}
              onStoreItem={handleStoreToCampChest}
              onTakeItem={handleTakeFromCampChest}
              onClose={() => setIsCampChestOpen(false)}
            />
          )}

          {campaignBanner && (
            <div
              data-testid="campaign-difficulty-banner"
              className="absolute top-16 inset-x-4 z-[220] mx-auto max-w-md bg-cyan-950/95 border-2 border-cyan-400 text-cyan-100 px-4 py-2.5 rounded-xl shadow-2xl flex items-center justify-between gap-3 text-xs sm:text-sm font-sans"
              dir={lang === 'he' ? 'rtl' : 'ltr'}
            >
              <span>🧭 {campaignBanner}</span>
              {onDismissCampaignBanner && (
                <button
                  type="button"
                  onClick={onDismissCampaignBanner}
                  className="shrink-0 bg-cyan-800 hover:bg-cyan-700 px-2.5 py-1 rounded-lg font-bold text-white cursor-pointer"
                >
                  ✕
                </button>
              )}
            </div>
          )}

          {saveVersionWarning && dict.saveVersionMismatch && (
            <div
              data-testid="save-version-warning"
              className="absolute top-16 inset-x-4 z-[220] mx-auto max-w-md bg-amber-950/95 border-2 border-amber-500 text-amber-100 px-4 py-3 rounded-xl shadow-2xl flex items-center justify-between gap-3 text-xs sm:text-sm font-sans"
              dir={lang === 'he' ? 'rtl' : 'ltr'}
            >
              <span>⚠️ {dict.saveVersionMismatch}</span>
              {onDismissSaveVersionWarning && (
                <button
                  type="button"
                  onClick={onDismissSaveVersionWarning}
                  className="shrink-0 bg-amber-800 hover:bg-amber-700 px-2.5 py-1 rounded-lg font-bold text-white"
                >
                  ✕
                </button>
              )}
            </div>
          )}
        </div>

        <InventoryBar 
          isGreyscale={isNinjaNightVision}
          inventory={inventory}
          selectedItemTypes={selectedItemTypes}
          toggleInventoryType={toggleInventoryType}
          handleUndo={handleUndo}
          isDemonstrating={isDemonstrating}
          isAnimatingLoot={isAnimatingLoot}
          isRefillingAir={isRefillingAir || Boolean(outOfAirModal) || Boolean(fishingCatch)}
          historyStack={historyStack}
          level={level}
          dict={dict}
          isInventoryFullAlert={isInventoryFullAlert}
          isSubmerged={isSubmerged}
          onDropItemInWater={level.id === 'underwater' ? handleDropItemInWater : undefined}
          isCampChestOpen={chestConfig.enabled && isCampChestOpen}
          onChestDropToBackpack={(itemId) => {
            const ok = handleTakeFromCampChest(itemId, false);
            if (!ok) triggerInventoryFullAlert('camp_chest');
          }}
          onStoreAllToChest={(itemId) => handleStoreToCampChest(itemId, true)}
        />
      </div>

      <GameMenu 
        isOpen={isMenuOpen}
        onClose={() => setIsMenuOpen(false)}
        menuView={menuView}
        setMenuView={setMenuView}
        dict={dict}
        lang={lang}
        setLang={setLang}
        levelDictionary={LEVEL_DICTIONARY}
        menuSettings={menuSettings}
        setMenuSettings={setMenuSettings}
        onReplay={handleReplay}
        onShowSolution={handleShowSolution}
        onGenerateNew={(newSettings) => { setIsMenuOpen(false); onGenerateNew(newSettings); }}
        onExportState={handleExportStateString}
        onImportState={handleImportStateString}
        isVictorious={isVictorious}
        isDemonstrating={isDemonstrating}
        isAnimatingLoot={isAnimatingLoot}
        puzzle={puzzle}
        debugMode={debugMode}
        setDebugMode={setDebugMode}
        lightingSettings={lightingSettings}
        setLightingSettings={setLightingSettings}
        currentLevelId={level.id}
        activeGameSettings={activeGameSettings}
        caveDarknessMode={caveDarknessMode}
        gameMode={gameMode}
        campaignDifficulty={campaignDifficulty}
        onReturnToMap={onReturnToMap ? () => { setIsMenuOpen(false); onReturnToMap(); } : null}
        onReturnToMainMenu={onReturnToMainMenu ? () => { setIsMenuOpen(false); onReturnToMainMenu(); } : null}
        ninjaEyeStyle={ninjaEyeStyle}
        onToggleNinjaEyeStyle={handleToggleNinjaEyeStyle}
      />
    </div>
  );
}

export default GameInstance;
