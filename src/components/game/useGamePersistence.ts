import { useCallback, useEffect, useRef, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import { MAX_AIR } from '../../constants.ts';
import LEVEL_REGISTRY from '../../levels/index.ts';
import { createInitialCritters } from '../../levels/ninja_garden/logic.ts';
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
  restoreGameState,
  serializeGameState,
  type GameState,
  type LevelRules,
  type NinjaGardenConfig,
  type UndoEntry
} from '../../engine/index.ts';
import type { RiverRaftBuildStage } from '../../levels/home_village/components.tsx';
import type { NinjaGardenSettings } from '../../levels/ninja_garden/presets.ts';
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
export const hydrateViewEntry = (entry: SerializedHistoryEntry, defaultMaxAir = MAX_AIR): GameHistoryEntry => ({
  pathHistory: entry.pathHistory || [],
  envItemState: entry.envItemState || 'active',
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
});

/** A save's engine state and undo stack (a save of any version; older ones are migrated). */
export const restoreSavedGame = (
  level: LevelDefinition,
  puzzle: PuzzleData,
  save: SavePayload,
  defaultMaxAir = MAX_AIR
): { state: GameState; history: UndoStep[] } => {
  const saved = migrateSavePayload(save);
  const meta = { seed: saved.seed ?? puzzle.seed ?? null, settings: saved.settings ?? puzzle.settings ?? null };
  return {
    state: restoreGameState(level, puzzle, saved.game, meta),
    history: saved.history.map(entry => ({
      state: restoreGameState(level, puzzle, entry.game, meta),
      extra: hydrateViewEntry(entry.view, defaultMaxAir)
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
  resolvedNinjaGardenSettings: NinjaGardenSettings;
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
  dolphinState: string;
  dolphinYPos: number;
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
  airRef: MutableRefObject<number>;
  isTransformedRef: MutableRefObject<boolean>;
  hasUnlockedMermanRef: MutableRefObject<boolean>;
  hasTransformedOnceRef: MutableRefObject<boolean>;
  kelpCooldownsRef: MutableRefObject<Record<string, number>>;
  dolphinAnimRef: MutableRefObject<{ startTime: number; startY: number; targetY: number; duration: number; isDiving: boolean; attachPlayer: boolean }>;
  lastExploredSampleRef: MutableRefObject<Point2D | null>;
  exploredSampleAnchorsRef: MutableRefObject<Point2D[]>;
  needsExploredSeedFromSaveRef: MutableRefObject<boolean>;
  massLootBurstIdRef: MutableRefObject<number>;
  demoRef: MutableRefObject<boolean>;
  ninjaFoundRef: MutableRefObject<string[]>;
  ninjaPortalPlacedRef: MutableRefObject<Record<number, string>>;
  ninjaPortalOrientationsRef: MutableRefObject<Record<number, PortalStoneOrientation>>;
  ninjaAdaptRef: MutableRefObject<number>;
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
  setLitBraziers: Dispatch<SetStateAction<string[]>>;
  setExploredPolygons: Dispatch<SetStateAction<string[]>>;
  setExploredEntityIds: Dispatch<SetStateAction<string[]>>;
  setExploredBrazierIds: Dispatch<SetStateAction<string[]>>;
  setAir: Dispatch<SetStateAction<number>>;
  setIsTransformed: Dispatch<SetStateAction<boolean>>;
  setHasUnlockedMerman: Dispatch<SetStateAction<boolean>>;
  setHasDeepTreasure: Dispatch<SetStateAction<boolean>>;
  setInkFogEntities: Dispatch<SetStateAction<Set<string>>>;
  setDolphinState: Dispatch<SetStateAction<string>>;
  setDolphinYPos: Dispatch<SetStateAction<number>>;
  setNinjaAdaptationMoves: Dispatch<SetStateAction<number>>;
  setNinjaHidingSlots: Dispatch<SetStateAction<Record<string, string>>>;
  setNinjaFoundIds: Dispatch<SetStateAction<string[]>>;
  setNinjaPortalPlaced: Dispatch<SetStateAction<Record<number, string>>>;
  setNinjaPortalOrientations: Dispatch<SetStateAction<Record<number, PortalStoneOrientation>>>;
  setNinjaCritters: Dispatch<SetStateAction<Array<{ id: string; kind: 'frog' | 'owl'; perchId: string }>>>;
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
  setRoamingBoats: Dispatch<SetStateAction<any[]>>;
  setAttachedEntityId: Dispatch<SetStateAction<string | null>>;
  setHeroBubbleBursts: Dispatch<SetStateAction<any[]>>;
  setMoveDurationMs: Dispatch<SetStateAction<number>>;
  setIsMenuOpen: Dispatch<SetStateAction<boolean>>;
}

export function useGamePersistence(p: UseGamePersistenceParams) {
  const {
    level, levelRules, garden, puzzle, targetSteps, numDiggers, savedState, resolvedLevelSettings,
    resolvedNinjaGardenSettings, dict, gameMode, campaignNodeId, campaignDifficulty, onLoadState,
    onCampaignRestart, maxAir, defaultTransformed, defaultLitBraziers, effectiveCampPos, yScale,
    inventory, unlockedZones, defeated, campItems, historyStack, pathHistory, buriedEntities,
    litBraziers, exploredPolygons, exploredEntityIds, exploredBrazierIds, air, isTransformed,
    hasUnlockedMerman, hasDeepTreasure, envItemState, envItemCaughtPos, dolphinState, dolphinYPos,
    lightingSettings, debugMode, inkFogEntities, ninjaFoundIds, ninjaPortalPlaced,
    ninjaPortalOrientations, isVictorious, isDemonstrating, isAnimatingLoot, generationFailed,
    outOfAirModal, fishingCatch, checkpoint, undo, load, getState, captureViewSnapshot,
    clearManagedTimeouts, scheduleTimeout, clearAlertIfStill, resetNinjaTransientState,
    airRef, isTransformedRef, hasUnlockedMermanRef, hasTransformedOnceRef, kelpCooldownsRef,
    dolphinAnimRef, lastExploredSampleRef, exploredSampleAnchorsRef, needsExploredSeedFromSaveRef,
    massLootBurstIdRef, demoRef, ninjaFoundRef, ninjaPortalPlacedRef, ninjaPortalOrientationsRef,
    ninjaAdaptRef, setClickIndicator, setOutOfAirModal, setIsCampChestOpen, setWitchCameoPhase,
    setHeroEnteredShip, setRiverRaftCutsceneStage, setWaterfallRaftSailing, setWaterfallRapidsActive,
    setWaterfallOutcome, setDrowningFloatPos, setFishingCatch, setRustlingKelpId, setAlertEntityId,
    setAlertReason, setIsInventoryFullAlert, setFishReachCue, setBreakingRockIds, setCrackingRockIds,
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
    const restoredAir = prevState.air ?? maxAir;
    airRef.current = restoredAir;
    const restoredTransformed = prevState.isTransformed ?? defaultTransformed;
    const restoredUnlocked = Boolean(prevState.hasUnlockedMerman || restoredTransformed);
    isTransformedRef.current = restoredTransformed;
    hasUnlockedMermanRef.current = restoredUnlocked;
    setPathHistory(prevState.pathHistory);
    setEnvItemState(prevState.envItemState);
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
    if (garden) {
      if (prevState.ninjaAdaptationMoves !== undefined) setNinjaAdaptationMoves(prevState.ninjaAdaptationMoves);
      if (prevState.ninjaHidingSlots) setNinjaHidingSlots(prevState.ninjaHidingSlots);
      if (prevState.ninjaFoundIds) setNinjaFoundIds(prevState.ninjaFoundIds);
      if (prevState.ninjaPortalPlaced) setNinjaPortalPlaced(prevState.ninjaPortalPlaced as Record<number, string>);
      setNinjaPortalOrientations((prevState.ninjaPortalOrientations || {}) as Record<number, PortalStoneOrientation>);
      if (prevState.ninjaCritters) setNinjaCritters(prevState.ninjaCritters);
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
    setDolphinState('idle_surface');
    setDolphinYPos(22);
    dolphinAnimRef.current = { startTime: 0, startY: 22, targetY: 22, duration: 0, isDiving: false, attachPlayer: false };
    airRef.current = maxAir;
    setAir(maxAir);
    setLitBraziers([...defaultLitBraziers]);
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
    setRoamingBoats([]);
    setAttachedEntityId(null);
    setWitchCameoPhase('idle');
    setHeroEnteredShip(false);
    setRiverRaftCutsceneStage('idle');
    setIsMagicAnimating(false);
    setHeroBubbleBursts([]);
    if (garden) {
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
      settings: puzzle?.settings || resolvedLevelSettings || null,
      generatorVersion: puzzle?.generatorVersion ?? savedState?.generatorVersion ?? null,
      compact,
      ...(() => {
        // The engine's state and undo stack; the View's own fields follow.
        const engineState = getState();
        return engineState
          ? {
              game: serializeGameState(engineState),
              history: historyStack.map(entry => ({ game: serializeGameState(entry.state), view: serializeViewEntry(entry.extra) }))
            }
          : {};
      })(),
      pathHistory,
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
    level.id, targetSteps, numDiggers, puzzle, resolvedLevelSettings, inventory, unlockedZones, defeated,
    pathHistory, historyStack, campItems, buriedEntities, litBraziers, getState,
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
