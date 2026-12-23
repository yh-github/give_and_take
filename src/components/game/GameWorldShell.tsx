import React, { type Dispatch, type MouseEvent, type PointerEvent, type RefObject, type SetStateAction } from 'react';
import { CANONICAL_SCREEN_HEIGHT } from '../../constants.ts';
import LEVEL_REGISTRY from '../../levels/index.ts';
import { SEA_PRESETS } from '../../levels/sea_shared/presets.ts';
import WaterfallRapidsMiniGame, { type RapidsResult } from '../../levels/waterfall_cove/WaterfallRapidsMiniGame.tsx';
import type { RiverRaftBuildStage } from '../../levels/home_village/components.tsx';
import type { CaveDarknessMode } from '../../levels/cave_shared/presets.ts';
import type { EyeStyleId, NinjaGardenOverlayProps } from '../../levels/ninja_garden/components.tsx';
import type {
  Action, GameState, LevelRules, NinjaGardenConfig, SeaConfig, SeaHullConfig, SeaViewConfig
} from '../../engine/index.ts';
import type { CampChestConfig } from '../../logic/campChest.ts';
import type { WalkEase } from '../../logic/walkPace.ts';
import {
  getAquaticHeroFace,
  getDivingAirCost,
  getHeldLanternfishLightCount,
  isHeavyDivingLoad,
  isHeroSubmerged
} from '../../logic/underwater.ts';
import { GameMenu, GeneratingScreen, GenerationFailedScreen } from '../GameMenu.tsx';
import InventoryBar from '../InventoryBar.tsx';
import { SpriteIcon } from '../sprites/SpriteIcon.tsx';
import AirIndicator from '../AirIndicator.tsx';
import TopBar from '../TopBar.tsx';
import WorldViewport, { type TransformCinematicState } from '../WorldViewport.tsx';
import OutOfAirModal from '../OutOfAirModal.tsx';
import CampChestModal from '../CampChestModal.tsx';
import FishingCatchOverlay from '../FishingCatchOverlay.tsx';
import { DrowningVignetteOverlay, MagicTransformationOverlay, VictoryCelebration } from '../EffectsOverlay.tsx';
import LevelEditorOverlay from '../LevelEditorOverlay.tsx';
import type {
  ActiveGameSettings,
  AlertReason,
  CampaignPresetId,
  CampItemState,
  CaveBrazier,
  ClickIndicatorState,
  CustomEntityMovement,
  ExtraLightPolygon,
  FishReachCueState,
  FlyingItemState,
  GameMode,
  HeroBubbleBurst,
  ImportStateResult,
  LanguageCode,
  LevelDefinition,
  LightingSettings,
  MapNode,
  MenuView,
  ObstacleSegment,
  PathHistoryPoint,
  Point2D,
  PortalStoneOrientation,
  PuzzleData,
  PuzzleEntity,
  RoamingBoatState,
  SchoolFishState,
  TranslationDictionary,
  VictoryActionConfig,
  WaterSplashState
} from '../../types/index.ts';
import type { UndoStep } from './useGamePersistence.ts';

