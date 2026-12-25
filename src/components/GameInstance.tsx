import React, { useState, useEffect, useReducer, useRef, useMemo, useCallback } from 'react';
import {
  CANONICAL_SCREEN_HEIGHT,
  UNDERWATER_FISHING_MODE
} from '../constants.ts';
import STRINGS from '../strings.ts';
import {
  carriedTo,
  findEngineEvent,
  getLevelRules,
  type Action,
  type StepResult,
  type WalkGeometry
} from '../engine/index.ts';
import { useGameEngine } from './useGameEngine.ts';
import { CLOCK_TICK_MS, useGameClock } from './game/useGameClock.ts';
import type { WorldStageHandle } from './game/worldStage.ts';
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
import type { WalkEase } from '../logic/walkPace.ts';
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
  GARDEN_BRAZIERS,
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
import {
  adaptationMovesOf,
  crittersOf,
  gongOf,
  hideUntilOf,
  hidingSlotsOf,
  lightningIntensityAt,
  lightningOf,
  sweepOf
} from '../levels/ninja_garden/time.ts';
import { fishSchoolOf } from '../levels/sea_shared/fish.ts';
import { airOf, strongroomClicksOf } from '../levels/sea_shared/rules.ts';
import {
  DOLPHIN_SURFACE_Y,
  boatsOf,
  dolphinDepthAt,
  dolphinOf,
  savedDolphinName,
  type BoatState
} from '../levels/sea_shared/time.ts';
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
  exploredPolygons: string[];
  exploredEntityIds: string[];
  exploredBrazierIds: string[];
  inkFogEntities: Set<string>;
}

/** Beats of the clock while something glides across the screen (the dolphin) or flickers (lightning). */
const DOLPHIN_TICK_MS = 40;
const LIGHTNING_TICK_MS = 16;

