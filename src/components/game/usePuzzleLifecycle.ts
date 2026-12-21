import { useEffect, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import { DIGGER_BURY_ANIM_MS, DIGGER_BURY_DELAY_MS } from '../../constants.ts';
import { generateLevelPuzzle } from '../../logic/generator.ts';
import { createGameState, type GameState, type LevelRules, type NinjaGardenConfig } from '../../engine/index.ts';
import { createInitialCritters } from '../../levels/ninja_garden/logic.ts';
import { resolveNinjaGardenSettings } from '../../levels/ninja_garden/presets.ts';
import type { RiverRaftBuildStage } from '../../levels/home_village/components.tsx';
import { restoreSavedGame, type UndoStep } from './useGamePersistence.ts';
import type {
  FishReachCueState,
  LevelDefinition,
  LightingSettings,
  PathHistoryPoint,
  Point2D,
  PortalStoneOrientation,
  PuzzleData,
  PuzzleEntity,
  SavePayload,
  SchoolFishState,
  TranslationDictionary
} from '../../types/index.ts';

export const isClamEntity = (ent: Pick<PuzzleEntity, 'id'>) =>
  Boolean(ent.id?.startsWith('clam') || ent.id?.startsWith('giant_clam'));

export interface UsePuzzleLifecycleParams {
  level: LevelDefinition;
  levelRules: LevelRules;
  garden: NinjaGardenConfig | null;
  puzzle: PuzzleData | null;
  targetSteps: number;
  numDiggers: number;
  savedState?: SavePayload | null;
  resolvedLevelSettings: Record<string, unknown> | null;
  dict: TranslationDictionary;
  maxAir: number;
  defaultTransformed: boolean;
  defaultLitBraziers: readonly string[];
  pathHistory: PathHistoryPoint[];
  unlockedZones: number[];
  isDemonstrating: boolean;
  isAnimatingLoot: boolean;
  buriedEntities: string[];
  animatingEntities: string[];
  defeated: string[];
  isTransformed: boolean;
  visibleEntitiesSet: Set<string> | null;
  load: (state: GameState, history?: UndoStep[]) => void;
  resetNinjaTransientState: () => void;
  lastExploredSampleRef: MutableRefObject<Point2D | null>;
  exploredSampleAnchorsRef: MutableRefObject<Point2D[]>;
  needsExploredSeedFromSaveRef: MutableRefObject<boolean>;
  airRef: MutableRefObject<number>;
  isTransformedRef: MutableRefObject<boolean>;
  hasUnlockedMermanRef: MutableRefObject<boolean>;
  hasTransformedOnceRef: MutableRefObject<boolean>;
  kelpCooldownsRef: MutableRefObject<Record<string, number>>;
  activeDigTimers: MutableRefObject<Record<string, ReturnType<typeof setTimeout>>>;
  setPuzzle: Dispatch<SetStateAction<PuzzleData | null>>;
  setGenerationFailed: Dispatch<SetStateAction<boolean>>;
  setGenerationFailureHint: Dispatch<SetStateAction<string | null>>;
  setPathHistory: Dispatch<SetStateAction<PathHistoryPoint[]>>;
  setLitBraziers: Dispatch<SetStateAction<string[]>>;
  setExploredPolygons: Dispatch<SetStateAction<string[]>>;
  setExploredEntityIds: Dispatch<SetStateAction<string[]>>;
  setExploredBrazierIds: Dispatch<SetStateAction<string[]>>;
  setIsMidMultiWaypoint: Dispatch<SetStateAction<boolean>>;
  setBuriedEntities: Dispatch<SetStateAction<string[]>>;
  setAir: Dispatch<SetStateAction<number>>;
  setIsTransformed: Dispatch<SetStateAction<boolean>>;
  setHasUnlockedMerman: Dispatch<SetStateAction<boolean>>;
  setHasDeepTreasure: Dispatch<SetStateAction<boolean>>;
  setEnvItemState: Dispatch<SetStateAction<string>>;
  setEnvItemCaughtPos: Dispatch<SetStateAction<Point2D>>;
  setDolphinState: Dispatch<SetStateAction<string>>;
  setDolphinYPos: Dispatch<SetStateAction<number>>;
  setLightingSettings: Dispatch<SetStateAction<LightingSettings>>;
  setDebugMode: Dispatch<SetStateAction<boolean>>;
  setInkFogEntities: Dispatch<SetStateAction<Set<string>>>;
  setSelectedItemTypes: Dispatch<SetStateAction<string[]>>;
  setIsAnimatingLoot: Dispatch<SetStateAction<boolean>>;
  setIsSwimmingToSurface: Dispatch<SetStateAction<boolean>>;
  setIsRefillingAir: Dispatch<SetStateAction<boolean>>;
  setFishReachCue: Dispatch<SetStateAction<FishReachCueState | null>>;
  setTempPlayerPos: Dispatch<SetStateAction<PathHistoryPoint | null>>;
  setAlertEntityId: Dispatch<SetStateAction<string | number | null>>;
  setAttachedEntityId: Dispatch<SetStateAction<string | null>>;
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
  setShipwreckChestClicks: Dispatch<SetStateAction<number>>;
  setIsChestShaking: Dispatch<SetStateAction<boolean>>;
  setAnimatingEntities: Dispatch<SetStateAction<string[]>>;
  setNinjaHidingSlots: Dispatch<SetStateAction<Record<string, string>>>;
  setNinjaFoundIds: Dispatch<SetStateAction<string[]>>;
  setNinjaPortalPlaced: Dispatch<SetStateAction<Record<number, string>>>;
  setNinjaPortalOrientations: Dispatch<SetStateAction<Record<number, PortalStoneOrientation>>>;
  setNinjaCritters: Dispatch<SetStateAction<Array<{ id: string; kind: 'frog' | 'owl'; perchId: string }>>>;
  setNinjaAdaptationMoves: Dispatch<SetStateAction<number>>;
}

export function usePuzzleLifecycle(p: UsePuzzleLifecycleParams) {
  const {
    level, levelRules, garden, puzzle, targetSteps, numDiggers, savedState, resolvedLevelSettings,
    dict, maxAir, defaultTransformed, defaultLitBraziers, pathHistory, unlockedZones,
    isDemonstrating, isAnimatingLoot, buriedEntities, animatingEntities, defeated, isTransformed,
    visibleEntitiesSet, load, resetNinjaTransientState, lastExploredSampleRef,
    exploredSampleAnchorsRef, needsExploredSeedFromSaveRef, airRef, isTransformedRef,
    hasUnlockedMermanRef, hasTransformedOnceRef, kelpCooldownsRef, activeDigTimers,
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
  } = p;

  useEffect(() => {
    setGenerationFailed(false);
    setGenerationFailureHint(null);

    const applySavedProgress = (saved: SavePayload, loadedPuzzle: PuzzleData) => {
      const fallbackCamp = loadedPuzzle?.geometry?.campPos || level.campPos;
      setPuzzle(loadedPuzzle);
      const restored = restoreSavedGame(level, loadedPuzzle, saved, maxAir);
      load(restored.state, restored.history);
      setPathHistory(
        saved.pathHistory && saved.pathHistory.length > 0
          ? saved.pathHistory
          : [{ ...fallbackCamp, zone: 1 }]
      );
      setLitBraziers(saved.litBraziers ?? [...defaultLitBraziers]);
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
      if (garden) {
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
      load(createGameState(level, generated));
      setPathHistory([{ ...startCamp, zone: 1 }]);
      setLitBraziers([...defaultLitBraziers]);
      lastExploredSampleRef.current = null;
      exploredSampleAnchorsRef.current = [];
      needsExploredSeedFromSaveRef.current = false;
      setExploredPolygons([]);
      setExploredEntityIds([]);
      setExploredBrazierIds([]);
      setIsMidMultiWaypoint(false);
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
      setWaterfallRapidsActive(Boolean(levelRules.hasIntroRapids));
      setWaterfallOutcome(null);
      setDrowningFloatPos(null);
      setFishingCatch(null);
      setRustlingKelpId(null);
      setShipwreckChestClicks(0);
      setIsChestShaking(false);
      kelpCooldownsRef.current = {};
      if (garden) {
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

    const generatorSettings: Record<string, unknown> | null = resolvedLevelSettings;

    if (level.generatePuzzleAsync) {
      const generateAsync = level.generatePuzzleAsync;
      let cancelled = false;
      const controller = new AbortController();
      const compactSavedState = (savedState && !savedState.puzzle && savedState.seed != null)
        ? savedState
        : null;
      const requested = (compactSavedState?.settings as Record<string, unknown> | null | undefined) || generatorSettings || {};
      const hydrateSettings = levelRules.normalizeSettings ? levelRules.normalizeSettings(requested) : requested;

      setPuzzle(null);
      generateAsync(hydrateSettings, {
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

    let p: PuzzleData | null = null;
    try {
      p = generatorSettings
        ? generateLevelPuzzle(level, targetSteps, numDiggers, null, generatorSettings)
        : generateLevelPuzzle(level, targetSteps, numDiggers);
    } catch (err) {
      // A puzzle that fails its engine replay (`certifyPuzzle`) must offer a retry, not take the game down.
      console.error(err);
    }
    if (!p) {
      setGenerationFailed(true);
      return;
    }
    applyFreshPuzzle(p);
  }, [level, levelRules, targetSteps, numDiggers, savedState, resolvedLevelSettings, dict.deepCaveTimeoutHint]);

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
}