export interface GameWorldShellProps {
  level: LevelDefinition;
  levelRules: LevelRules;
  sea: SeaConfig | null;
  seaHull: SeaHullConfig | null;
  seaView: SeaViewConfig | null;
  garden: NinjaGardenConfig | null;
  chestConfig: CampChestConfig;
  puzzle: PuzzleData | null;
  generationFailed: boolean;
  generationFailureHint: string | null;
  dict: TranslationDictionary;
  lang: LanguageCode;
  setLang: Dispatch<SetStateAction<LanguageCode>>;
  targetSteps: number;
  numDiggers: number;
  resolvedLevelSettings: Record<string, unknown> | null;
  activeGameSettings: ActiveGameSettings;
  menuSettings: ActiveGameSettings;
  setMenuSettings: Dispatch<SetStateAction<ActiveGameSettings>>;
  isMenuOpen: boolean;
  setIsMenuOpen: Dispatch<SetStateAction<boolean>>;
  menuView: MenuView;
  setMenuView: Dispatch<SetStateAction<MenuView>>;
  gameMode: GameMode;
  campaignDifficulty: CampaignPresetId | null;
  campaignBanner: string | null;
  onDismissCampaignBanner: (() => void) | null;
  saveVersionWarning: boolean;
  onDismissSaveVersionWarning: (() => void) | null;
  victoryActions: VictoryActionConfig | null;
  onGenerateNew: (settings: ActiveGameSettings) => void;
  onReturnToMap: (() => void) | null;
  onReturnToMainMenu: (() => void) | null;
  isLevelEditor: boolean;
  editorScrollY: number;
  setEditorScrollY: Dispatch<SetStateAction<number>>;
  editorNodes: MapNode[];
  setEditorNodes: Dispatch<SetStateAction<MapNode[]>>;
  mapRef: RefObject<HTMLDivElement | null>;
  innerMapRef: RefObject<HTMLDivElement | null>;
  zoomContainerRef: RefObject<HTMLDivElement | null>;
  zoomState: { zoom: number; pan: Point2D };
  isPanning: boolean;
  suppressNextClickRef: RefObject<boolean>;
  resetZoom: () => void;
  handleZoomPointerDown: (e: PointerEvent<HTMLDivElement>) => void;
  cinematicZoom: { scale: number; worldX: number; worldY: number; durationMs?: number } | null;
  useIsotropic: boolean;
  worldWidth: number;
  worldHeight: number;
  screens: number;
  screensX: number;
  pathHistory: PathHistoryPoint[];
  tempPlayerPos: PathHistoryPoint | null;
  drowningFloatPos: Point2D | null;
  attachedEntityId: string | null;
  dolphinYPos: number;
  moveDurationMs: number;
  isMidMultiWaypoint: boolean;
  isMultiWaypointWalk: boolean;
  walkStep: (WalkEase & { to: Point2D }) | null;
  heroEnteredShip: boolean;
  alertEntityId: string | number | null;
  alertReason: AlertReason;
  isInventoryFullAlert: boolean;
  isTransformed: boolean;
  hasUnlockedMerman: boolean;
  hasDeepTreasure: boolean;
  unlockedZones: number[];
  defeated: string[];
  inventory: string[];
  selectedItemTypes: string[];
  selectedEntityId: string | null;
  selectedRockSegment: { entityId: string; segmentIndex: number } | null;
  historyStack: readonly UndoStep[];
  campItems: CampItemState[];
  campChestItems: CampItemState[];
  isCampChestOpen: boolean;
  setIsCampChestOpen: Dispatch<SetStateAction<boolean>>;
  air: number;
  debugMode: boolean;
  setDebugMode: Dispatch<SetStateAction<boolean>>;
  lightingSettings: LightingSettings;
  setLightingSettings: Dispatch<SetStateAction<LightingSettings>>;
  effectiveLighting: LightingSettings;
  polyPoints: Point2D[] | null;
  extraLightPolygons: ExtraLightPolygon[];
  exploredPolygons: string[];
  caveDarknessMode: CaveDarknessMode;
  litBraziers: string[];
  effectiveVisibleBraziersSet: Set<string> | null;
  effectiveVisibleCampItemsSet: Set<string> | null;
  effectiveVisibleEntitiesSet: Set<string> | null;
  debugSegments: ObstacleSegment[];
  obstacleSegments: ObstacleSegment[];
  wallSegments: ObstacleSegment[];
  gameTime: number;
  clickIndicator: ClickIndicatorState | null;
  heroBubbleBursts: HeroBubbleBurst[];
  waterSplashes: WaterSplashState[];
  envItemState: string;
  envItemCaughtPos: Point2D;
  schoolsOfFish: SchoolFishState[];
  roamingBoats: RoamingBoatState[];
  witchCameoActive: boolean;
  witchCameoPhase: 'idle' | 'descending' | 'casting' | 'entering';
  transformCinematic: TransformCinematicState | null;
  flyingItem: FlyingItemState | null;
  massFlyingTreasures: FlyingItemState[];
  animatingEntities: string[];
  buriedEntities: string[];
  inkFogEntities: Set<string>;
  breakingRockIds: Record<string, boolean>;
  crackingRockIds: Record<string, boolean>;
  breakingRockSegment: Record<string, number | null>;
  openingCrateIds: Record<string, boolean>;
  bridgingChasmIds: Record<string, boolean>;
  wildLightSources: Point2D[];
  fishReachCue: FishReachCueState | null;
  isMagicAnimating: boolean;
  isAnimatingLoot: boolean;
  isDemonstrating: boolean;
  isVictorious: boolean;
  isSwimmingToSurface: boolean;
  isRefillingAir: boolean;
  showTrophy: boolean;
  showVictoryMsg: boolean;
  rustlingKelpId: string | null;
  shipwreckChestClicks: number;
  isChestShaking: boolean;
  memoizedNinjaGardenProps: NinjaGardenOverlayProps | null | undefined;
  ninjaPortalPlaced: Record<number, string>;
  ninjaPortalOrientations: Record<number, PortalStoneOrientation>;
  inspectedPortalSection: number | null;
  portalSputterIndices: number[];
  ninjaPortalCutsceneStage: 'idle' | 'awakening' | 'illuminating' | 'sucking' | 'flash';
  isNinjaNightVision: boolean;
  ninjaEyeStyle: EyeStyleId;
  handleToggleNinjaEyeStyle: () => void;
  riverRaftCutsceneStage: RiverRaftBuildStage;
  waterfallRaftSailing: boolean;
  waterfallRapidsActive: boolean;
  waterfallOutcome: 'sea' | 'cave' | null;
  fishingCatch: { fish: SchoolFishState; wasFullBeforeMove: boolean; targetPos: Point2D } | null;
  outOfAirModal: { items: string[]; dropPos: Point2D; lostAtSea?: boolean } | null;
  handleReplay: () => void;
  handleShowSolution: () => void;
  handleExportStateString: () => string;
  handleImportStateString: (jsonString: string) => ImportStateResult;
  handleSwimToSurface: () => void;
  handleDropItemInWater: (itemId: string) => void;
  handleLightBrazier: (brazier: CaveBrazier, e: MouseEvent) => void;
  handleCatchRiverFish: (e: MouseEvent) => void;
  handleCatchSchoolFish: (e: MouseEvent, fish: SchoolFishState) => void;
  handleBoatTrade: (e: MouseEvent, boat: RoamingBoatState) => void;
  handleCampItemClick: (e: MouseEvent, item: CampItemState) => void;
  handleCampClick: (e: MouseEvent) => void;
  handleOpenCampChest: (e: MouseEvent) => void;
  handleStoreToCampChest: (itemId: string, moveAll?: boolean) => void;
  handleTakeFromCampChest: (itemId: string, moveAll?: boolean) => boolean;
  handleFlushKelp: (habitat: any, e: MouseEvent) => void;
  handleStrongroomChestClick: (e: MouseEvent) => void;
  getCustomEntityMovement: (ent: PuzzleEntity) => CustomEntityMovement | null;
  handleInteractStable: (entity: PuzzleEntity, e: MouseEvent, segmentIndex?: number) => void;
  handlePortalSectionClick: (entity: PuzzleEntity, sectionIdx: number, e: MouseEvent) => void;
  handleRotatePortalSection: (entity: PuzzleEntity, sectionIdx: number, e: MouseEvent) => void;
  handleRemovePortalSection: (entity: PuzzleEntity, sectionIdx: number, e: MouseEvent) => void;
  handleClosePortalInspect: () => void;
  handleCellClick: (e: MouseEvent, x: number, y: number) => void;
  handleWaterfallRapidsComplete: (result: RapidsResult) => void;
  handleResolveFishingCatch: (caught: boolean) => void;
  handleConfirmOutOfAir: (keepItemId: string | null) => void;
  toggleInventoryType: (itemId: string) => void;
  handleUndo: () => void;
  triggerInventoryFullAlert: (targetId: string | number) => void;
  /** The shown engine state and the way to act on it, for a level's own overlay (`LevelOverlayComponent`). */
  engineState: GameState | null;
  dispatchAction: (action: Action) => unknown;
}

