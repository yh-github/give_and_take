import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  CANONICAL_SCREEN_HEIGHT,
  UNDERWATER_FISHING_MODE
} from '../constants.ts';
import STRINGS from '../strings.ts';
import {
  getLevelRules,
  type GameState,
  type WalkGeometry
} from '../engine/index.ts';
import { useGameEngine } from './useGameEngine.ts';
import { useLightingAndVisibility } from './game/useLightingAndVisibility.ts';
import { useNinjaGardenRuntime } from './game/useNinjaGardenRuntime.ts';
import { useSeaActions } from './game/useSeaActions.ts';
import { useSeaEnvironment } from './game/useSeaEnvironment.ts';
import { useSolutionDemo } from './game/useSolutionDemo.ts';
import { useVictoryCinematics } from './game/useVictoryCinematics.ts';
import { useViewportZoom } from './game/useViewportZoom.ts';
import { useHeroMovement } from './game/useHeroMovement.ts';
import { restoreSavedGame, useGamePersistence } from './game/useGamePersistence.ts';
import { usePuzzleLifecycle } from './game/usePuzzleLifecycle.ts';
import { useWorldNavigation } from './game/useWorldNavigation.ts';
import { useEntityInteraction } from './game/useEntityInteraction.ts';
import { GameWorldShell } from './game/GameWorldShell.tsx';
import { getMaxAir } from '../logic/underwater.ts';
import { DEFAULT_LIGHTING } from './GameMenu.tsx';
import type { RiverRaftBuildStage } from '../levels/home_village/components.tsx';
import type { TransformCinematicState } from './WorldViewport.tsx';
import { getCampChestConfig } from '../logic/campChest.ts';
import {
  readSavedNinjaEyeStyle,
  toggleNinjaEyeStyle,
  writeSavedNinjaEyeStyle,
  type EyeStyleId,
  type NinjaSurrenderOfferState,
  type NinjaWalkOffState
} from '../levels/ninja_garden/components.tsx';
import {
  GARDEN_SCREENS,
  getNinjaGardenObstacleSegments
} from '../levels/ninja_garden/data.ts';
import {
  computeBrazierLightPolygons,
  computeMoonlightPolygon,
  computeSweepLightPolygon,
  type NinjaCritterState,
  type NinjaVanishGhost
} from '../levels/ninja_garden/logic.ts';
import { resolveNinjaGardenSettings } from '../levels/ninja_garden/presets.ts';
import type {
  ActiveGameSettings,
  AlertReason,
  CampItemState,
  ClickIndicatorState,
  FishReachCueState,
  FlyingItemState,
  GameHistoryEntry,
  GameInstanceProps,
  HeroBubbleBurst,
  LightingSettings,
  MapNode,
  MenuView,
  PathHistoryPoint,
  Point2D,
  PortalStoneOrientation,
  PuzzleData,
  RoamingBoatState,
  SchoolFishState,
  WaterSplashState
} from '../types/index.ts';

/** The View's own game state, mirrored for handlers that run between renders (the engine's is in `gameEngine`). */
interface GameStateSnapshotRef {
  pathHistory: PathHistoryPoint[];
  envItemState: string;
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

const NO_ITEMS: string[] = [];
const START_ZONES: number[] = [1];
const NO_CAMP_ITEMS: CampItemState[] = [];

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
  const levelRules = getLevelRules(level.id);
  /** Sea levels: the named features of this sea (`sea_shared/config.ts`); `null` on land. */
  const sea = levelRules.sea ?? null;
  const seaView = sea?.view ?? null;
  const seaHull = sea?.hull ?? null;
  /** Ninja Garden config (`ninja_garden/config.ts`); `null` on other levels. */
  const garden = levelRules.garden ?? null;
  const defaultLitBraziers = levelRules.defaultLitBraziers ?? NO_ITEMS;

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

  // The engine owns the backpack, the camp chest and world items, the defeated set, the open zones and the undo
  // stack (HEADLESS_ENGINE_PLAN.md Phase 2). The View renders the engine's shown state and never sets them.
  const gameEngine = useGameEngine<GameHistoryEntry>({
    level,
    initial: () =>
      savedState?.puzzle ? restoreSavedGame(level, savedState.puzzle as PuzzleData, savedState, maxAir) : { state: null },
    sync: state => syncViewOwnedFields(state),
    captureView: () => captureViewSnapshot()
  });
  const inventory = gameEngine.state?.inventory ?? NO_ITEMS;
  const unlockedZones = gameEngine.state?.unlockedZones ?? START_ZONES;
  const defeated = gameEngine.state?.defeated ?? NO_ITEMS;
  const campItems = gameEngine.state?.campItems ?? NO_CAMP_ITEMS;
  const historyStack = gameEngine.history;
  /** The shown backpack / defeated set right now (for handlers that run between renders). */
  // Both must keep their identity between renders: the view hooks list them as effect dependencies, so a new object
  // per render would restart those effects (boat spawner, dolphin) every time.
  const { getShown } = gameEngine;
  const inventoryRef = useMemo(() => ({ get current(): string[] { return getShown()?.inventory ?? NO_ITEMS; } }), [getShown]);
  const liveDefeated = useCallback((): string[] => getShown()?.defeated ?? NO_ITEMS, [getShown]);
  const [litBraziers, setLitBraziers] = useState<string[]>(() =>
    savedState?.litBraziers ?? [...defaultLitBraziers]
  );
  const [selectedItemTypes, setSelectedItemTypes] = useState<string[]>([]);
  const [pathHistory, setPathHistory] = useState<PathHistoryPoint[]>(() => savedState?.pathHistory || [{ ...level.campPos, zone: 1 }]);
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
  const [massFlyingTreasures, setMassFlyingTreasures] = useState<FlyingItemState[]>([]);
  const [clickIndicator, setClickIndicator] = useState<ClickIndicatorState | null>(null);
  const [fishReachCue, setFishReachCue] = useState<FishReachCueState | null>(null);
  const [heroBubbleBursts, setHeroBubbleBursts] = useState<HeroBubbleBurst[]>([]);
  const [waterSplashes, setWaterSplashes] = useState<WaterSplashState[]>([]);
  const [moveDurationMs, setMoveDurationMs] = useState(300);
  const [isMidMultiWaypoint, setIsMidMultiWaypoint] = useState(false);
  const [isMultiWaypointWalk, setIsMultiWaypointWalk] = useState(false);
  const [isNinjaHeroWalking, setIsNinjaHeroWalking] = useState(false);