const NO_CRITTERS: NinjaCritterState[] = [];
const NO_SLOTS: Record<string, string> = {};
const NO_TIMES: Record<string, number> = {};
const NO_ITEMS: string[] = [];
const START_ZONES: number[] = [1];
const NO_CAMP_ITEMS: CampItemState[] = [];
const NO_FISH: SchoolFishState[] = [];
const NO_PLACED: Record<number, string> = {};
const NO_ORIENTATIONS: Record<number, PortalStoneOrientation> = {};
const ALL_GARDEN_LANTERNS: string[] = GARDEN_BRAZIERS.map(b => b.id);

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
      savedState?.puzzle ? restoreSavedGame(level, savedState.puzzle as PuzzleData, savedState) : { state: null },
    observe: () => observeHero(),
    captureView: () => captureViewSnapshot()
  });
  const inventory = gameEngine.state?.inventory ?? NO_ITEMS;
  const unlockedZones = gameEngine.state?.unlockedZones ?? START_ZONES;
  const defeated = gameEngine.state?.defeated ?? NO_ITEMS;
  const campItems = gameEngine.state?.campItems ?? NO_CAMP_ITEMS;
  const historyStack = gameEngine.history;
  /** The shown backpack / defeated set right now (for handlers that run between renders). */
  // Both must keep their identity between renders: the view hooks list them as effect dependencies, so a new object
  // per render would restart those effects every time.
  const { getShown, getClockMs } = gameEngine;
  const inventoryRef = useMemo(() => ({ get current(): string[] { return getShown()?.inventory ?? NO_ITEMS; } }), [getShown]);
  const liveDefeated = useCallback((): string[] => getShown()?.defeated ?? NO_ITEMS, [getShown]);
  /** The Moon Gate's finale lights every lantern of the garden (only on screen). */
  const [isGardenAglow, setIsGardenAglow] = useState(false);
  const litBraziers = isGardenAglow
    ? ALL_GARDEN_LANTERNS
    : (gameEngine.state?.levelState.litBraziers as string[] | undefined) ??
      savedState?.litBraziers ??
      (defaultLitBraziers as string[]);
  const [chosenItemTypes, setSelectedItemTypes] = useState<string[]>([]);
  // An item that left the backpack is no longer selected, whoever took it: the player could not unselect it, and
  // the engine refuses every tap that offers it.
  const selectedItemTypes = useMemo(() => chosenItemTypes.filter(id => inventory.includes(id)), [chosenItemTypes, inventory]);
  const [pathHistory, setPathHistory] = useState<PathHistoryPoint[]>(() => savedState?.pathHistory || [{ ...level.campPos, zone: 1 }]);
  /** The air gauge. The engine's air (`airOf`) changes at once; the gauge follows when the swim is over. */
  const [air, setAir] = useState<number>(() =>
    level.mechanics.hasAir && gameEngine.state ? airOf(gameEngine.state, level) : maxAir
  );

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
  /** Fish as drawn: the engine's, on the screen's clock (theirs is the game's). During the demo only its own prop. */
  const [demoFish, setDemoFish] = useState<SchoolFishState | null>(null);
  const drawnFishRef = useRef(new WeakMap<SchoolFishState, SchoolFishState>());
  const swimmingFish = gameEngine.state ? fishSchoolOf(gameEngine.state)?.active : undefined;
  const schoolsOfFish = useMemo<SchoolFishState[]>(() => {
    if (isDemonstrating) return demoFish ? [demoFish] : NO_FISH;
    return (swimmingFish ?? NO_FISH).map(fish => {
      let drawn = drawnFishRef.current.get(fish);
      if (!drawn) {
        const toScreenClock = Date.now() - getClockMs();
        drawn = {
          ...fish,
          spawnTime: (fish.spawnTime ?? 0) + toScreenClock,
          ...(fish.spookedAt === undefined ? {} : { spookedAt: fish.spookedAt + toScreenClock })
        };
        drawnFishRef.current.set(fish, drawn);
      }
      return drawn;
    });
  }, [isDemonstrating, demoFish, swimmingFish, getClockMs]);
  const [wildLightSources, setWildLightSources] = useState<Point2D[]>([]);
  const [massFlyingTreasures, setMassFlyingTreasures] = useState<FlyingItemState[]>([]);
  const [clickIndicator, setClickIndicator] = useState<ClickIndicatorState | null>(null);
  const [fishReachCue, setFishReachCue] = useState<FishReachCueState | null>(null);
  const [heroBubbleBursts, setHeroBubbleBursts] = useState<HeroBubbleBurst[]>([]);
  const [waterSplashes, setWaterSplashes] = useState<WaterSplashState[]>([]);
  const [moveDurationMs, setMoveDurationMs] = useState(300);
  const [isMidMultiWaypoint, setIsMidMultiWaypoint] = useState(false);
  const [isMultiWaypointWalk, setIsMultiWaypointWalk] = useState(false);
  const [walkStep, setWalkStep] = useState<(WalkEase & { to: Point2D }) | null>(null);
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

  const [animatingEntities, setAnimatingEntities] = useState<string[]>([]);
  const [buriedEntities, setBuriedEntities] = useState<string[]>(() => savedState?.buriedEntities || []);
  /** The hero's form as drawn. The engine's (`hero.form`) changes at once; the sprite follows in the cutscene. */
  const [isTransformed, setIsTransformed] = useState(() =>
    gameEngine.state ? gameEngine.state.hero.form === 'merman' : defaultTransformed
  );
  const hasUnlockedMerman = Boolean(gameEngine.state?.levelState.hasUnlockedMerman);
  const hasDeepTreasure = Boolean(gameEngine.state?.levelState.hasDeepTreasure);
  const [isRefillingAir, setIsRefillingAir] = useState(false);
  const [isSwimmingToSurface, setIsSwimmingToSurface] = useState(false);
  const [inkFogEntities, setInkFogEntities] = useState<Set<string>>(() => new Set(savedState?.inkFogEntities || []));
  const boatAgesRef = useRef(new WeakMap<BoatState, number>());
  const sailingBoats = gameEngine.state ? boatsOf(gameEngine.state)?.active : undefined;
  const roamingBoats = useMemo<RoamingBoatState[]>(
    () =>
      (sailingBoats ?? []).map(boat => {
        const ages = boatAgesRef.current;
        if (!ages.has(boat)) ages.set(boat, Math.max(0, getClockMs() - boat.spawnedAtMs));
        return {
          id: boat.id,
          isRight: boat.isRight,
          lane: boat.isRight ? 'near' : 'far',
          reqItem: boat.reqItem,
          offeredItem: boat.offeredItem,
          ageMs: ages.get(boat)
        };
      }),
    [sailingBoats, getClockMs]
  );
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
  const drowningRafRef = useRef<number>(0);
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

  const dolphin = gameEngine.state ? dolphinOf(gameEngine.state) : null;
  const dolphinState = savedDolphinName(dolphin);
  const dolphinYPos = dolphin ? dolphinDepthAt(dolphin, getClockMs()) : DOLPHIN_SURFACE_Y;
  const [breakingRockIds, setBreakingRockIds] = useState<Record<string, boolean>>({});
  const [crackingRockIds, setCrackingRockIds] = useState<Record<string, boolean>>({});
  const [breakingRockSegment, setBreakingRockSegment] = useState<Record<string, number | null>>({});
  const [openingCrateIds, setOpeningCrateIds] = useState<Record<string, boolean>>({});
  const [bridgingChasmIds, setBridgingChasmIds] = useState<Record<string, boolean>>({});
  const shipwreckChestClicks = gameEngine.state ? strongroomClicksOf(gameEngine.state) : 0;
  const [isChestShaking, setIsChestShaking] = useState(false);
  // The garden's living state: the engine moves it on with the clock, the View only draws it.
  const gardenState = garden ? gameEngine.state : null;
  const ninjaHidingSlots = gardenState ? hidingSlotsOf(gardenState) : NO_SLOTS;
  const ninjaCritters = gardenState ? crittersOf(gardenState) : NO_CRITTERS;
  const ninjaHideUntilMap = gardenState ? hideUntilOf(gardenState) : NO_TIMES;
  const ninjaSweepActive = Boolean(gardenState && sweepOf(gardenState).activeUntilMs !== null);
  const gong = gardenState && gongOf(gardenState);
  const ninjaBellRippleAt = garden && gong && gong.rippleUntilMs !== null ? gong.rippleUntilMs - garden.gongRippleMs : null;
  const ninjaBellCoolingDown = Boolean(gong && gong.cooldownUntilMs !== null);
  const lightning = gardenState && lightningOf(gardenState);
  // The Moon Gate's finale has its own light.
  const ninjaLightningActive = ninjaPortalCutsceneStage === 'idle' && Boolean(lightning && lightning.activeUntilMs !== null);
  const ninjaLightningIntensity = ninjaLightningActive && lightning ? lightningIntensityAt(lightning, getClockMs()) : 0;
  const ninjaFoundIds = (gardenState?.levelState.ninjaFoundIds as string[] | undefined) ?? NO_ITEMS;
  const ninjaPortalPlaced = (gardenState?.levelState.portalPlaced as Record<number, string> | undefined) ?? NO_PLACED;
  const ninjaPortalOrientations =
    (gardenState?.levelState.portalOrientations as Record<number, PortalStoneOrientation> | undefined) ?? NO_ORIENTATIONS;
  const [inspectedPortalSection, setInspectedPortalSection] = useState<number | null>(null);
  const [portalSputterIndices, setPortalSputterIndices] = useState<number[]>([]);
  const [ninjaVanishGhosts, setNinjaVanishGhosts] = useState<NinjaVanishGhost[]>([]);
  const [ninjaDecoyLogs, setNinjaDecoyLogs] = useState<Array<{ id: string; x: number; y: number }>>([]);
  const [ninjaSpookedSpotId, setNinjaSpookedSpotId] = useState<string | null>(null);
  const [ninjaSpookReason, setNinjaSpookReason] = useState<'bright' | 'adapting' | 'hidden' | null>(null);
  const [ninjaDarkStepCue, setNinjaDarkStepCue] = useState<{ x: number; y: number; id: number } | null>(null);
  const [ninjaEyeStyle, setNinjaEyeStyle] = useState<EyeStyleId>(() => readSavedNinjaEyeStyle());
  const handleToggleNinjaEyeStyle = useCallback(() => {
    setNinjaEyeStyle((prev) => {
      const next = toggleNinjaEyeStyle(prev);
      writeSavedNinjaEyeStyle(next);
      return next;
    });
  }, []);
  const ninjaSpookNonceRef = useRef(0);
  const resolvedNinjaGardenSettings = useMemo(
    () => resolveNinjaGardenSettings(targetSteps, puzzle?.settings as Record<string, any> | undefined),
    [targetSteps, puzzle?.settings]
  );
  // "Show Solution" lets the audience see in the dark at once.
  const ninjaAdaptationMoves = !gardenState
    ? 0
    : isDemonstrating ? resolvedNinjaGardenSettings.adaptMoves : adaptationMovesOf(gardenState);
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
  const isTransformedRef = useRef(isTransformed); isTransformedRef.current = isTransformed;
  const schoolsOfFishRef = useRef(schoolsOfFish); schoolsOfFishRef.current = schoolsOfFish;
  const puzzleEntitiesRef = useRef(puzzle?.puzzleEntities ?? []); puzzleEntitiesRef.current = puzzle?.puzzleEntities ?? [];
  const wildLightSourcesRef = useRef<Point2D[]>([]);
  const isVicRef = useRef(isVictorious); isVicRef.current = isVictorious;
  const stateRefs = useRef<GameStateSnapshotRef>({
    pathHistory, envItemState, buriedEntities,
    exploredPolygons: [], exploredEntityIds: [], exploredBrazierIds: [],
    inkFogEntities
  });

  /** All the engine ever hears from the View besides the player's actions: where the walk it animates has got to. */
  function observeHero(): Action[] {
    const heroPos = pathHistory[pathHistory.length - 1] || { ...level.campPos, zone: 1 };
    const seen: Action[] = [{ type: 'heroAt', x: heroPos.x, y: heroPos.y, zone: heroPos.zone ?? 1 }];
    if (garden) {
      seen.push({
        type: 'heroPace',
        walking: isNinjaHeroWalking || isAnimatingLoot,
        offerPending: Boolean(ninjaSurrenderOffer)
      });
    }
    return seen;
  }

  function captureViewSnapshot(pathHistoryOverride?: PathHistoryPoint[]): GameHistoryEntry {
    return {
      pathHistory: [...(pathHistoryOverride ?? stateRefs.current.pathHistory)],
      envItemState: stateRefs.current.envItemState,
      buriedEntities: [...stateRefs.current.buriedEntities],
      exploredPolygons: [...stateRefs.current.exploredPolygons],
      exploredEntityIds: [...stateRefs.current.exploredEntityIds],
      exploredBrazierIds: [...stateRefs.current.exploredBrazierIds],
      inkFogEntities: new Set(stateRefs.current.inkFogEntities)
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

  const stageRef = useRef<WorldStageHandle | null>(null);
  const demoRef = useRef(false);
  const clearManagedTimeouts = useCallback(() => {
    managedTimeoutsRef.current.forEach(clearTimeout);
    managedTimeoutsRef.current.clear();
    Object.values(activeDigTimers.current).forEach(clearTimeout);
    activeDigTimers.current = {};
    if (drowningRafRef.current) {
      cancelAnimationFrame(drowningRafRef.current);
      drowningRafRef.current = 0;
    }
    walkSessionRef.current += 1;
    stageRef.current?.stop();
    ninjaWalkTargetRef.current = null;
    setIsMidMultiWaypoint(false);
    setIsNinjaHeroWalking(false);
  }, []);

  useEffect(() => () => clearManagedTimeouts(), [clearManagedTimeouts]);

  const resetNinjaTransientState = useCallback(() => {
    setInspectedPortalSection(null);
    setPortalSputterIndices([]);
    setNinjaPortalCutsceneStage('idle');
    setIsGardenAglow(false);
    setNinjaVanishGhosts([]);
    setNinjaDecoyLogs([]);
    setNinjaSurrenderOffer(null);
    setNinjaWalkOffs([]);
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
    effectiveCampPos, tempPlayerPos, pathHistory, wildLightSources, deepCaveSettings, targetSteps, yScale, moveDurationMs
  });
  stateRefs.current.exploredPolygons = exploredPolygons;
  stateRefs.current.exploredEntityIds = exploredEntityIds;
  stateRefs.current.exploredBrazierIds = exploredBrazierIds;

  useEffect(() => {
    stateRefs.current = {
      pathHistory, envItemState, buriedEntities,
      exploredPolygons, exploredEntityIds, exploredBrazierIds, inkFogEntities
    };
  }, [pathHistory, envItemState, buriedEntities, exploredPolygons, exploredEntityIds, exploredBrazierIds, inkFogEntities]);

  usePuzzleLifecycle({
    level, levelRules, garden, puzzle, targetSteps, numDiggers, savedState, resolvedLevelSettings,
    dict, maxAir, defaultTransformed, pathHistory, unlockedZones,
    isDemonstrating, isAnimatingLoot, buriedEntities, animatingEntities, defeated, isTransformed,
    visibleEntitiesSet, load: gameEngine.load, resetNinjaTransientState,
    lastExploredSampleRef, exploredSampleAnchorsRef, needsExploredSeedFromSaveRef,
    isTransformedRef, activeDigTimers,
    setPuzzle, setGenerationFailed, setGenerationFailureHint, setPathHistory,
    setExploredPolygons, setExploredEntityIds, setExploredBrazierIds, setIsMidMultiWaypoint,
    setBuriedEntities, setAir, setIsTransformed,
    setEnvItemState, setEnvItemCaughtPos, setLightingSettings,
    setDebugMode, setInkFogEntities, setSelectedItemTypes, setIsAnimatingLoot,
    setIsSwimmingToSurface, setIsRefillingAir, setFishReachCue, setTempPlayerPos,
    setAlertEntityId, setAttachedEntityId, setOutOfAirModal, setIsCampChestOpen,
    setWitchCameoPhase, setHeroEnteredShip, setRiverRaftCutsceneStage, setWaterfallRaftSailing,
    setWaterfallRapidsActive, setWaterfallOutcome, setDrowningFloatPos, setFishingCatch,
    setRustlingKelpId, setIsChestShaking, setAnimatingEntities
  });

  const mapRef = useRef<HTMLDivElement | null>(null);
  const innerMapRef = useRef<HTMLDivElement | null>(null);
  const zoomContainerRef = useRef<HTMLDivElement | null>(null);

  const { zoomState, isPanning, suppressNextClickRef, resetZoom, handleZoomPointerDown } = useViewportZoom({
    mapRef, zoomContainerRef, levelId: level.id, puzzle, isLevelEditor, isCutsceneActive
  });

  const {
    massLootBurstIdRef, triggerVictory, handleWaterfallRapidsComplete,
    triggerUnderwaterGoalVictory, triggerNinjaGardenPortalVictory,
    triggerRiverRaftVictory, launchStrongroomChestFinale, launchFlyingReward
  } = useVictoryCinematics({
    puzzle, sea, scheduleTimeout, onVictory, dispatch: gameEngine.dispatch,
    isVicRef, isTransformedRef, setIsGardenAglow,
    setIsVictorious, setShowTrophy, setShowVictoryMsg, setWaterfallRapidsActive,
    setWitchCameoPhase, setIsAnimatingLoot, setCinematicZoom, setIsMagicAnimating,
    setTransformCinematic, setIsTransformed, setMoveDurationMs,
    setTempPlayerPos, setHeroEnteredShip, setNinjaPortalCutsceneStage, setRiverRaftCutsceneStage, setFlyingItem,
    setMassFlyingTreasures
  });

  /** The walls the hero walks around, for the engine's reachability selectors (cave breaches). */
  const walkGeometry: WalkGeometry = useMemo(() => ({
    segments: obstacleSegments, polygons: obstaclePolygons, worldWidth, worldHeight, yScale, isotropic: useIsotropic
  }), [obstacleSegments, obstaclePolygons, worldWidth, worldHeight, yScale, useIsotropic]);

  const {
    triggerAirLossBubbles, triggerWaterSplash, maybeTriggerWaterSplash,
    settleAir, rideDolphin, sendDolphinUp, onSeaTick
  } = useSeaEnvironment({
    level, sea, seaHull, seaView, schoolsOfFish, scheduleTimeout, scheduleEffectEnd,
    getEngineState: gameEngine.getState, dispatch: gameEngine.dispatch, isTransformedRef,
    schoolsOfFishRef, puzzleEntitiesRef, wildLightSourcesRef,
    setHeroBubbleBursts, setWaterSplashes, setAir, setIsTransformed, setIsMagicAnimating,
    setAlertEntityId, setOutOfAirModal, setAttachedEntityId, setIsAnimatingLoot,
    setPathHistory, setWildLightSources
  });

  /** What the clock or a level's own action brought about by itself: the hero was carried somewhere, or it is won. */
  const playOutcome = (result: StepResult) => {
    const to = carriedTo(result);
    if (to) setPathHistory([{ ...to, depth: 3 }]);
    const victory = findEngineEvent(result, 'Victory');
    if (victory) triggerVictory(victory.outcome);
  };
  const [, repaint] = useReducer((n: number) => n + 1, 0);
  const isDolphinMoving = dolphin?.phase === 'diving' || dolphin?.phase === 'rising';
  useGameClock({
    // The sea waits while the solution is shown (its boats and dolphin are not part of the show).
    running: Boolean(levelRules.tick && puzzle) && !(sea && isDemonstrating),
    periodMs: ninjaLightningActive ? LIGHTNING_TICK_MS : isDolphinMoving ? DOLPHIN_TICK_MS : CLOCK_TICK_MS,
    tick: gameEngine.tick,
    onTick: (result: StepResult) => {
      if (sea) onSeaTick(result);
      playOutcome(result);
      // Their looks change with the clock alone.
      if (isDolphinMoving || ninjaLightningActive) repaint();
    }
  });

  const { navigateTo, walkWaypointsStepByStep } = useHeroMovement({
    level, puzzle, garden, seaView, pathHistory, useIsotropic, worldWidth, worldHeight, yScale,
    obstacleSegments, obstaclePolygons, inventoryRef, isTransformedRef, walkSessionRef, stageRef,
    maybeTriggerWaterSplash, scheduleTimeout,
    setIsAnimatingLoot, setIsMultiWaypointWalk, setIsNinjaHeroWalking, setIsMidMultiWaypoint,
    setMoveDurationMs, setWalkStep, setPathHistory
  });

  const {
    saveHistory, handleUndo, resetGameState, triggerInventoryFullAlert,
    triggerSqueezeFeedback, handleExportStateString, handleImportStateString, handleReplay
  } = useGamePersistence({
    level, levelRules, garden, puzzle, targetSteps, numDiggers, savedState, resolvedLevelSettings,
    dict, gameMode, campaignNodeId, campaignDifficulty, onLoadState,
    onCampaignRestart, maxAir, defaultTransformed, defaultLitBraziers, effectiveCampPos, yScale,
    inventory, unlockedZones, defeated, campItems, historyStack, pathHistory, buriedEntities,
    litBraziers, exploredPolygons, exploredEntityIds, exploredBrazierIds, air, isTransformed,
    hasUnlockedMerman, hasDeepTreasure, envItemState, envItemCaughtPos, dolphinState,
    lightingSettings, debugMode, inkFogEntities, ninjaFoundIds, ninjaPortalPlaced,
    ninjaPortalOrientations, isVictorious, isDemonstrating, isAnimatingLoot, generationFailed,
    outOfAirModal, fishingCatch, checkpoint: gameEngine.checkpoint, undo: gameEngine.undo,
    load: gameEngine.load, getState: gameEngine.getState, captureViewSnapshot,
    clearManagedTimeouts, scheduleTimeout, clearAlertIfStill, resetNinjaTransientState,
    isTransformedRef,
    lastExploredSampleRef, exploredSampleAnchorsRef, needsExploredSeedFromSaveRef,
    massLootBurstIdRef, demoRef,
    setClickIndicator, setOutOfAirModal, setIsCampChestOpen, setWitchCameoPhase, setHeroEnteredShip,
    setRiverRaftCutsceneStage, setWaterfallRaftSailing, setWaterfallRapidsActive, setWaterfallOutcome,
    setDrowningFloatPos, setFishingCatch, setRustlingKelpId, setAlertEntityId, setAlertReason,
    setIsInventoryFullAlert, setFishReachCue, setBreakingRockIds, setCrackingRockIds,
    setBreakingRockSegment, setOpeningCrateIds, setBridgingChasmIds, setIsMagicAnimating,
    setPathHistory, setEnvItemState, setBuriedEntities, setExploredPolygons,
    setExploredEntityIds, setExploredBrazierIds, setAir, setIsTransformed,
    setInkFogEntities, setSelectedItemTypes, setSelectedEntityId, setSelectedRockSegment,
    setFlyingItem, setTempPlayerPos, setIsVictorious, setShowTrophy, setShowVictoryMsg,
    setIsDemonstrating, setIsAnimatingLoot, setAnimatingEntities, setMassFlyingTreasures,
    setIsChestShaking, setIsSwimmingToSurface, setIsRefillingAir,
    setAttachedEntityId, setHeroBubbleBursts, setMoveDurationMs,
    setIsMenuOpen
  });

  const { handleShowSolution } = useSolutionDemo({
    level, levelRules, puzzle, sea, seaView, garden, effectiveCampPos,
    useIsotropic, screens, worldWidth, worldHeight, yScale,
    obstaclePolygons, isAnimatingLoot, resetGameState, scheduleTimeout,
    getShown, prepare: gameEngine.prepare, dispatch: gameEngine.dispatch, present: gameEngine.present, settleAir,
    launchStrongroomChestFinale, triggerVictory, triggerRiverRaftVictory,
    isTransformedRef, stageRef, massLootBurstIdRef, demoRef,
    setWaterfallRapidsActive, setIsDemonstrating, setIsMenuOpen, setPathHistory, setDemoFish,
    setFlyingItem, setMassFlyingTreasures, setIsCampChestOpen, setIsTransformed,
    setEnvItemState, setEnvItemCaughtPos, setSelectedItemTypes,
    setBreakingRockSegment, setSelectedEntityId, setSelectedRockSegment, setIsChestShaking
  });

  const {
    showSpookedFish, handleConfirmOutOfAir, handleResolveFishingCatch, handleFlushKelp,
    handleCatchRiverFish, handleCatchSchoolFish, handleBoatTrade, triggerAirPocketBlocked,
    handleStrongroomChestClick, handleSwimToSurface
  } = useSeaActions({
    level, puzzle, sea, seaHull, seaView, maxAir, fishingMode, targetSteps, useIsotropic,
    worldWidth, worldHeight, effectiveCampPos, pathHistory, envItemState,
    isVictorious, isDemonstrating, isAnimatingLoot, isCutsceneActive, isRefillingAir,
    alertEntityId, outOfAirModal, fishingCatch, mapRef, innerMapRef, drowningRafRef,
    stateRefs, isTransformedRef, inventoryRef, getEngineState: gameEngine.getState,
    prepare: gameEngine.prepare, commit: gameEngine.commit, present: gameEngine.present,
    dispatch: gameEngine.dispatch, scheduleTimeout, clearAlertIfStill, triggerInventoryFullAlert,
    resetGameState, saveHistory, navigateTo, walkWaypointsStepByStep, triggerAirLossBubbles,
    triggerWaterSplash, maybeTriggerWaterSplash, settleAir, sendDolphinUp, launchStrongroomChestFinale,
    setClickIndicator, setOutOfAirModal, setSelectedItemTypes,
    setSelectedEntityId, setSelectedRockSegment, setAttachedEntityId, setIsAnimatingLoot,
    setDrowningFloatPos, setPathHistory, setAlertEntityId, setIsRefillingAir, setFishingCatch,
    setRustlingKelpId, setAir, setEnvItemCaughtPos, setEnvItemState, setMoveDurationMs,
    setFishReachCue, setFlyingItem, setIsChestShaking, setIsSwimmingToSurface
  });

  const {
    handlePortalSectionClick, handleRotatePortalSection, handleRemovePortalSection,
    handleClosePortalInspect, isNinjaNightVision, memoizedNinjaGardenProps
  } = useNinjaGardenRuntime({
    level, puzzle, garden, resolvedNinjaGardenSettings, ninjaObstacleSegments,
    ninjaMoonlightPoly, ninjaBrazierPolys, ninjaSweepOrigin, ninjaSweepPoly, effectiveCampPos,
    defeated, pathHistory, litBraziers, selectedItemTypes, selectedEntityId, gameTime,
    moveDurationMs, isMidMultiWaypoint, isMultiWaypointWalk, isVictorious,
    isDemonstrating, isAnimatingLoot, isCutsceneActive,
    ninjaAdaptationMoves, ninjaHidingSlots, ninjaFoundIds, inspectedPortalSection,
    ninjaCritters, ninjaVanishGhosts, ninjaHideUntilMap, ninjaDecoyLogs, ninjaSurrenderOffer,
    ninjaWalkOffs, ninjaSpookedSpotId, ninjaSpookReason, ninjaSweepActive, ninjaLightningActive,
    ninjaLightningIntensity, ninjaPortalCutsceneStage, ninjaBellRippleAt,
    ninjaBellCoolingDown, ninjaDarkStepCue, ninjaEyeStyle,
    ninjaSpookNonceRef, ninjaWalkTargetRef, walkSessionRef, inventoryRef, liveDefeated,
    navigateTo, scheduleTimeout, saveHistory, triggerInventoryFullAlert,
    triggerNinjaGardenPortalVictory, getEngineState: gameEngine.getState, getClockMs,
    prepare: gameEngine.prepare, dispatch: gameEngine.dispatch,
    setMoveDurationMs, setPathHistory, setIsMidMultiWaypoint, setIsMultiWaypointWalk,
    setIsNinjaHeroWalking, setInspectedPortalSection, setPortalSputterIndices, setNinjaVanishGhosts,
    setNinjaDecoyLogs, setNinjaSurrenderOffer, setNinjaWalkOffs, setNinjaSpookedSpotId,
    setNinjaSpookReason, setCinematicZoom, setFlyingItem, setSelectedItemTypes
  });

  const {
    campChestItems, handleStoreToCampChest, handleTakeFromCampChest, handleDropItemInWater,
    handleCampClick, handleOpenCampChest, handleCampItemClick, handleCellClick,
    toggleInventoryType, getCustomEntityMovement, handleLightBrazier
  } = useWorldNavigation({
    level, levelRules, puzzle, sea, seaHull, seaView, garden, chestConfig,
    screens, screensX, useIsotropic, yScale, effectiveCampPos, walkGeometry, wallSegments,
    polyPoints, extraLightPolygons, exploredPolygonPointsList, caveDarknessMode, activeTorchRadius,
    visibleEntitiesSet, campItems, unlockedZones, defeated, pathHistory, selectedItemTypes,
    isCampChestOpen, isVictorious, isDemonstrating, isAnimatingLoot, isCutsceneActive,
    isRefillingAir, alertEntityId, outOfAirModal, fishingCatch, dolphin, dolphinYPos, transformCinematic,
    witchCameoActive, inspectedPortalSection, ninjaBrazierPolys, ninjaSweepPoly,
    ninjaAdaptationMoves, resolvedNinjaGardenSettings, ninjaLightningActive, ninjaSurrenderOffer,
    inventoryRef, isTransformedRef, prepare: gameEngine.prepare, commit: gameEngine.commit,
    dispatch: gameEngine.dispatch, navigateTo, walkWaypointsStepByStep, scheduleTimeout,
    clearAlertIfStill, saveHistory, triggerInventoryFullAlert, triggerSqueezeFeedback,
    triggerAirLossBubbles, maybeTriggerWaterSplash, settleAir, sendDolphinUp,
    triggerAirPocketBlocked, showSpookedFish,
    setSelectedItemTypes, setSelectedEntityId, setIsCampChestOpen, setAttachedEntityId,
    setMoveDurationMs, setIsAnimatingLoot, setPathHistory, setInspectedPortalSection,
    setClickIndicator, setNinjaDarkStepCue, setAlertEntityId
  });

  const { handleInteractStable } = useEntityInteraction({
    level, levelRules, puzzle, sea, seaView, garden, useIsotropic, walkGeometry,
    pathHistory, defeated, buriedEntities, selectedItemTypes, selectedEntityId,
    selectedRockSegment, attachedEntityId, isVictorious, isDemonstrating, isAnimatingLoot,
    isCutsceneActive, isRefillingAir, alertEntityId, outOfAirModal, fishingCatch,
    ninjaBrazierPolys, ninjaSweepPoly, ninjaAdaptationMoves, resolvedNinjaGardenSettings,
    ninjaLightningActive, inventoryRef, isTransformedRef, stageRef, wildLightSourcesRef, stateRefs,
    prepare: gameEngine.prepare, commit: gameEngine.commit, present: gameEngine.present,
    captureViewSnapshot, getCustomEntityMovement, navigateTo, walkWaypointsStepByStep,
    scheduleTimeout, clearAlertIfStill, saveHistory, triggerInventoryFullAlert,
    triggerSqueezeFeedback, triggerAirPocketBlocked, triggerAirLossBubbles,
    maybeTriggerWaterSplash, settleAir, rideDolphin, sendDolphinUp,
    triggerVictory, triggerUnderwaterGoalVictory,
    triggerNinjaGardenPortalVictory, triggerRiverRaftVictory, launchFlyingReward,
    setAttachedEntityId, setSelectedEntityId, setSelectedItemTypes, setSelectedRockSegment,
    setAlertReason, setAlertEntityId, setIsAnimatingLoot, setTempPlayerPos, setClickIndicator,
    setInspectedPortalSection, setBuriedEntities, setOpeningCrateIds, setAnimatingEntities,
    setMassFlyingTreasures, setIsMagicAnimating, setMoveDurationMs, setCinematicZoom,
    setTransformCinematic, setIsTransformed, setBreakingRockSegment, setFlyingItem, setCrackingRockIds, setBreakingRockIds,
    setBridgingChasmIds, setWaterfallOutcome, setWaterfallRaftSailing, setPathHistory,
    setInkFogEntities
  });

  return (
    <GameWorldShell
      engineState={gameEngine.state}
      dispatchAction={(action) => {
        const result = gameEngine.dispatch(action);
        if (result) playOutcome(result);
        return result;
      }}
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
      stageRef={stageRef}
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
      walkStep={walkStep}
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
      obstacleSegments={obstacleSegments}
      wallSegments={wallSegments}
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
