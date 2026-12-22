import { useCallback, useEffect, useRef, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import LEVEL_REGISTRY from '../../levels/index.ts';
import { adaptationMovesOf } from '../../levels/ninja_garden/time.ts';
import { airOf } from '../../levels/sea_shared/rules.ts';
import { DOLPHIN_SURFACE_Y, dolphinDepthAt, dolphinFromSave, dolphinOf, savedDolphinName } from '../../levels/sea_shared/time.ts';
import { isHeroAtCamp } from '../../logic/campChest.ts';
import {
  clearAutoSave,
  createSavePayload,
  exportStateToString,
  importStateFromString,
  migrateSavePayload,
  saveToAutoSave
} from '../../logic/saveState.ts';
import {
  createGameState,
  getLevelRules,
  restoreGameState,
  serializeGameState,
  type GameState,
  type LevelRules,
  type LevelState,
  type NinjaGardenConfig,
  type UndoEntry
} from '../../engine/index.ts';
import type { RiverRaftBuildStage } from '../../levels/home_village/components.tsx';
import type {
  AlertReason,
  CampaignNodeId,
  CampaignPresetId,
  CampItemState,
  ClickIndicatorState,
  FishReachCueState,
  FlyingItemState,
  GameHistoryEntry,
  GameMode,
  ImportStateResult,
  LevelDefinition,
  LightingSettings,
  PathHistoryPoint,
  Point2D,
  PortalStoneOrientation,
  PuzzleData,
  SavePayload,
  SchoolFishState,
  SerializedHistoryEntry,
  TranslationDictionary
} from '../../types/index.ts';

export type UndoStep = UndoEntry<GameHistoryEntry>;

/** The View's part of a saved undo entry. */
export const hydrateViewEntry = (entry: SerializedHistoryEntry): GameHistoryEntry => ({
  pathHistory: entry.pathHistory || [],
  envItemState: entry.envItemState || 'active',
  buriedEntities: entry.buriedEntities || [],
  exploredPolygons: entry.exploredPolygons || [],
  exploredEntityIds: entry.exploredEntityIds || [],
  exploredBrazierIds: entry.exploredBrazierIds || [],
  isTransformed: Boolean(entry.isTransformed),
  hasUnlockedMerman: Boolean(entry.hasUnlockedMerman || entry.isTransformed),
  hasDeepTreasure: Boolean(entry.hasDeepTreasure),
  inkFogEntities: new Set(entry.inkFogEntities || []),
  ...(entry.ninjaFoundIds ? { ninjaFoundIds: entry.ninjaFoundIds as string[] } : {}),
  ...(entry.ninjaPortalPlaced ? { ninjaPortalPlaced: entry.ninjaPortalPlaced as Record<number, string> } : {}),
  ...(entry.ninjaPortalOrientations ? { ninjaPortalOrientations: entry.ninjaPortalOrientations as Record<number, PortalStoneOrientation> } : {})
});

/** What a save (or an undo step in it) says in flat fields about things the engine owns now. */
type FlatEngineFields = Pick<SerializedHistoryEntry, 'air' | 'litBraziers' | 'ninjaAdaptationMoves' | 'dolphinState' | 'dolphinYPos'> & {
  ninjaHidingSlots?: unknown;
  ninjaCritters?: unknown;
};

/**
 * `state` with the save's flat fields. Until the View ran on the engine's clock these held the true values and the
 * saved engine state only a copy (or nothing), so they win where the level has such a thing.
 */
const withFlatFields = (state: GameState, saved: FlatEngineFields): GameState => {
  const flat: LevelState = {
    air: saved.air,
    litBraziers: saved.litBraziers,
    adaptationMoves: saved.ninjaAdaptationMoves,
    hidingSlots: saved.ninjaHidingSlots,
    critters: saved.ninjaCritters,
    dolphin: saved.dolphinState ? dolphinFromSave(saved.dolphinState, saved.dolphinYPos, state.clockMs) : undefined
  };
  const levelState = { ...state.levelState };
  for (const key of Object.keys(flat)) if (key in levelState && flat[key] != null) levelState[key] = flat[key];
  return { ...state, levelState };
};

/** A save's engine state and undo stack (a save of any version; older ones are migrated). */
export const restoreSavedGame = (
  level: LevelDefinition,
  puzzle: PuzzleData,
  save: SavePayload
): { state: GameState; history: UndoStep[] } => {
  const saved = migrateSavePayload(save);
  const meta = { seed: saved.seed ?? puzzle.seed ?? null, settings: saved.settings ?? puzzle.settings ?? null };
  const state = withFlatFields(restoreGameState(level, puzzle, saved.game, meta), saved);
  return {
    state: getLevelRules(level.id).resumeSaved?.(state) ?? state,
    history: saved.history.map(entry => ({
      state: withFlatFields(restoreGameState(level, puzzle, entry.game, meta), entry.view),
      extra: hydrateViewEntry(entry.view)
    }))
  };
};

/** The View's part of an undo entry, as saved. */
export const serializeViewEntry = (entry: GameHistoryEntry): SerializedHistoryEntry => ({
  ...entry,
  inkFogEntities: Array.from(entry.inkFogEntities)
});

export interface UseGamePersistenceParams {
  level: LevelDefinition;
  levelRules: LevelRules;
  garden: NinjaGardenConfig | null;
  puzzle: PuzzleData | null;
  targetSteps: number;
  numDiggers: number;
  savedState?: SavePayload | null;
  resolvedLevelSettings: Record<string, unknown> | null;
  dict: TranslationDictionary;
  gameMode: GameMode;
  campaignNodeId: CampaignNodeId | null;
  campaignDifficulty: CampaignPresetId | null;
  onLoadState?: ((state: SavePayload) => void) | null;
  onCampaignRestart?: (() => void) | null;
  maxAir: number;
  defaultTransformed: boolean;
  defaultLitBraziers: readonly string[];
  effectiveCampPos: Point2D & { depth?: number };
  yScale: number;
  inventory: string[];
  unlockedZones: number[];
  defeated: string[];
  campItems: CampItemState[];
  historyStack: readonly UndoStep[];
  pathHistory: PathHistoryPoint[];
  buriedEntities: string[];
  litBraziers: string[];
  exploredPolygons: string[];
  exploredEntityIds: string[];
  exploredBrazierIds: string[];
  air: number;
  isTransformed: boolean;
  hasUnlockedMerman: boolean;
  hasDeepTreasure: boolean;
  envItemState: string;
  envItemCaughtPos: Point2D;
  /** Where the dolphin is, as saves name it. */
  dolphinState: string;
  lightingSettings: LightingSettings;
  debugMode: boolean;
  inkFogEntities: Set<string>;
  ninjaFoundIds: string[];
  ninjaPortalPlaced: Record<number, string>;
  ninjaPortalOrientations: Record<number, PortalStoneOrientation>;
  isVictorious: boolean;
  isDemonstrating: boolean;
  isAnimatingLoot: boolean;
  generationFailed: boolean;
  outOfAirModal: { items: string[]; dropPos: Point2D; lostAtSea?: boolean } | null;
  fishingCatch: unknown;
  checkpoint: (extra: GameHistoryEntry) => void;
  undo: () => UndoStep | null;
  load: (state: GameState) => void;
  getState: () => GameState | null;
  captureViewSnapshot: (pathHistoryOverride?: PathHistoryPoint[]) => GameHistoryEntry;
  clearManagedTimeouts: () => void;
  scheduleTimeout: (fn: () => void, delayMs: number) => ReturnType<typeof setTimeout>;
  clearAlertIfStill: (alertId: string | number | null) => void;
  resetNinjaTransientState: () => void;
  isTransformedRef: MutableRefObject<boolean>;
  hasUnlockedMermanRef: MutableRefObject<boolean>;
  hasTransformedOnceRef: MutableRefObject<boolean>;
  kelpCooldownsRef: MutableRefObject<Record<string, number>>;
  lastExploredSampleRef: MutableRefObject<Point2D | null>;
  exploredSampleAnchorsRef: MutableRefObject<Point2D[]>;
  needsExploredSeedFromSaveRef: MutableRefObject<boolean>;
  massLootBurstIdRef: MutableRefObject<number>;
  demoRef: MutableRefObject<boolean>;
  ninjaFoundRef: MutableRefObject<string[]>;
  ninjaPortalPlacedRef: MutableRefObject<Record<number, string>>;
  ninjaPortalOrientationsRef: MutableRefObject<Record<number, PortalStoneOrientation>>;
  setClickIndicator: Dispatch<SetStateAction<ClickIndicatorState | null>>;
  setOutOfAirModal: Dispatch<SetStateAction<{ items: string[]; dropPos: Point2D; lostAtSea?: boolean } | null>>;
  setIsCampChestOpen: Dispatch<SetStateAction<boolean>>;
  setWitchCameoPhase: Dispatch<SetStateAction<'idle' | 'descending' | 'casting' | 'entering'>>;
  setHeroEnteredShip: Dispatch<SetStateAction<boolean>>;
  setRiverRaftCutsceneStage: Dispatch<SetStateAction<RiverRaftBuildStage>>;
  setWaterfallRaftSailing: Dispatch<SetStateAction<boolean>>;
  setWaterfallRapidsActive: Dispatch<SetStateAction<boolean>>;
  setWaterfallOutcome: Dispatch<SetStateAction<'sea' | 'cave' | null>>;
  setDrowningFloatPos: Dispatch<SetStateAction<Point2D | null>>;
  setFishingCatch: Dispatch<SetStateAction<{ fish: SchoolFishState; wasFullBeforeMove: boolean; targetPos: Point2D } | null>>;
  setRustlingKelpId: Dispatch<SetStateAction<string | null>>;
  setAlertEntityId: Dispatch<SetStateAction<string | number | null>>;
  setAlertReason: Dispatch<SetStateAction<AlertReason>>;
  setIsInventoryFullAlert: Dispatch<SetStateAction<boolean>>;
  setFishReachCue: Dispatch<SetStateAction<FishReachCueState | null>>;
  setBreakingRockIds: Dispatch<SetStateAction<Record<string, boolean>>>;
  setCrackingRockIds: Dispatch<SetStateAction<Record<string, boolean>>>;
  setBreakingRockSegment: Dispatch<SetStateAction<Record<string, number | null>>>;
  setOpeningCrateIds: Dispatch<SetStateAction<Record<string, boolean>>>;
  setBridgingChasmIds: Dispatch<SetStateAction<Record<string, boolean>>>;
  setIsMagicAnimating: Dispatch<SetStateAction<boolean>>;
  setPathHistory: Dispatch<SetStateAction<PathHistoryPoint[]>>;
  setEnvItemState: Dispatch<SetStateAction<string>>;
  setBuriedEntities: Dispatch<SetStateAction<string[]>>;
  setExploredPolygons: Dispatch<SetStateAction<string[]>>;
  setExploredEntityIds: Dispatch<SetStateAction<string[]>>;
  setExploredBrazierIds: Dispatch<SetStateAction<string[]>>;
  setAir: Dispatch<SetStateAction<number>>;
  setIsTransformed: Dispatch<SetStateAction<boolean>>;
  setHasUnlockedMerman: Dispatch<SetStateAction<boolean>>;
  setHasDeepTreasure: Dispatch<SetStateAction<boolean>>;
  setInkFogEntities: Dispatch<SetStateAction<Set<string>>>;
  setNinjaFoundIds: Dispatch<SetStateAction<string[]>>;
  setNinjaPortalPlaced: Dispatch<SetStateAction<Record<number, string>>>;
  setNinjaPortalOrientations: Dispatch<SetStateAction<Record<number, PortalStoneOrientation>>>;
  setSelectedItemTypes: Dispatch<SetStateAction<string[]>>;
  setSelectedEntityId: Dispatch<SetStateAction<string | null>>;
  setSelectedRockSegment: Dispatch<SetStateAction<{ entityId: string; segmentIndex: number } | null>>;
  setFlyingItem: Dispatch<SetStateAction<FlyingItemState | null>>;
  setTempPlayerPos: Dispatch<SetStateAction<PathHistoryPoint | null>>;
  setIsVictorious: Dispatch<SetStateAction<boolean>>;
  setShowTrophy: Dispatch<SetStateAction<boolean>>;
  setShowVictoryMsg: Dispatch<SetStateAction<boolean>>;
  setIsDemonstrating: Dispatch<SetStateAction<boolean>>;
  setIsAnimatingLoot: Dispatch<SetStateAction<boolean>>;
  setAnimatingEntities: Dispatch<SetStateAction<string[]>>;
  setMassFlyingTreasures: Dispatch<SetStateAction<FlyingItemState[]>>;
  setShipwreckChestClicks: Dispatch<SetStateAction<number>>;
  setIsChestShaking: Dispatch<SetStateAction<boolean>>;
  setIsSwimmingToSurface: Dispatch<SetStateAction<boolean>>;
  setIsRefillingAir: Dispatch<SetStateAction<boolean>>;
  setSchoolsOfFish: Dispatch<SetStateAction<SchoolFishState[]>>;
  setAttachedEntityId: Dispatch<SetStateAction<string | null>>;
  setHeroBubbleBursts: Dispatch<SetStateAction<any[]>>;
  setMoveDurationMs: Dispatch<SetStateAction<number>>;
  setIsMenuOpen: Dispatch<SetStateAction<boolean>>;
}

export function useGamePersistence(p: UseGamePersistenceParams) {
  const {
    level, levelRules, garden, puzzle, targetSteps, numDiggers, savedState, resolvedLevelSettings,
    dict, gameMode, campaignNodeId, campaignDifficulty, onLoadState,
    onCampaignRestart, maxAir, defaultTransformed, defaultLitBraziers, effectiveCampPos, yScale,
    inventory, unlockedZones, defeated, campItems, historyStack, pathHistory, buriedEntities,
    litBraziers, exploredPolygons, exploredEntityIds, exploredBrazierIds, air, isTransformed,
    hasUnlockedMerman, hasDeepTreasure, envItemState, envItemCaughtPos, dolphinState,
    lightingSettings, debugMode, inkFogEntities, ninjaFoundIds, ninjaPortalPlaced,
    ninjaPortalOrientations, isVictorious, isDemonstrating, isAnimatingLoot, generationFailed,
    outOfAirModal, fishingCatch, checkpoint, undo, load, getState, captureViewSnapshot,
    clearManagedTimeouts, scheduleTimeout, clearAlertIfStill, resetNinjaTransientState,
    isTransformedRef, hasUnlockedMermanRef, hasTransformedOnceRef, kelpCooldownsRef,
    lastExploredSampleRef, exploredSampleAnchorsRef, needsExploredSeedFromSaveRef,
    massLootBurstIdRef, demoRef, ninjaFoundRef, ninjaPortalPlacedRef, ninjaPortalOrientationsRef,
    setClickIndicator, setOutOfAirModal, setIsCampChestOpen, setWitchCameoPhase,
    setHeroEnteredShip, setRiverRaftCutsceneStage, setWaterfallRaftSailing, setWaterfallRapidsActive,
    setWaterfallOutcome, setDrowningFloatPos, setFishingCatch, setRustlingKelpId, setAlertEntityId,
    setAlertReason, setIsInventoryFullAlert, setFishReachCue, setBreakingRockIds, setCrackingRockIds,
    setBreakingRockSegment, setOpeningCrateIds, setBridgingChasmIds, setIsMagicAnimating,
    setPathHistory, setEnvItemState, setBuriedEntities, setExploredPolygons,
    setExploredEntityIds, setExploredBrazierIds, setAir, setIsTransformed, setHasUnlockedMerman,
    setHasDeepTreasure, setInkFogEntities, setNinjaFoundIds, setNinjaPortalPlaced,
    setNinjaPortalOrientations, setSelectedItemTypes, setSelectedEntityId, setSelectedRockSegment,
    setFlyingItem, setTempPlayerPos, setIsVictorious, setShowTrophy, setShowVictoryMsg,
    setIsDemonstrating, setIsAnimatingLoot, setAnimatingEntities, setMassFlyingTreasures,
    setShipwreckChestClicks, setIsChestShaking, setIsSwimmingToSurface, setIsRefillingAir,
    setSchoolsOfFish, setAttachedEntityId, setHeroBubbleBursts, setMoveDurationMs,
    setIsMenuOpen
  } = p;

  /**
   * Pushes an undo entry (the engine state plus the View's own state) for an action the View settles later or
   * that the engine does not model yet. Engine steps push their own entry when committed.
   */
  const saveHistory = useCallback((pathHistoryOverride?: PathHistoryPoint[]) => {
    // `captureViewSnapshot` reads refs only, so the first render's copy stays valid.
    checkpoint(captureViewSnapshot(pathHistoryOverride));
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
    // The engine returns to the state before the last undo step; the View restores its own part.
    const undone = undo();
    if (!undone) return;
    const prevState = undone.extra;
    const restoredTransformed = prevState.isTransformed ?? defaultTransformed;
    const restoredUnlocked = Boolean(prevState.hasUnlockedMerman || restoredTransformed);
    isTransformedRef.current = restoredTransformed;
    hasUnlockedMermanRef.current = restoredUnlocked;
    setPathHistory(prevState.pathHistory);
    setEnvItemState(prevState.envItemState);
    setBuriedEntities(prevState.buriedEntities || []);
    lastExploredSampleRef.current = null;
    exploredSampleAnchorsRef.current = [];
    needsExploredSeedFromSaveRef.current = false;
    setExploredPolygons(prevState.exploredPolygons || []);
    setExploredEntityIds(prevState.exploredEntityIds || []);
    setExploredBrazierIds(prevState.exploredBrazierIds || []);
    setAir(level.mechanics.hasAir ? airOf(undone.state, level) : maxAir);
    setIsTransformed(restoredTransformed);
    setHasUnlockedMerman(restoredUnlocked);
    setHasDeepTreasure(prevState.hasDeepTreasure || false);
    setInkFogEntities(new Set(prevState.inkFogEntities || []));
    if (garden) {
      if (prevState.ninjaFoundIds) setNinjaFoundIds(prevState.ninjaFoundIds);
      if (prevState.ninjaPortalPlaced) setNinjaPortalPlaced(prevState.ninjaPortalPlaced as Record<number, string>);
      setNinjaPortalOrientations((prevState.ninjaPortalOrientations || {}) as Record<number, PortalStoneOrientation>);
      resetNinjaTransientState();
    }
    setSelectedItemTypes([]); setSelectedEntityId(null); setSelectedRockSegment(null);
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
    setWaterfallRapidsActive(Boolean(levelRules.hasIntroRapids));
    setWaterfallOutcome(null);
    setDrowningFloatPos(null);
    setFishingCatch(null);
    setRustlingKelpId(null);
    kelpCooldownsRef.current = {};
    isTransformedRef.current = defaultTransformed;
    hasUnlockedMermanRef.current = false;
    load(createGameState(level, puzzle));
    setPathHistory([{ ...effectiveCampPos, zone: 1 }]);
    setBreakingRockIds({});
    setCrackingRockIds({});
    setBreakingRockSegment({});
    setOpeningCrateIds({});
    setBridgingChasmIds({});
    setAir(maxAir);
    lastExploredSampleRef.current = null;
    exploredSampleAnchorsRef.current = [];
    needsExploredSeedFromSaveRef.current = false;
    setExploredPolygons([]);
    setExploredEntityIds([]);
    setExploredBrazierIds([]);
    setSelectedItemTypes([]);
    setSelectedEntityId(null);
    setSelectedRockSegment(null);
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
    setBuriedEntities([]);
    setMassFlyingTreasures([]);
    setIsTransformed(defaultTransformed);
    setHasUnlockedMerman(false);
    setHasDeepTreasure(false);
    hasTransformedOnceRef.current = defaultTransformed;
    setInkFogEntities(new Set());
    setAttachedEntityId(null);
    setWitchCameoPhase('idle');
    setHeroEnteredShip(false);
    setRiverRaftCutsceneStage('idle');
    setIsMagicAnimating(false);
    setHeroBubbleBursts([]);
    if (garden) {
      setNinjaFoundIds([]);
      setNinjaPortalPlaced({});
      setNinjaPortalOrientations({});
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
    const engineState = getState();
    const dolphin = engineState && dolphinOf(engineState);
    return createSavePayload({
      levelId: level.id,
      targetSteps,
      numDiggers,
      puzzle,
      seed: puzzle?.seed ?? savedState?.seed ?? null,
      settings: puzzle?.settings || resolvedLevelSettings || null,
      generatorVersion: puzzle?.generatorVersion ?? savedState?.generatorVersion ?? null,
      compact,
      // The engine's state and undo stack; the View's own fields follow.
      ...(engineState
        ? {
            game: serializeGameState(engineState),
            history: historyStack.map(entry => ({ game: serializeGameState(entry.state), view: serializeViewEntry(entry.extra) }))
          }
        : {}),
      pathHistory,
      buriedEntities,
      litBraziers,
      ninjaFoundIds: ninjaFoundRef.current,
      ninjaPortalPlaced: ninjaPortalPlacedRef.current,
      ninjaPortalOrientations: ninjaPortalOrientationsRef.current,
      ninjaAdaptationMoves: engineState ? adaptationMovesOf(engineState) : 0,
      exploredPolygons,
      exploredEntityIds,
      exploredBrazierIds,
      air: engineState ? airOf(engineState, level) : air,
      isTransformed,
      hasUnlockedMerman,
      hasDeepTreasure,
      envItemState,
      envItemCaughtPos,
      dolphinState: savedDolphinName(dolphin),
      dolphinYPos: engineState && dolphin ? dolphinDepthAt(dolphin, engineState.clockMs) : DOLPHIN_SURFACE_Y,
      lightingSettings,
      debugMode,
      inkFogEntities,
      gameMode,
      campaignNodeId,
      campaignDifficulty
    });
  }, [
    level, targetSteps, numDiggers, puzzle, resolvedLevelSettings, inventory, unlockedZones, defeated,
    pathHistory, historyStack, campItems, buriedEntities, litBraziers, getState,
    exploredPolygons, exploredEntityIds, exploredBrazierIds, air, isTransformed,
    hasUnlockedMerman, hasDeepTreasure, envItemState, envItemCaughtPos, dolphinState,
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
      (litBraziers.length !== defaultLitBraziers.length || litBraziers.some(id => !defaultLitBraziers.includes(id))) ||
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

    const payload = getGameStatePayload(Boolean(levelRules.regeneratesFromSeed));
    if (payload) {
      saveToAutoSave(payload);
    }
  }, [
    level.id, puzzle, inventory, unlockedZones, defeated, pathHistory, historyStack,
    campItems, buriedEntities, litBraziers, ninjaFoundIds, ninjaPortalPlaced, ninjaPortalOrientations, air, isTransformed, hasUnlockedMerman, hasDeepTreasure,
    envItemState, dolphinState, lightingSettings, debugMode,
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
    const res = importStateFromString(jsonString, LEVEL_REGISTRY);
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

  return {
    saveHistory,
    handleUndo,
    resetGameState,
    triggerInventoryFullAlert,
    triggerSqueezeFeedback,
    getGameStatePayload,
    handleExportStateString,
    handleImportStateString,
    handleReplay
  };
}