  /** The generator settings of levels with their own settings shape (caves, Ninja Garden); `null` elsewhere. */
  const resolvedLevelSettings = useMemo(
    () =>
      levelRules.resolveSettings?.({
        saved: (savedState?.settings as Record<string, unknown> | null | undefined) ?? null,
        explicit: (deepCaveSettings as Record<string, unknown> | null) ?? null,
        targetSteps,
        numDiggers
      }) ?? null,
    [levelRules, savedState?.settings, deepCaveSettings, targetSteps, numDiggers]
  );

  const activeGameSettings: ActiveGameSettings = useMemo(() => ({
    levelId: level.id,
    steps: Number((puzzle?.settings as Record<string, any> | undefined)?.targetSteps ?? targetSteps),
    diggers: Number((puzzle?.settings as Record<string, any> | undefined)?.numDiggers ?? numDiggers),
    deepCaveSettings:
      levelRules.normalizeSettings && resolvedLevelSettings
        ? levelRules.normalizeSettings(
            (puzzle?.settings as Record<string, unknown> | undefined) || resolvedLevelSettings
          )
        : null
  }), [level.id, levelRules, puzzle?.settings, targetSteps, numDiggers, resolvedLevelSettings]);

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
  const [gameTime] = useState(0);
  const [attachedEntityId, setAttachedEntityId] = useState<string | null>(null);
  const [isMagicAnimating, setIsMagicAnimating] = useState(false);
  const [cinematicZoom, setCinematicZoom] = useState<{ scale: number; worldX: number; worldY: number; durationMs?: number } | null>(null);
  const [transformCinematic, setTransformCinematic] = useState<TransformCinematicState | null>(null);
  const [ninjaSurrenderOffer, setNinjaSurrenderOffer] = useState<(NinjaSurrenderOfferState & { spotId: string }) | null>(null);
  const [ninjaWalkOffs, setNinjaWalkOffs] = useState<NinjaWalkOffState[]>([]);
  const [ninjaPortalCutsceneStage, setNinjaPortalCutsceneStage] = useState<'idle' | 'awakening' | 'illuminating' | 'sucking' | 'flash'>('idle');
  const [riverRaftCutsceneStage, setRiverRaftCutsceneStage] = useState<RiverRaftBuildStage>('idle');
  const [waterfallRaftSailing, setWaterfallRaftSailing] = useState(false);
  const [waterfallRapidsActive, setWaterfallRapidsActive] = useState<boolean>(() => Boolean(levelRules.hasIntroRapids) && !savedState);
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
    () => (garden ? getNinjaGardenObstacleSegments(GARDEN_SCREENS) : []),
    [garden]
  );
  const ninjaMoonlightPoly = useMemo(
    () => (garden ? computeMoonlightPolygon(ninjaObstacleSegments, GARDEN_SCREENS) : []),
    [garden, ninjaObstacleSegments]
  );
  const ninjaBrazierPolys = useMemo(
    () => (garden ? computeBrazierLightPolygons(litBraziers, ninjaObstacleSegments, GARDEN_SCREENS) : []),
    [garden, litBraziers, ninjaObstacleSegments]
  );
  const ninjaSweepOrigin = tempPlayerPos || pathHistory[pathHistory.length - 1] || level.campPos;
  const ninjaSweepPoly = useMemo(
    () => (garden && ninjaSweepActive
      ? computeSweepLightPolygon(ninjaSweepOrigin, ninjaObstacleSegments, GARDEN_SCREENS)
      : null),
    [garden, ninjaSweepActive, ninjaSweepOrigin, ninjaObstacleSegments]
  );
  const dolphinStateRef = useRef('idle_surface');
  const dolphinYPosRef = useRef(22);
  useEffect(() => { dolphinStateRef.current = dolphinState; }, [dolphinState]);
  useEffect(() => { dolphinYPosRef.current = dolphinYPos; }, [dolphinYPos]);
  const dolphinAnimRef = useRef({ startTime: 0, startY: 22, targetY: 22, duration: 0, isDiving: false, attachPlayer: false });

  const airRef = useRef(air); airRef.current = air;
  const isTransformedRef = useRef(isTransformed); isTransformedRef.current = isTransformed;
  const hasUnlockedMermanRef = useRef(hasUnlockedMerman); hasUnlockedMermanRef.current = hasUnlockedMerman;
  const schoolsOfFishRef = useRef(schoolsOfFish); schoolsOfFishRef.current = schoolsOfFish;
  const puzzleEntitiesRef = useRef(puzzle?.puzzleEntities ?? []); puzzleEntitiesRef.current = puzzle?.puzzleEntities ?? [];
  const wildLightSourcesRef = useRef<Point2D[]>([]);
  const isDemoRef = useRef(isDemonstrating); isDemoRef.current = isDemonstrating;
  const isVicRef = useRef(isVictorious); isVicRef.current = isVictorious;
  const stateRefs = useRef<GameStateSnapshotRef>({
    pathHistory, envItemState, buriedEntities, litBraziers,
    exploredPolygons: [], exploredEntityIds: [], exploredBrazierIds: [],
    air, isTransformed, hasUnlockedMerman, hasDeepTreasure,
    inkFogEntities, dolphinState, dolphinYPos
  });

  function syncViewOwnedFields(state: GameState): GameState {
    const heroPos = pathHistory[pathHistory.length - 1] || { ...level.campPos, zone: 1 };
    const rules = getLevelRules(level.id);
    const viewModuleValues = {
      hasUnlockedMerman: hasUnlockedMermanRef.current,
      hasDeepTreasure,
      air: airRef.current,
      outOfAir: null,
      litBraziers,
      ninjaFoundIds: ninjaFoundRef.current,
      portalPlaced: ninjaPortalPlacedRef.current,
      portalOrientations: ninjaPortalOrientationsRef.current,
      ...(garden
        ? {
            adaptationMoves: ninjaAdaptRef.current,
            hidingSlots: ninjaSlotsRef.current,
            critters: ninjaCrittersRef.current
          }
        : {})
    };
    return {
      ...state,
      hero: { x: heroPos.x, y: heroPos.y, zone: heroPos.zone ?? 1, form: isTransformedRef.current ? 'merman' : 'human' },
      levelState: rules.initLevelState
        ? rules.initLevelState(state.puzzle, level, { ...state.levelState, ...viewModuleValues })
        : state.levelState
    };
  }

  function captureViewSnapshot(pathHistoryOverride?: PathHistoryPoint[]): GameHistoryEntry {
    return {
      pathHistory: [...(pathHistoryOverride ?? stateRefs.current.pathHistory)],
      envItemState: stateRefs.current.envItemState,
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
    };
  }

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

  useEffect(() => () => clearManagedTimeouts(), [clearManagedTimeouts]);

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
  const worldWidth = useIsotropic ? (puzzle?.geometry?.worldWidth || 100) : 100;
  const screensX = useIsotropic ? (worldWidth / 100) : (level.mechanics.screensX || 1);
  const screens = useIsotropic
    ? ((puzzle?.geometry?.worldHeight || CANONICAL_SCREEN_HEIGHT) / CANONICAL_SCREEN_HEIGHT)
    : (puzzle?.geometry?.screens || level.mechanics.screens || 1);
  const yScale = useIsotropic ? 1 : (level.mechanics.yScaleOverride ?? screens);
  const worldHeight = useIsotropic ? (puzzle?.geometry?.worldHeight || CANONICAL_SCREEN_HEIGHT) : (100 * yScale);
  const effectiveCampPos = puzzle?.geometry?.campPos || level.campPos;
  const chestConfig = useMemo(() => getCampChestConfig(level), [level]);

  const {
    exploredPolygons, setExploredPolygons, exploredEntityIds, setExploredEntityIds,
    exploredBrazierIds, setExploredBrazierIds, lastExploredSampleRef, exploredSampleAnchorsRef,
    needsExploredSeedFromSaveRef, activeTorchRadius, caveDarknessMode, effectiveLighting,
    obstacleSegments, obstaclePolygons, polyPoints, extraLightPolygons,
    visibleEntitiesSet, exploredPolygonPointsList, effectiveVisibleEntitiesSet,
    effectiveVisibleBraziersSet, effectiveVisibleCampItemsSet, debugSegments, wallSegments
  } = useLightingAndVisibility({
    level, puzzle, savedState, useIsotropic, debugMode, lightingSettings, sea, seaView,
    inventory, unlockedZones, defeated, campItems, screens, isTransformed, litBraziers,
    effectiveCampPos, tempPlayerPos, pathHistory, wildLightSources, deepCaveSettings, targetSteps, yScale
  });
  stateRefs.current.exploredPolygons = exploredPolygons;
  stateRefs.current.exploredEntityIds = exploredEntityIds;
  stateRefs.current.exploredBrazierIds = exploredBrazierIds;

  useEffect(() => {
    stateRefs.current = {
      pathHistory, envItemState, buriedEntities, litBraziers,
      exploredPolygons, exploredEntityIds, exploredBrazierIds,
      air, isTransformed, hasUnlockedMerman, hasDeepTreasure,
      inkFogEntities, dolphinState, dolphinYPos
    };
  }, [pathHistory, envItemState, buriedEntities, litBraziers, exploredPolygons, exploredEntityIds, exploredBrazierIds, air, isTransformed, hasUnlockedMerman, hasDeepTreasure, inkFogEntities, dolphinState, dolphinYPos]);

  usePuzzleLifecycle({
    level, levelRules, garden, puzzle, targetSteps, numDiggers, savedState, resolvedLevelSettings,
    dict, maxAir, defaultTransformed, defaultLitBraziers, pathHistory, unlockedZones,
    isDemonstrating, isAnimatingLoot, buriedEntities, animatingEntities, defeated, isTransformed,
    visibleEntitiesSet, load: gameEngine.load, resetNinjaTransientState,
    lastExploredSampleRef, exploredSampleAnchorsRef, needsExploredSeedFromSaveRef,
    airRef, isTransformedRef, hasUnlockedMermanRef, hasTransformedOnceRef, kelpCooldownsRef, activeDigTimers,
    setPuzzle, setGenerationFailed, setGenerationFailureHint, setPathHistory, setLitBraziers,
    setExploredPolygons, setExploredEntityIds, setExploredBrazierIds, setIsMidMultiWaypoint,
    setBuriedEntities, setAir, setIsTransformed, setHasUnlockedMerman, setHasDeepTreasure,
    setEnvItemState, setEnvItemCaughtPos, setDolphinState, setDolphinYPos, setLightingSettings,
    setDebugMode, setInkFogEntities, setSelectedItemTypes, setIsAnimatingLoot,
    setIsSwimmingToSurface, setIsRefillingAir, setFishReachCue, setTempPlayerPos,
    setAlertEntityId, setAttachedEntityId, setOutOfAirModal, setIsCampChestOpen,
    setWitchCameoPhase, setHeroEnteredShip, setRiverRaftCutsceneStage, setWaterfallRaftSailing,
    setWaterfallRapidsActive, setWaterfallOutcome, setDrowningFloatPos, setFishingCatch,
    setRustlingKelpId, setShipwreckChestClicks, setIsChestShaking, setAnimatingEntities,
    setNinjaHidingSlots, setNinjaFoundIds, setNinjaPortalPlaced, setNinjaPortalOrientations,
    setNinjaCritters, setNinjaAdaptationMoves
  });

  const mapRef = useRef<HTMLDivElement | null>(null);
  const innerMapRef = useRef<HTMLDivElement | null>(null);
  const zoomContainerRef = useRef<HTMLDivElement | null>(null);
  const demoRef = useRef(false);

  const { zoomState, isPanning, suppressNextClickRef, resetZoom, handleZoomPointerDown } = useViewportZoom({
    mapRef, zoomContainerRef, levelId: level.id, puzzle, isLevelEditor, isCutsceneActive
  });

  const {
    massLootBurstIdRef, triggerVictory, handleWaterfallRapidsComplete,
    triggerUnderwaterGoalVictory, triggerNinjaGardenPortalVictory,
    triggerRiverRaftVictory, launchStrongroomChestFinale, launchFlyingReward
  } = useVictoryCinematics({
    puzzle, sea, scheduleTimeout, onVictory, dispatch: gameEngine.dispatch,
    isVicRef, isTransformedRef, hasUnlockedMermanRef,
    setIsVictorious, setShowTrophy, setShowVictoryMsg, setWaterfallRapidsActive,
    setWitchCameoPhase, setIsAnimatingLoot, setCinematicZoom, setIsMagicAnimating,
    setTransformCinematic, setIsTransformed, setHasUnlockedMerman, setMoveDurationMs,
    setTempPlayerPos, setHeroEnteredShip, setNinjaLightningActive, setNinjaLightningIntensity,
    setNinjaPortalCutsceneStage, setLitBraziers, setRiverRaftCutsceneStage, setFlyingItem,
    setMassFlyingTreasures
  });

  /** The walls the hero walks around, for the engine's reachability selectors (cave breaches). */
  const walkGeometry: WalkGeometry = useMemo(() => ({
    segments: obstacleSegments, polygons: obstaclePolygons, worldWidth, worldHeight, yScale, isotropic: useIsotropic
  }), [obstacleSegments, obstaclePolygons, worldWidth, worldHeight, yScale, useIsotropic]);

  const {
    triggerAirLossBubbles, triggerWaterSplash, maybeTriggerWaterSplash,
    revertMermanOnSurface, handlePostActionAir, startDolphinDive, startDolphinReturn
  } = useSeaEnvironment({
    level, puzzle, sea, seaHull, seaView, maxAir, effectiveCampPos, dolphinState, schoolsOfFish,
    scheduleTimeout, scheduleEffectEnd, inventoryRef, liveDefeated, stateRefs,
    airRef, isTransformedRef, dolphinStateRef, dolphinYPosRef, dolphinAnimRef,
    schoolsOfFishRef, fishUidRef, fishCleanupTimersRef, puzzleEntitiesRef, wildLightSourcesRef,
    isDemoRef, isVicRef,
    setHeroBubbleBursts, setWaterSplashes, setAir, setIsTransformed, setIsMagicAnimating,
    setAlertEntityId, setOutOfAirModal, setAttachedEntityId, setIsAnimatingLoot,
    setDolphinState, setDolphinYPos, setPathHistory, setSchoolsOfFish, setWildLightSources, setRoamingBoats
  });

  const { navigateTo, walkWaypointsStepByStep } = useHeroMovement({
    level, puzzle, garden, seaView, pathHistory, useIsotropic, worldWidth, worldHeight, yScale,
    obstacleSegments, obstaclePolygons, inventoryRef, isTransformedRef, walkSessionRef,
    maybeTriggerWaterSplash, scheduleTimeout,
    setIsAnimatingLoot, setIsMultiWaypointWalk, setIsNinjaHeroWalking, setIsMidMultiWaypoint,
    setMoveDurationMs, setPathHistory
  });

  const {
    saveHistory, handleUndo, resetGameState, triggerInventoryFullAlert,
    triggerSqueezeFeedback, handleExportStateString, handleImportStateString, handleReplay
  } = useGamePersistence({
    level, levelRules, garden, puzzle, targetSteps, numDiggers, savedState, resolvedLevelSettings,
    resolvedNinjaGardenSettings, dict, gameMode, campaignNodeId, campaignDifficulty, onLoadState,
    onCampaignRestart, maxAir, defaultTransformed, defaultLitBraziers, effectiveCampPos, yScale,
    inventory, unlockedZones, defeated, campItems, historyStack, pathHistory, buriedEntities,
    litBraziers, exploredPolygons, exploredEntityIds, exploredBrazierIds, air, isTransformed,
    hasUnlockedMerman, hasDeepTreasure, envItemState, envItemCaughtPos, dolphinState, dolphinYPos,
    lightingSettings, debugMode, inkFogEntities, ninjaFoundIds, ninjaPortalPlaced,
    ninjaPortalOrientations, isVictorious, isDemonstrating, isAnimatingLoot, generationFailed,
    outOfAirModal, fishingCatch, checkpoint: gameEngine.checkpoint, undo: gameEngine.undo,
    load: gameEngine.load, getState: gameEngine.getState, captureViewSnapshot,
    clearManagedTimeouts, scheduleTimeout, clearAlertIfStill, resetNinjaTransientState,
    airRef, isTransformedRef, hasUnlockedMermanRef, hasTransformedOnceRef, kelpCooldownsRef,
    dolphinAnimRef, lastExploredSampleRef, exploredSampleAnchorsRef, needsExploredSeedFromSaveRef,
    massLootBurstIdRef, demoRef, ninjaFoundRef, ninjaPortalPlacedRef, ninjaPortalOrientationsRef, ninjaAdaptRef,
    setClickIndicator, setOutOfAirModal, setIsCampChestOpen, setWitchCameoPhase, setHeroEnteredShip,
    setRiverRaftCutsceneStage, setWaterfallRaftSailing, setWaterfallRapidsActive, setWaterfallOutcome,
    setDrowningFloatPos, setFishingCatch, setRustlingKelpId, setAlertEntityId, setAlertReason,
    setIsInventoryFullAlert, setFishReachCue, setBreakingRockIds, setCrackingRockIds,
    setBreakingRockSegment, setOpeningCrateIds, setBridgingChasmIds, setIsMagicAnimating,
    setPathHistory, setEnvItemState, setBuriedEntities, setLitBraziers, setExploredPolygons,
    setExploredEntityIds, setExploredBrazierIds, setAir, setIsTransformed, setHasUnlockedMerman,
    setHasDeepTreasure, setInkFogEntities, setDolphinState, setDolphinYPos, setNinjaAdaptationMoves,
    setNinjaHidingSlots, setNinjaFoundIds, setNinjaPortalPlaced, setNinjaPortalOrientations,
    setNinjaCritters, setSelectedItemTypes, setSelectedEntityId, setSelectedRockSegment,
    setFlyingItem, setTempPlayerPos, setIsVictorious, setShowTrophy, setShowVictoryMsg,
    setIsDemonstrating, setIsAnimatingLoot, setAnimatingEntities, setMassFlyingTreasures,
    setShipwreckChestClicks, setIsChestShaking, setIsSwimmingToSurface, setIsRefillingAir,
    setSchoolsOfFish, setRoamingBoats, setAttachedEntityId, setHeroBubbleBursts, setMoveDurationMs,
    setIsMenuOpen
  });

  const { handleShowSolution } = useSolutionDemo({
    level, levelRules, puzzle, sea, seaView, garden, chestConfig, effectiveCampPos,
    defaultTransformed, maxAir, useIsotropic, screens, worldWidth, worldHeight, yScale,
    obstaclePolygons, resolvedNinjaGardenSettings, isAnimatingLoot, resetGameState,
    scheduleTimeout, getShown: gameEngine.getShown, replaceShown: gameEngine.replace,
    launchStrongroomChestFinale, triggerVictory, triggerRiverRaftVictory,
    schoolsOfFishRef, airRef, hasUnlockedMermanRef, ninjaSlotsRef, massLootBurstIdRef, demoRef,
    setWaterfallRapidsActive, setIsDemonstrating, setIsMenuOpen, setPathHistory, setSchoolsOfFish,
    setFlyingItem, setMassFlyingTreasures, setIsCampChestOpen, setIsTransformed, setAir,
    setEnvItemState, setEnvItemCaughtPos, setSelectedItemTypes, setNinjaFoundIds,
    setNinjaAdaptationMoves, setNinjaPortalPlaced, setNinjaPortalOrientations,
    setBreakingRockSegment, setHasUnlockedMerman, setHasDeepTreasure, setSelectedEntityId,
    setSelectedRockSegment, setShipwreckChestClicks, setIsChestShaking
  });

  const {
    spookFishById, handleConfirmOutOfAir, handleResolveFishingCatch, handleFlushKelp,
    handleCatchRiverFish, handleCatchSchoolFish, handleBoatTrade, triggerAirPocketBlocked,
    handleStrongroomChestClick, handleSwimToSurface
  } = useSeaActions({
    level, puzzle, sea, seaHull, seaView, maxAir, fishingMode, targetSteps, useIsotropic,
    worldWidth, worldHeight, effectiveCampPos, defeated, pathHistory, envItemState,
    isVictorious, isDemonstrating, isAnimatingLoot, isCutsceneActive, isRefillingAir,
    alertEntityId, outOfAirModal, fishingCatch, shipwreckChestClicks, mapRef, innerMapRef,
    schoolsOfFishRef, fishUidRef, fishCleanupTimersRef, kelpCooldownsRef, drowningRafRef,
    dolphinStateRef, stateRefs, airRef, isTransformedRef, inventoryRef,
    prepare: gameEngine.prepare, commit: gameEngine.commit, present: gameEngine.present,
    dispatch: gameEngine.dispatch, scheduleTimeout, clearAlertIfStill, triggerInventoryFullAlert,
    resetGameState, saveHistory, navigateTo, walkWaypointsStepByStep, triggerAirLossBubbles,
    triggerWaterSplash, maybeTriggerWaterSplash, revertMermanOnSurface, handlePostActionAir,
    startDolphinReturn, launchStrongroomChestFinale,
    setSchoolsOfFish, setClickIndicator, setOutOfAirModal, setSelectedItemTypes,
    setSelectedEntityId, setSelectedRockSegment, setAttachedEntityId, setIsAnimatingLoot,
    setDrowningFloatPos, setPathHistory, setAlertEntityId, setIsRefillingAir, setFishingCatch,
    setRustlingKelpId, setAir, setEnvItemCaughtPos, setEnvItemState, setMoveDurationMs,
    setFishReachCue, setFlyingItem, setRoamingBoats, setShipwreckChestClicks,
    setIsChestShaking, setIsSwimmingToSurface
  });

  const {
    updateGardenAdaptationAt, handlePortalSectionClick, handleRotatePortalSection,
    handleRemovePortalSection, handleClosePortalInspect, isNinjaNightVision, memoizedNinjaGardenProps
  } = useNinjaGardenRuntime({
    level, puzzle, garden, resolvedNinjaGardenSettings, ninjaObstacleSegments,
    ninjaMoonlightPoly, ninjaBrazierPolys, ninjaSweepOrigin, ninjaSweepPoly, effectiveCampPos,
    defeated, pathHistory, litBraziers, selectedItemTypes, selectedEntityId, gameTime,
    moveDurationMs, isMidMultiWaypoint, isMultiWaypointWalk, isNinjaHeroWalking,
    isVictorious, isDemonstrating, isAnimatingLoot, isCutsceneActive,
    ninjaAdaptationMoves, ninjaHidingSlots, ninjaFoundIds, inspectedPortalSection,
    ninjaCritters, ninjaVanishGhosts, ninjaHideUntilMap, ninjaDecoyLogs, ninjaSurrenderOffer,
    ninjaWalkOffs, ninjaSpookedSpotId, ninjaSpookReason, ninjaSweepActive, ninjaSweepCoolingDown,
    ninjaLightningActive, ninjaLightningIntensity, ninjaPortalCutsceneStage, ninjaBellRippleAt,
    ninjaBellCoolingDown, ninjaDarkStepCue, ninjaEyeStyle,
    ninjaAdaptRef, ninjaSlotsRef, ninjaFoundRef, ninjaPortalPlacedRef, ninjaPortalOrientationsRef,
    ninjaCrittersRef, ninjaHideUntilRef, ninjaSweepActiveRef, ninjaScatterNonceRef,
    ninjaSpookNonceRef, ninjaWalkTargetRef, walkSessionRef, stateRefs, inventoryRef, liveDefeated,
    navigateTo, scheduleTimeout, saveHistory, triggerInventoryFullAlert,
    triggerNinjaGardenPortalVictory, dispatch: gameEngine.dispatch,
    setMoveDurationMs, setPathHistory, setIsMidMultiWaypoint, setIsMultiWaypointWalk,
    setIsNinjaHeroWalking, setLitBraziers, setNinjaAdaptationMoves, setNinjaHidingSlots,
    setNinjaFoundIds, setNinjaPortalPlaced, setNinjaPortalOrientations, setInspectedPortalSection,
    setPortalSputterIndices, setNinjaCritters, setNinjaVanishGhosts, setNinjaHideUntilMap,
    setNinjaDecoyLogs, setNinjaSurrenderOffer, setNinjaWalkOffs, setNinjaSpookedSpotId,
    setNinjaSpookReason, setNinjaSweepActive, setNinjaSweepCoolingDown, setNinjaLightningActive,
    setNinjaLightningIntensity, setNinjaBellRippleAt, setNinjaBellCoolingDown,
    setCinematicZoom, setFlyingItem, setSelectedItemTypes
  });

  const {
    campChestItems, handleStoreToCampChest, handleTakeFromCampChest, handleDropItemInWater,
    handleCampClick, handleOpenCampChest, handleCampItemClick, handleCellClick,
    toggleInventoryType, getCustomEntityMovement, handleLightBrazier
  } = useWorldNavigation({
    level, levelRules, puzzle, sea, seaHull, seaView, garden, chestConfig, maxAir, fishingMode,
    screens, screensX, useIsotropic, yScale, effectiveCampPos, walkGeometry, wallSegments,
    polyPoints, extraLightPolygons, exploredPolygonPointsList, caveDarknessMode, activeTorchRadius,
    visibleEntitiesSet, campItems, unlockedZones, defeated, pathHistory, selectedItemTypes,
    isCampChestOpen, isVictorious, isDemonstrating, isAnimatingLoot, isCutsceneActive,
    isRefillingAir, alertEntityId, outOfAirModal, fishingCatch, dolphinYPos, transformCinematic,
    witchCameoActive, inspectedPortalSection, ninjaBrazierPolys, ninjaSweepPoly,
    ninjaAdaptationMoves, resolvedNinjaGardenSettings, ninjaLightningActive, ninjaSurrenderOffer,
    inventoryRef, isTransformedRef, dolphinStateRef, dolphinAnimRef, schoolsOfFishRef, stateRefs,
    airRef, ninjaScatterNonceRef, prepare: gameEngine.prepare, commit: gameEngine.commit,
    dispatch: gameEngine.dispatch, navigateTo, walkWaypointsStepByStep, scheduleTimeout,
    clearAlertIfStill, saveHistory, triggerInventoryFullAlert, triggerSqueezeFeedback,
    triggerAirLossBubbles, maybeTriggerWaterSplash, revertMermanOnSurface, handlePostActionAir,
    startDolphinReturn, triggerAirPocketBlocked, spookFishById, updateGardenAdaptationAt,
    setSelectedItemTypes, setSelectedEntityId, setIsCampChestOpen, setAttachedEntityId,
    setMoveDurationMs, setIsAnimatingLoot, setPathHistory, setAir, setInspectedPortalSection,
    setClickIndicator, setNinjaDarkStepCue, setAlertEntityId, setAlertReason, setLitBraziers,
    setNinjaCritters
  });

  const { handleInteractStable } = useEntityInteraction({
    level, levelRules, puzzle, sea, seaView, garden, maxAir, useIsotropic, walkGeometry,
    pathHistory, defeated, buriedEntities, selectedItemTypes, selectedEntityId,
    selectedRockSegment, attachedEntityId, isVictorious, isDemonstrating, isAnimatingLoot,
    isCutsceneActive, isRefillingAir, alertEntityId, outOfAirModal, fishingCatch,
    ninjaBrazierPolys, ninjaSweepPoly, ninjaAdaptationMoves, resolvedNinjaGardenSettings,
    ninjaLightningActive, inventoryRef, isTransformedRef, hasUnlockedMermanRef,
    hasTransformedOnceRef, airRef, dolphinStateRef, dolphinYPosRef, wildLightSourcesRef,
    ninjaPortalPlacedRef, ninjaPortalOrientationsRef, stateRefs,
    prepare: gameEngine.prepare, commit: gameEngine.commit, present: gameEngine.present,
    captureViewSnapshot, getCustomEntityMovement, navigateTo, walkWaypointsStepByStep,
    scheduleTimeout, clearAlertIfStill, saveHistory, triggerInventoryFullAlert,
    triggerSqueezeFeedback, triggerAirPocketBlocked, triggerAirLossBubbles,
    maybeTriggerWaterSplash, handlePostActionAir, startDolphinDive, startDolphinReturn,
    updateGardenAdaptationAt, triggerVictory, triggerUnderwaterGoalVictory,
    triggerNinjaGardenPortalVictory, triggerRiverRaftVictory, launchFlyingReward,
    setAttachedEntityId, setSelectedEntityId, setSelectedItemTypes, setSelectedRockSegment,
    setAlertReason, setAlertEntityId, setIsAnimatingLoot, setTempPlayerPos, setClickIndicator,
    setInspectedPortalSection, setBuriedEntities, setOpeningCrateIds, setAnimatingEntities,
    setMassFlyingTreasures, setIsMagicAnimating, setMoveDurationMs, setCinematicZoom,
    setTransformCinematic, setIsTransformed, setHasUnlockedMerman, setAir, setHasDeepTreasure,
    setBreakingRockSegment, setFlyingItem, setCrackingRockIds, setBreakingRockIds,
    setBridgingChasmIds, setWaterfallOutcome, setWaterfallRaftSailing, setPathHistory,
    setInkFogEntities
  });

  return (
    <GameWorldShell
      level={level}
      levelRules={levelRules}
      sea={sea}
      seaHull={seaHull}
      seaView={seaView}
      garden={garden}
      chestConfig={chestConfig}
      puzzle={puzzle}
      generationFailed={generationFailed}
      generationFailureHint={generationFailureHint}
      dict={dict}
      lang={lang}
      setLang={setLang}
      targetSteps={targetSteps}
      numDiggers={numDiggers}
      resolvedLevelSettings={resolvedLevelSettings}
      activeGameSettings={activeGameSettings}
      menuSettings={menuSettings}
      setMenuSettings={setMenuSettings}
      isMenuOpen={isMenuOpen}
      setIsMenuOpen={setIsMenuOpen}
      menuView={menuView}
      setMenuView={setMenuView}
      gameMode={gameMode}
      campaignDifficulty={campaignDifficulty}
      campaignBanner={campaignBanner}
      onDismissCampaignBanner={onDismissCampaignBanner}
      saveVersionWarning={saveVersionWarning}
      onDismissSaveVersionWarning={onDismissSaveVersionWarning}
      victoryActions={victoryActions}
      onGenerateNew={onGenerateNew}
      onReturnToMap={onReturnToMap}
      onReturnToMainMenu={onReturnToMainMenu}
      isLevelEditor={isLevelEditor}
      editorScrollY={editorScrollY}
      setEditorScrollY={setEditorScrollY}
      editorNodes={editorNodes}
      setEditorNodes={setEditorNodes}
      mapRef={mapRef}
      innerMapRef={innerMapRef}
      zoomContainerRef={zoomContainerRef}
      zoomState={zoomState}
      isPanning={isPanning}
      suppressNextClickRef={suppressNextClickRef}
      resetZoom={resetZoom}
      handleZoomPointerDown={handleZoomPointerDown}
      cinematicZoom={cinematicZoom}
      useIsotropic={useIsotropic}
      worldWidth={worldWidth}
      worldHeight={worldHeight}
      screens={screens}
      screensX={screensX}
      pathHistory={pathHistory}
      tempPlayerPos={tempPlayerPos}
      drowningFloatPos={drowningFloatPos}
      attachedEntityId={attachedEntityId}
      dolphinYPos={dolphinYPos}
      moveDurationMs={moveDurationMs}
      isMidMultiWaypoint={isMidMultiWaypoint}
      isMultiWaypointWalk={isMultiWaypointWalk}
      heroEnteredShip={heroEnteredShip}
      alertEntityId={alertEntityId}
      alertReason={alertReason}
      isInventoryFullAlert={isInventoryFullAlert}
      isTransformed={isTransformed}
      hasUnlockedMerman={hasUnlockedMerman}
      hasDeepTreasure={hasDeepTreasure}
      unlockedZones={unlockedZones}
      defeated={defeated}
      inventory={inventory}
      selectedItemTypes={selectedItemTypes}
      selectedEntityId={selectedEntityId}
      selectedRockSegment={selectedRockSegment}
      historyStack={historyStack}
      campItems={campItems}
      campChestItems={campChestItems}
      isCampChestOpen={isCampChestOpen}
      setIsCampChestOpen={setIsCampChestOpen}
      air={air}
      debugMode={debugMode}
      setDebugMode={setDebugMode}
      lightingSettings={lightingSettings}
      setLightingSettings={setLightingSettings}
      effectiveLighting={effectiveLighting}
      polyPoints={polyPoints}
      extraLightPolygons={extraLightPolygons}
      exploredPolygons={exploredPolygons}
      caveDarknessMode={caveDarknessMode}
      litBraziers={litBraziers}
      effectiveVisibleBraziersSet={effectiveVisibleBraziersSet}
      effectiveVisibleCampItemsSet={effectiveVisibleCampItemsSet}
      effectiveVisibleEntitiesSet={effectiveVisibleEntitiesSet}
      debugSegments={debugSegments}
      wallSegments={wallSegments}
      gameTime={gameTime}
      clickIndicator={clickIndicator}
      heroBubbleBursts={heroBubbleBursts}
      waterSplashes={waterSplashes}
      envItemState={envItemState}
      envItemCaughtPos={envItemCaughtPos}
      schoolsOfFish={schoolsOfFish}
      roamingBoats={roamingBoats}
      witchCameoActive={witchCameoActive}
      witchCameoPhase={witchCameoPhase}
      transformCinematic={transformCinematic}
      flyingItem={flyingItem}
      massFlyingTreasures={massFlyingTreasures}
      animatingEntities={animatingEntities}
      buriedEntities={buriedEntities}
      inkFogEntities={inkFogEntities}
      breakingRockIds={breakingRockIds}
      crackingRockIds={crackingRockIds}
      breakingRockSegment={breakingRockSegment}
      openingCrateIds={openingCrateIds}
      bridgingChasmIds={bridgingChasmIds}
      wildLightSources={wildLightSources}
      fishReachCue={fishReachCue}
      isMagicAnimating={isMagicAnimating}
      isAnimatingLoot={isAnimatingLoot}
      isDemonstrating={isDemonstrating}
      isVictorious={isVictorious}
      isSwimmingToSurface={isSwimmingToSurface}
      isRefillingAir={isRefillingAir}
      showTrophy={showTrophy}
      showVictoryMsg={showVictoryMsg}
      rustlingKelpId={rustlingKelpId}
      shipwreckChestClicks={shipwreckChestClicks}
      isChestShaking={isChestShaking}
      memoizedNinjaGardenProps={memoizedNinjaGardenProps}
      ninjaPortalPlaced={ninjaPortalPlaced}
      ninjaPortalOrientations={ninjaPortalOrientations}
      inspectedPortalSection={inspectedPortalSection}
      portalSputterIndices={portalSputterIndices}
      ninjaPortalCutsceneStage={ninjaPortalCutsceneStage}
      isNinjaNightVision={isNinjaNightVision}
      ninjaEyeStyle={ninjaEyeStyle}
      handleToggleNinjaEyeStyle={handleToggleNinjaEyeStyle}
      riverRaftCutsceneStage={riverRaftCutsceneStage}
      waterfallRaftSailing={waterfallRaftSailing}
      waterfallRapidsActive={waterfallRapidsActive}
      waterfallOutcome={waterfallOutcome}
      fishingCatch={fishingCatch}
      outOfAirModal={outOfAirModal}
      handleReplay={handleReplay}
      handleShowSolution={handleShowSolution}
      handleExportStateString={handleExportStateString}
      handleImportStateString={handleImportStateString}
      handleSwimToSurface={handleSwimToSurface}
      handleDropItemInWater={handleDropItemInWater}
      handleLightBrazier={handleLightBrazier}
      handleCatchRiverFish={handleCatchRiverFish}
      handleCatchSchoolFish={handleCatchSchoolFish}
      handleBoatTrade={handleBoatTrade}
      handleCampItemClick={handleCampItemClick}
      handleCampClick={handleCampClick}
      handleOpenCampChest={handleOpenCampChest}
      handleStoreToCampChest={handleStoreToCampChest}
      handleTakeFromCampChest={handleTakeFromCampChest}
      handleFlushKelp={handleFlushKelp}
      handleStrongroomChestClick={handleStrongroomChestClick}
      getCustomEntityMovement={getCustomEntityMovement}
      handleInteractStable={handleInteractStable}
      handlePortalSectionClick={handlePortalSectionClick}
      handleRotatePortalSection={handleRotatePortalSection}
      handleRemovePortalSection={handleRemovePortalSection}
      handleClosePortalInspect={handleClosePortalInspect}
      handleCellClick={handleCellClick}
      handleWaterfallRapidsComplete={handleWaterfallRapidsComplete}
      handleResolveFishingCatch={handleResolveFishingCatch}
      handleConfirmOutOfAir={handleConfirmOutOfAir}
      toggleInventoryType={toggleInventoryType}
      handleUndo={handleUndo}
      triggerInventoryFullAlert={triggerInventoryFullAlert}
    />
  );
}

export default GameInstance;