export function GameWorldShell(p: GameWorldShellProps) {
  const {
    level, levelRules, sea, seaHull, seaView, garden, chestConfig, puzzle,
    generationFailed, generationFailureHint, dict, lang, setLang, targetSteps, numDiggers,
    resolvedLevelSettings, activeGameSettings, menuSettings, setMenuSettings, isMenuOpen,
    setIsMenuOpen, menuView, setMenuView, gameMode, campaignDifficulty, campaignBanner,
    onDismissCampaignBanner, saveVersionWarning, onDismissSaveVersionWarning, victoryActions,
    onGenerateNew, onReturnToMap, onReturnToMainMenu, isLevelEditor, editorScrollY,
    setEditorScrollY, editorNodes, setEditorNodes, mapRef, innerMapRef, zoomContainerRef,
    zoomState, isPanning, suppressNextClickRef, resetZoom, handleZoomPointerDown, cinematicZoom,
    useIsotropic, worldWidth, worldHeight, screens, screensX, pathHistory, tempPlayerPos,
    drowningFloatPos, attachedEntityId, dolphinYPos, moveDurationMs, isMidMultiWaypoint,
    isMultiWaypointWalk, walkStep, heroEnteredShip, alertEntityId, alertReason, isInventoryFullAlert,
    isTransformed, hasUnlockedMerman, hasDeepTreasure, unlockedZones, defeated, inventory,
    selectedItemTypes, selectedEntityId, selectedRockSegment, historyStack, campItems,
    campChestItems, isCampChestOpen, setIsCampChestOpen, air, debugMode, setDebugMode,
    lightingSettings, setLightingSettings, effectiveLighting, polyPoints, extraLightPolygons,
    exploredPolygons, caveDarknessMode, litBraziers, effectiveVisibleBraziersSet,
    effectiveVisibleCampItemsSet, effectiveVisibleEntitiesSet, debugSegments, obstacleSegments, wallSegments,
    gameTime, clickIndicator, heroBubbleBursts, waterSplashes, envItemState, envItemCaughtPos,
    schoolsOfFish, roamingBoats, witchCameoActive, witchCameoPhase, transformCinematic,
    flyingItem, massFlyingTreasures, animatingEntities, buriedEntities, inkFogEntities,
    breakingRockIds, crackingRockIds, breakingRockSegment, openingCrateIds, bridgingChasmIds,
    wildLightSources, fishReachCue, isMagicAnimating, isAnimatingLoot, isDemonstrating,
    isVictorious, isSwimmingToSurface, isRefillingAir, showTrophy, showVictoryMsg,
    rustlingKelpId, shipwreckChestClicks, isChestShaking, memoizedNinjaGardenProps,
    ninjaPortalPlaced, ninjaPortalOrientations, inspectedPortalSection, portalSputterIndices,
    ninjaPortalCutsceneStage, isNinjaNightVision, ninjaEyeStyle, handleToggleNinjaEyeStyle,
    riverRaftCutsceneStage, waterfallRaftSailing, waterfallRapidsActive, waterfallOutcome,
    fishingCatch, outOfAirModal, handleReplay, handleShowSolution, handleExportStateString,
    handleImportStateString, handleSwimToSurface, handleDropItemInWater, handleLightBrazier,
    handleCatchRiverFish, handleCatchSchoolFish, handleBoatTrade, handleCampItemClick,
    handleCampClick, handleOpenCampChest, handleStoreToCampChest, handleTakeFromCampChest,
    handleFlushKelp, handleStrongroomChestClick, getCustomEntityMovement, handleInteractStable,
    handlePortalSectionClick, handleRotatePortalSection, handleRemovePortalSection,
    handleClosePortalInspect, handleCellClick, handleWaterfallRapidsComplete,
    handleResolveFishingCatch, handleConfirmOutOfAir, toggleInventoryType, handleUndo,
    triggerInventoryFullAlert, engineState, dispatchAction
  } = p;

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
          levelDictionary={LEVEL_REGISTRY}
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
    return <GeneratingScreen dict={dict} isDeepCave={Boolean(level.generatePuzzleAsync)} />;
  }

  const playerPos = pathHistory[pathHistory.length - 1];
  const displayPlayerPos = tempPlayerPos || playerPos;
  const playerScale = heroEnteredShip ? 'scale-50 opacity-0' : 'scale-100';
  const playerFilter = '';
  const playerZ = garden ? garden.playerZ : 35;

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
    const bottomOverscrollPct = level.mechanics.bottomOverscrollPct ?? 0;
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
      : garden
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
              : sea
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
                if (sea?.canDropItems) e.preventDefault();
              }}
              onDrop={(e) => {
                if (!sea?.canDropItems) return;
                const dropItemId = e.dataTransfer?.getData('application/x-gt-water-drop');
                if (dropItemId) {
                  e.preventDefault();
                  e.stopPropagation();
                  handleDropItemInWater(dropItemId);
                }
              }}
              onClickCapture={(e) => {
                if (suppressNextClickRef.current) {
                  (suppressNextClickRef as { current: boolean }).current = false;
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
                  obstacleSegments={obstacleSegments}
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
                  walkEase={walkStep && walkStep.to === displayPlayerPos ? walkStep : null}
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

          {!sea && !garden && (
            <div className="absolute inset-0 opacity-10 z-[140] pointer-events-none" style={{ backgroundImage: 'radial-gradient(#5c3a21 1px, transparent 1px)', backgroundSize: '30px 30px' }} />
          )}

          <TopBar
            onOpenMenu={() => { setMenuSettings(activeGameSettings); setMenuView('main'); setIsMenuOpen(true); }}
          />

          {Boolean(levelRules.hasIntroRapids) && waterfallRapidsActive && !isLevelEditor && (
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
                    // The level's rules may say how the next level starts (Underground → Abyssal Descent preset).
                    const start = levelRules.nextLevelStart?.(
                      (puzzle?.settings as Record<string, unknown> | null | undefined) || resolvedLevelSettings || {}
                    );
                    if (start && start.levelId === nextId) {
                      onGenerateNew({
                        levelId: start.levelId,
                        steps: start.steps,
                        diggers: start.diggers,
                        deepCaveSettings: start.settings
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
            isDrowning={isDrowning && Boolean(sea)}
            isAscending={isDrowningAscending}
            dict={dict}
          />

          {seaHull && alertEntityId === 'air_pocket_blocked' && (
            <div
              data-testid="air-pocket-blocked-banner"
              dir={lang === 'he' ? 'rtl' : 'ltr'}
              className="absolute top-16 inset-x-4 z-[245] mx-auto max-w-xs bg-sky-950/95 border-2 border-cyan-300 text-cyan-100 px-3 py-2 rounded-2xl shadow-2xl text-center font-sans animate-bounce flex flex-col items-center gap-0.5"
            >
              <span className="text-base tracking-widest inline-flex items-center gap-1">
                <span>🧜‍♂️ 💦 🚫 ➔</span>
                <SpriteIcon id="sea_witch" emoji="😈" />
              </span>
              {seaView?.airPocketBannerText && (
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

          {level.LevelOverlayComponent && engineState && !isLevelEditor && (
            <level.LevelOverlayComponent
              state={engineState}
              dispatch={dispatchAction}
              dict={dict}
              isDemonstrating={isDemonstrating}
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
          onDropItemInWater={sea?.canDropItems ? handleDropItemInWater : undefined}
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
        levelDictionary={LEVEL_REGISTRY}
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
