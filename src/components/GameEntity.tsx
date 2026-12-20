import React, { Fragment, memo, type CSSProperties, type MouseEvent } from 'react';
import { isEntityMurkyFar } from '../logic/underwater.ts';
import { SpriteIcon } from './sprites/SpriteIcon.tsx';
import {
  GiantClamSVG,
  GiantOctopusBreachSVG,
  SeabedSandMoundSVG,
  SeaWitchGrottoSVG,
  SunkenVaultSVG,
  InteractiveKelpSVG,
  InkCloudSVG
} from '../levels/underwater/components.tsx';
import {
  FloorPickupSVG,
  GardenSanctuarySVG,
  MeditatingNinjaSVG,
  ZenCairnSVG
} from '../levels/ninja_garden/components.tsx';
import type { PointReflectionState } from '../levels/ninja_garden/logic.ts';
import type { PortalStoneOrientation } from '../types/index.ts';
import {
  ShipwreckWitchSVG,
  CaptainsTreasureSVG
} from '../levels/shipwreck/components.tsx';
import {
  OrchardTreeSVG,
  RaftDockSVG,
  TimberTreeSVG,
  type RiverRaftBuildStage
} from '../levels/home_village/components.tsx';
import {
  DamagedRaftOutletSVG,
  HiddenCavernSVG,
  WaterfallLedgeSVG
} from '../levels/waterfall_cove/components.tsx';
import { SweetAlienSprite } from '../levels/sweet_alien_planet/components.tsx';
import { getCorridorBounds } from '../logic/geometry.ts';
import {
  getEntityMaxPhases,
  getEntityPhaseProgress,
  getCompletedPortalSectionIndices,
  isSectionedPortal,
  isSegmentedRock,
  getBrokenRockSegmentIndices
} from '../logic/rules.ts';
import {
  AbyssalExitSVG,
  CAVE_WALL_VERTICES,
  DirtMoundSVG,
  MineCrateSVG,
  OreVeinSVG,
  SpiderWebAccentSVG
} from '../levels/underground/components.tsx';
import type {
  AlertReason,
  CSSCustomProperties,
  CollarBounds,
  CorridorBounds,
  CustomEntityMovement,
  LevelDefinition,
  ObstacleSegment,
  Point2D,
  PuzzleData,
  PuzzleEntity,
  TranslationDictionary
} from '../types/index.ts';

export interface GameEntityProps {
  ent: PuzzleEntity;
  puzzle: PuzzleData;
  level: LevelDefinition;
  defeated: string[];
  alertEntityId: string | number | null;
  alertReason: AlertReason;
  selectedEntityId: string | null;
  animatingEntities: string[];
  buriedEntities: string[];
  inkFogEntities: Set<string>;
  unlockedZones: number[];
  visibleEntitiesSet: Set<string> | null;
  wallSegments: readonly ObstacleSegment[];
  displayPlayerPos: Point2D | null;
  breakingRockIds: Record<string, boolean>;
  crackingRockIds?: Record<string, boolean>;
  breakingRockSegment?: Record<string, number | null>;
  selectedRockSegment?: { entityId: string; segmentIndex: number } | null;
  openingCrateIds?: Record<string, boolean>;
  bridgingChasmIds?: Record<string, boolean>;
  inventory?: readonly string[];
  wildLightSources?: readonly Point2D[];
  isTransformed: boolean;
  hasUnlockedMerman?: boolean;
  hasDeepTreasure: boolean;
  isMagicAnimating?: boolean;
  getCustomEntityMovement?: ((ent: PuzzleEntity) => CustomEntityMovement | null) | null;
  handleInteract: (ent: PuzzleEntity, e: MouseEvent, segmentIndex?: number) => void;
  dict: TranslationDictionary;
  toCssX?: (x: number) => number;
  toCssY?: (y: number) => number;
  yScale?: number | null;
  ninjaFoundIds?: readonly string[];
  ninjaIlluminatedIds?: ReadonlySet<string> | null;
  ninjaDirectLit?: boolean;
  ninjaNearHero?: boolean;
  ninjaReflectionState?: PointReflectionState | null;
  ninjaAdaptRatio?: number;
  ninjaPortalPlaced?: Record<number, string>;
  ninjaPortalOrientations?: Record<number, PortalStoneOrientation>;
  ninjaLitBraziers?: readonly string[];
  ninjaHidePortalMatch?: boolean;
  inspectedPortalSection?: number | null;
  portalSputterIndices?: readonly number[];
  hasSelectedItem?: boolean;
  ninjaMysticalAwakening?: boolean;
  riverRaftBuildStage?: RiverRaftBuildStage;
  onPortalSectionClick?: (ent: PuzzleEntity, sectionIndex: number, e: MouseEvent) => void;
  onPortalSectionRotate?: (ent: PuzzleEntity, sectionIndex: number, e: MouseEvent) => void;
  onPortalSectionRemove?: (ent: PuzzleEntity, sectionIndex: number, e: MouseEvent) => void;
  onPortalCloseInspect?: () => void;
}

/** Look of a creature whose trade is done (mermaids wear it inside their swim, see `bodyCarriesShadow`). */
const DEFEATED_FADE = 'opacity-50 grayscale';

export const GameEntity = memo(function GameEntity({
  ent,
  puzzle,
  level,
  defeated,
  alertEntityId,
  alertReason,
  selectedEntityId,
  animatingEntities,
  buriedEntities,
  inkFogEntities,
  unlockedZones,
  visibleEntitiesSet,
  wallSegments: _wallSegments,
  displayPlayerPos,
  breakingRockIds,
  crackingRockIds = {},
  breakingRockSegment = {},
  selectedRockSegment = null,
  openingCrateIds = {},
  bridgingChasmIds = {},
  inventory = [],
  wildLightSources = [],
  isTransformed,
  hasUnlockedMerman = false,
  hasDeepTreasure,
  isMagicAnimating = false,
  getCustomEntityMovement,
  handleInteract,
  dict,
  toCssX = (x) => x,
  toCssY = (y) => y,
  yScale = null,
  ninjaFoundIds = [],
  ninjaIlluminatedIds = null,
  ninjaDirectLit = false,
  ninjaNearHero = false,
  ninjaReflectionState = null,
  ninjaAdaptRatio = 0,
  ninjaPortalPlaced = {},
  ninjaPortalOrientations = {},
  ninjaLitBraziers = [],
  ninjaHidePortalMatch = false,
  inspectedPortalSection = null,
  portalSputterIndices = [],
  hasSelectedItem = false,
  ninjaMysticalAwakening = false,
  riverRaftBuildStage = 'idle',
  onPortalSectionClick,
  onPortalSectionRotate,
  onPortalSectionRemove,
  onPortalCloseInspect
}: GameEntityProps) {
  const isDefeated = defeated.includes(ent.id);
  const isSearchableContainer = ent.containerType === 'crate' || ent.containerType === 'mound';
  const isContainerOpened = Boolean(openingCrateIds[ent.id]);
  if (level.id === 'ninja_garden' && ent.id.startsWith('ninja_') && !ninjaFoundIds.includes(ent.id) && !isDefeated) {
    return null;
  }
  if (level.id === 'waterfall_cove' && ent.zone === 2 && !unlockedZones.includes(2)) return null;
  if (level.id === 'waterfall_cove' && ent.id === 'waterfall_ledge' && isDefeated) return null;
  const isOrchardAppleTree = level.id === 'home_village' && ent.id === 'forage_apple';
  if (ent.isPreset && !ent.isVent && !ent.isExit && !isSearchableContainer && !isOrchardAppleTree && isDefeated) return null;

  const isGoal = ent.id === puzzle.goalEntityId;
  const rewardItem = ent.reward ? level.items.find(i => i.id === ent.reward) : null;
  const isAlerting = alertEntityId === ent.id;
  const isSelected = selectedEntityId === ent.id;
  const isAnimating = animatingEntities.includes(ent.id);

  const isDigger = Boolean(level.specialEntityTemplate && ent.id?.startsWith(level.specialEntityTemplate) && !ent.isGoal);
  const isClam = Boolean(ent.id?.startsWith('clam') || ent.id?.startsWith('giant_clam'));
  const isCrab = Boolean(ent.id?.startsWith('crab'));
  const isGiantOctopus = ent.id === 'giant_octopus';
  const isAquaticLevel = level.id === 'underwater' || level.id === 'shipwreck' || level.id === 'shipwreck_v2';
  const isChasm = Boolean(ent.isGatekeeper && ent.gateType === 'chasm');
  const isGuardian = Boolean(ent.isGatekeeper && ent.gateType === 'guardian');
  const isRock = (ent.isGatekeeper && level.mechanics.hasPickaxe && ent.id !== 'final_gate' && !isChasm && !isGuardian) || ent.isExtraRock;
  const segmentedRock = isSegmentedRock(ent);
  const brokenSegmentIndices = segmentedRock ? getBrokenRockSegmentIndices(ent, defeated) : [];
  const breakingSegmentIndex = breakingRockSegment[ent.id] ?? null;
  const hasIntactSegments = segmentedRock && brokenSegmentIndices.length < (ent.rockSegments?.length || 0);
  const sectionedPortal = isSectionedPortal(ent);
  const completedPortalIndices = sectionedPortal ? getCompletedPortalSectionIndices(ent, defeated) : [];
  const maxPhases = sectionedPortal ? (ent.portalSections?.length || 1) : getEntityMaxPhases(ent);
  const phaseProgress = sectionedPortal ? completedPortalIndices.length : getEntityPhaseProgress(ent, defeated);
  const remainingPhases = Math.max(1, maxPhases - phaseProgress);
  const rewardCount = Math.max(1, Number(ent.rewardCount) || 1);
  const isCurrent = ent.id === 'current' || (ent.isGatekeeper && ent.id?.startsWith('current_'));
  const effectiveYScale = yScale ?? (level.mechanics.useIsotropicCoords ? 1 : (level.mechanics.screens || 2.5));

  const inZoneFog = level.mechanics.hasFog && level.id !== 'deep_cave' && !unlockedZones.includes(ent.zone) && !(ent.isGatekeeper && ent.unlocksZones && ent.unlocksZones.some(z => unlockedZones.includes(z)));
  const inInkFog = inkFogEntities.has(ent.id);

  const isVisible = level.mechanics.darknessType !== 'radial' || (visibleEntitiesSet && visibleEntitiesSet.has(ent.id));
  const inDarkness = !isVisible;

  const isClearedFloorObstacle = (isRock && isDefeated && !hasIntactSegments) || (isChasm && isDefeated);
  const isGardenHighlight =
    level.id === 'ninja_garden' &&
    ent.id.startsWith('pickup_') &&
    Boolean(ent.isShiny && (ninjaIlluminatedIds?.has(ent.id) || ninjaDirectLit));
  const entZ = isClearedFloorObstacle
    ? 40
    : isSelected
      ? (isRock ? 155 : (isGiantOctopus ? 105 : 230))
      : isGardenHighlight
        ? 192
        : level.id === 'ninja_garden'
          ? 20 + Math.round(ent.y * 1.4)
          : ((isRock || isChasm || ent.isGatekeeper || ent.id === 'sea_witch') ? 110 : ((isVisible && !inZoneFog) ? 105 : 35));
  const isInteractable = !inZoneFog && !inDarkness && !inInkFog;

  const interactableHover = (inDarkness || inZoneFog)
    ? `pointer-events-none cursor-default opacity-0 invisible ${(isRock || isChasm) ? '' : 'scale-0'} transition-opacity duration-1000`
    : inInkFog
      ? 'pointer-events-none cursor-default'
      : !isInteractable
        ? (isRock || isChasm || ent.isGatekeeper) ? 'pointer-events-none cursor-default' : 'pointer-events-none cursor-default opacity-0 invisible scale-0 transition-opacity duration-1000'
        : isClearedFloorObstacle
          ? 'pointer-events-none cursor-default'
            : (ent.id === 'marooned_spirit' && isDefeated)
              ? 'pointer-events-none cursor-default'
              : (isDefeated && !ent.isGatekeeper && ent.id !== 'dolphin_1' && ent.id !== 'sea_witch' && !ent.isVent && !isSearchableContainer) || (isCurrent && isDefeated)
            ? 'cursor-default'
            : (isRock && isDefeated && segmentedRock)
              ? 'pointer-events-none'
              : isGiantOctopus
                ? 'pointer-events-none'
                : (isRock || isChasm) ? 'cursor-pointer' : 'hover:scale-110 cursor-pointer';

  const hasCustomCollar = Boolean((isRock || isChasm || ent.isExtraRock) && ent.collarBounds);
  const isGatekeeperRock =
    (hasCustomCollar && !isGuardian) ||
    ((isRock || ent.isExtraRock) && !isGuardian && level.id === 'underground' && CAVE_WALL_VERTICES);
  let rockBounds: (CorridorBounds & Partial<CollarBounds>) | null | undefined = null;
  if (hasCustomCollar) {
    rockBounds = ent.collarBounds;
  } else if (isGatekeeperRock) {
    rockBounds = getCorridorBounds(ent.y, CAVE_WALL_VERTICES, ent.x >= 50);
  }

  const isBuried = (isDigger || isClam) && buriedEntities.includes(ent.id);
  const hasReturnReqs = Boolean(Array.isArray(ent.returnRequires) && ent.returnRequires.length > 0);
  const effectiveTooltipReqs =
    level.id === 'underwater' && ent.id === 'sea_witch' && isTransformed && hasReturnReqs
      ? (ent.returnRequires || [])
      : level.id === 'underwater' && ent.id === 'sea_witch' && (isTransformed || hasUnlockedMerman)
        ? []
        : (ent.requires || []);
  const effectiveTooltipReqType =
    level.id === 'underwater' && ent.id === 'sea_witch' && isTransformed && hasReturnReqs
      ? 'AND'
      : ent.reqType;
  const groupedReqs = effectiveTooltipReqs.reduce<Record<string, number>>((acc, reqId) => {
    acc[reqId] = (acc[reqId] || 0) + 1;
    return acc;
  }, {});
  const customMove = getCustomEntityMovement ? getCustomEntityMovement(ent) : null;
  const isCustomEntity = Boolean(customMove && customMove.isActiveMotion);
  const entityTransitionClass = isCustomEntity
    ? 'transition-none'
    : (customMove ? 'transition-all duration-500 ease-in-out' : 'transition-all duration-300');
  const wrapperClasses = `absolute transform flex flex-col items-center ${entityTransitionClass} ${(ent.roamClass && !ent.roamClass.includes('elevator')) ? ent.roamClass : ''} ${interactableHover}`;

  let visualX = ent.x;
  let visualY = ent.y;
  let visualRotation = 0;
  let isFlipped = ent.isRight;

  if (customMove) {
    visualX = customMove.x;
    visualY = customMove.y;
    visualRotation = customMove.rotate || 0;
    isFlipped = Boolean(customMove.flip);
  }

  const isMurkyFar = isEntityMurkyFar(
    level,
    ent,
    { x: visualX, y: visualY },
    displayPlayerPos,
    { inventory, wildLightSources }
  );

  const worldWidth = puzzle?.geometry?.worldWidth || 100;
  const isNearLeft = !ent.roamClass && visualX <= 22;
  const isNearRight = !ent.roamClass && visualX >= worldWidth - 22;
  const isNearTop = toCssY(visualY) <= 14;
  const tooltipAlign = isNearLeft ? "left-0" : isNearRight ? "right-0" : "left-1/2 -translate-x-1/2";
  const tooltipY = isNearTop ? "top-full mt-2" : "bottom-full mb-2";
  const arrowAlign = isNearLeft ? "left-4" : isNearRight ? "right-4" : "left-1/2 -translate-x-1/2";
  const arrowY = isNearTop ? "-top-[7px] border-t-2 border-l-2" : "-bottom-[7px] border-b-2 border-r-2";

  const isElevator = ent.roamClass?.includes('elevator');
  const isMermaid = Boolean(level.id === 'underwater' && ent.id.startsWith('mermaid'));
  const isWitch = ent.id === 'sea_witch';
  // A CSS `filter` on an ancestor forces descendant transform animations onto the main thread on every
  // frame. These idle-animated bodies therefore draw the standard entity shadow inside the moving
  // element instead of inheriting it from the shared wrapper.
  const bodyCarriesShadow =
    isAquaticLevel &&
    !isAlerting &&
    ((isWitch && !isMagicAnimating) ||
      isMermaid ||
      (isGiantOctopus && !isDefeated) ||
      (level.id === 'underwater' && Boolean(isElevator)) ||
      (ent.id === 'marooned_spirit' && !isDefeated) ||
      Boolean(ent.isPreset && ent.isPreset !== 'sand_mound'));
  const returnRelicId = ent.returnRequires?.[0] || null;
  const returnRelicItem = returnRelicId ? level.items.find(i => i.id === returnRelicId) : null;
  const returnRelicEmoji = returnRelicItem?.emoji || '🔮';
  const presetItemId = rewardItem?.spriteId || rewardItem?.id || (typeof ent.isPreset === 'string' ? ent.isPreset : ent.reward || ent.id);
  const entitySpriteId = ent.isPreset ? presetItemId : (ent.spriteId || ent.id);
  const entitySpriteSrc = ent.spriteSrc || (ent.isPreset ? rewardItem?.spriteSrc : undefined);
  const isMinerSprite = !ent.isPreset && !isRock && !isChasm && (entitySpriteId === 'miner' || entitySpriteId.startsWith('miner_'));
  const vaultReqEmojis = (ent.requires || []).map(
    id => level.items.find(i => i.id === id)?.emoji || '❓'
  );
  const isVerticalCollar = rockBounds?.orientation === 'vertical';
  const worldHeight = puzzle?.geometry?.worldHeight;

  const rockWidthPct = rockBounds ? (toCssX(rockBounds.xRight) - toCssX(rockBounds.xLeft)) : 0;
  const entityStyle: CSSProperties = (isGatekeeperRock && rockBounds) ? (
    isVerticalCollar && worldHeight && rockBounds.yTop != null && rockBounds.yBottom != null ? {
      left: `${toCssX(rockBounds.xLeft)}%`,
      top: `${toCssY(rockBounds.yTop)}%`,
      width: `${Math.max(toCssX(4), rockWidthPct)}%`,
      height: `${((rockBounds.yBottom - rockBounds.yTop) / worldHeight) * 100}%`,
      zIndex: entZ,
      transform: `rotate(${visualRotation}deg)`
    } : {
      left: `${toCssX(rockBounds.xLeft)}%`,
      top: `${toCssY(visualY)}%`,
      width: `${rockWidthPct}%`,
      zIndex: entZ,
      transform: `translate(0%, -50%) rotate(${visualRotation}deg)`
    }
  ) : {
    left: `${toCssX(visualX)}%`,
    top: `${toCssY(visualY)}%`,
    zIndex: entZ,
    transform: `translate(-50%, -50%) rotate(${visualRotation}deg)`
  };

  const GatekeeperProp = level.GatekeeperPropComponent;

  // Orient guarded reward item symmetrically from true center, scaled to creature sprite width
  const rewardSide = visualX > worldWidth / 2 ? 'left' : 'right';
  const rewardSizeKey =
    ent.emoji === '🧌'
      ? 'troll'
      : (ent.isGatekeeper || isGoal)
        ? 'gatekeeper'
        : isMinerSprite
          ? 'miner'
          : 'standard';
  const REWARD_OFFSET_CLASSES = {
    standard: {
      left: { idle: '-translate-x-[5.8cqw]', selected: '-translate-x-[7.2cqw]' },
      right: { idle: 'translate-x-[5.8cqw]', selected: 'translate-x-[7.2cqw]' }
    },
    miner: {
      left: { idle: '-translate-x-[7.2cqw]', selected: '-translate-x-[8.6cqw]' },
      right: { idle: 'translate-x-[7.2cqw]', selected: 'translate-x-[8.6cqw]' }
    },
    gatekeeper: {
      left: { idle: '-translate-x-[7.8cqw]', selected: '-translate-x-[9.2cqw]' },
      right: { idle: 'translate-x-[7.8cqw]', selected: 'translate-x-[9.2cqw]' }
    },
    troll: {
      left: { idle: '-translate-x-[8.8cqw]', selected: '-translate-x-[10.2cqw]' },
      right: { idle: 'translate-x-[8.8cqw]', selected: 'translate-x-[10.2cqw]' }
    }
  } as const;
  const rewardOffsetClass = REWARD_OFFSET_CLASSES[rewardSizeKey][rewardSide][isSelected ? 'selected' : 'idle'];

  const activeSegIdx =
    segmentedRock && selectedRockSegment?.entityId === ent.id
      ? selectedRockSegment.segmentIndex
      : null;
  const activeSegSpec =
    activeSegIdx !== null
      ? (ent.rockSegments?.find(s => s.index === activeSegIdx) || null)
      : null;
  const activeSegRewardItem = activeSegSpec?.reward
    ? level.items.find(i => i.id === activeSegSpec.reward)
    : null;
  const segTooltipLeftPct =
    segmentedRock && activeSegIdx !== null && !isVerticalCollar
      ? ((activeSegIdx + 0.5) / Math.max(1, ent.rockSegments?.length || 4)) * 100
      : null;
  const effectiveRockRewardItem = segmentedRock ? activeSegRewardItem : rewardItem;

  const aquaticPresetBadge = isAquaticLevel && ent.isPreset ? (
    <div className="animate-bob">
      <div className={bodyCarriesShadow ? 'drop-shadow-xl' : ''}>
        <div className="w-11 h-11 rounded-full bg-amber-950/75 border-2 border-amber-300/70 flex items-center justify-center text-2xl shadow-[0_0_12px_rgba(251,191,36,0.5)]">
          <SpriteIcon
            id={entitySpriteId}
            spriteSrc={entitySpriteSrc}
            emoji={ent.emoji || rewardItem?.emoji}
          />
        </div>
      </div>
    </div>
  ) : null;

  return (
    <div data-testid={`entity-${ent.id}`} onClick={(e) => handleInteract(ent, e)} className={wrapperClasses} style={entityStyle}>
      <div className={`relative ${isGatekeeperRock ? 'w-full h-full flex items-center justify-center' : ''}`}>
        {inInkFog && (
          <div className="absolute inset-0 -top-4 left-1/2 -translate-x-1/2 z-[180] flex items-center justify-center pointer-events-none">
            <InkCloudSVG />
          </div>
        )}

        {(!isDefeated || (segmentedRock && hasIntactSegments)) && isSelected && !ent.isPreset && !inInkFog && !sectionedPortal && (
          <div
            className={`pointer-events-auto absolute ${tooltipY} ${segTooltipLeftPct !== null ? '' : tooltipAlign} ${isGiantOctopus ? 'z-[170]' : 'z-[100]'}`}
            style={segTooltipLeftPct !== null ? { left: `${segTooltipLeftPct}%`, transform: 'translateX(-50%)' } : undefined}
          >
            <div dir="ltr" className={`relative bg-white border-2 border-stone-800 rounded-2xl px-3 py-1.5 flex items-center shadow-xl text-lg font-bold animate-bounce gap-1 ${Object.keys(groupedReqs).length >= 4 ? 'flex-wrap justify-center max-w-[78cqw]' : 'whitespace-nowrap'}`}>
              {ent.id === 'final_gate' ? (
                <>
                  <SpriteIcon id="key" emoji="🔑" className="emoji-shadow" />
                  <span className="text-sm font-black text-amber-600 shadow-none ml-1">x3</span>
                </>
              ) : isRock ? (
                <>
                  <SpriteIcon id="pickaxe" emoji="⛏️" className="emoji-shadow" />
                  <span className="text-sm font-black text-amber-600 shadow-none ml-1">
                    x{segmentedRock ? 1 : remainingPhases}
                  </span>
                  {effectiveRockRewardItem && (
                    <span className="flex items-center gap-1 ml-1 text-sm font-black text-stone-700" style={{ textShadow: 'none' }}>
                      <span>➔</span>
                      <SpriteIcon
                        id={effectiveRockRewardItem.spriteId || effectiveRockRewardItem.id}
                        spriteSrc={effectiveRockRewardItem.spriteSrc}
                        emoji={effectiveRockRewardItem.emoji}
                      />
                    </span>
                  )}
                </>
              ) : isChasm ? (
                <>
                  <SpriteIcon id="rope" emoji="🪢" className="emoji-shadow" />
                  <span className="text-sm font-black text-amber-600 shadow-none ml-1">x1</span>
                </>
              ) : isMurkyFar ? (
                <span className="flex items-center gap-1 text-sky-900 text-base font-black">
                  <span>🤿</span>
                  <span>❓</span>
                </span>
              ) : (
                <>
                  {level.id === 'underwater' && isWitch && isTransformed && hasReturnReqs && !hasDeepTreasure && (
                    <span className="emoji-shadow mr-1 inline-flex items-center gap-1" title={dict.items?.crown || 'Sunken Crown'}>
                      <SpriteIcon id="crown" emoji="👑" />
                      <span>+</span>
                    </span>
                  )}
                  {Object.entries(groupedReqs).map(([reqId, count], i, arr) => {
                    const reqItem = level.items.find(item => item.id === reqId);
                    const isReusableTool = Boolean(ent.keepRequires?.includes(reqId));
                    const reqTitle = isReusableTool
                      ? `${dict.items?.[reqId] || reqId} (♻️)`
                      : (dict.items?.[reqId] || reqId);
                    return (
                      <Fragment key={reqId}>
                        <span
                          className={`flex items-center gap-1 emoji-shadow ${isReusableTool ? 'px-1 py-0.5 rounded-lg bg-emerald-100/90 ring-1 ring-emerald-500' : ''}`}
                          title={reqTitle}
                        >
                          {count > 1 && <span className="text-sm font-black text-amber-600" style={{ textShadow: 'none' }}>{count}x</span>}
                          <SpriteIcon
                            id={reqItem?.spriteId || reqId}
                            spriteSrc={reqItem?.spriteSrc}
                            emoji={reqItem?.emoji || '❓'}
                            alt={dict.items?.[reqId] || reqId}
                          />
                          {isReusableTool && (
                            <span className="text-[10px] font-black text-emerald-700 leading-none" style={{ textShadow: 'none' }}>♻️</span>
                          )}
                        </span>
                        {i < arr.length - 1 && <span className="text-sm mx-1 text-stone-500 font-black">{effectiveTooltipReqType === 'AND' ? '&' : dict.or}</span>}
                      </Fragment>
                    );
                  })}
                  {isWitch && !isTransformed && level.id === 'underwater' && (
                    <span className="text-sm font-black text-purple-700 ml-1" style={{ textShadow: 'none' }}>
                      {hasUnlockedMerman ? '✨ ➔ 🧜‍♂️' : '➔ 🧜‍♂️'}
                    </span>
                  )}
                  {isWitch && isTransformed && level.id === 'underwater' && !hasReturnReqs && (
                    <span className="text-sm font-black text-cyan-700 ml-1" style={{ textShadow: 'none' }}>🧜‍♂️ ✓</span>
                  )}
                  {isWitch && isTransformed && (level.id !== 'underwater' || hasReturnReqs) && (
                    <span className="text-sm font-black text-emerald-700 ml-1" style={{ textShadow: 'none' }}>➔ 🤠</span>
                  )}
                  {level.id === 'underwater' && !isGoal && !isWitch && ent.id === 'dolphin_1' && (
                    <span className="flex items-center gap-1 ml-1 text-sm font-black text-sky-900" style={{ textShadow: 'none' }}>
                      <span>➔</span>
                      <span className="text-base">{visualY > 40 ? '⬆️' : '⬇️'}</span>
                    </span>
                  )}
                  {(isAquaticLevel || (!isBuried && rewardCount > 1) || ent.containerType === 'ore_vein') && !isGoal && !isWitch && rewardItem && (
                    <span className="flex items-center gap-1 ml-1 text-sm font-black text-sky-900" style={{ textShadow: 'none' }}>
                      <span>➔</span>
                      <span className="emoji-shadow text-lg flex items-center">
                        {isBuried ? '❓' : (
                          <SpriteIcon
                            id={rewardItem.spriteId || rewardItem.id}
                            spriteSrc={rewardItem.spriteSrc}
                            emoji={rewardItem.emoji}
                            alt={dict.items?.[rewardItem.id] || rewardItem.name}
                          />
                        )}
                      </span>
                      {!isBuried && rewardCount > 1 && <span className="text-sm font-black text-amber-600">x{rewardCount}</span>}
                    </span>
                  )}
                </>
              )}
              <div className={`absolute ${arrowY} ${segTooltipLeftPct !== null ? 'left-1/2 -translate-x-1/2' : arrowAlign} w-3 h-3 bg-white border-stone-800 rotate-45`}></div>
            </div>
          </div>
        )}

        {isAlerting && alertReason === 'inventory_full' && (
          <div className="absolute -top-12 left-1/2 -translate-x-1/2 z-[200] pointer-events-none animate-bounce flex flex-col items-center">
            <div className="bg-amber-500 text-stone-900 border-2 border-amber-200 rounded-full px-2.5 py-0.5 shadow-2xl flex items-center gap-1 text-sm font-black whitespace-nowrap">
              <span>🎒</span>
              <span className="text-red-700 text-xs font-black">✕</span>
            </div>
            <div className="w-2 h-2 bg-amber-500 border-b-2 border-r-2 border-amber-200 rotate-45 -mt-1" />
          </div>
        )}

        <div className={`relative ${isGatekeeperRock ? 'w-full h-full flex items-center justify-center' : ''} ${inInkFog ? 'opacity-20 blur-[2px]' : ''}`}>
          {ent.isGatekeeper && !isRock && !isChasm && !isCurrent && GatekeeperProp && (
            <GatekeeperProp isBlocking={!isDefeated} isAlerting={isAlerting} />
          )}

          <div className={`relative ${isGatekeeperRock ? 'w-full h-full flex items-center justify-center' : ''} transition-all duration-700 ease-in-out ${
            (!isRock && !isChasm && !isCurrent && ent.isGatekeeper && isDefeated && ent.id !== 'marooned_spirit') 
              ? 'translate-x-12 translate-y-6 rotate-12 opacity-60 grayscale' 
              : (!isRock && !isChasm && !isCurrent && !isGiantOctopus && !isSearchableContainer && !isMermaid && isDefeated && ent.id !== 'dolphin_1' && ent.id !== 'sea_witch' && ent.id !== 'zen_cairn' && ent.id !== 'marooned_spirit' && !ent.id.startsWith('timber_tree') && !isOrchardAppleTree && ent.id !== 'raft_dock' && ent.id !== 'waterfall_ledge' && ent.id !== 'hidden_cavern' && ent.id !== 'raft_outlet') 
                ? DEFEATED_FADE
                : ''
          }`}>

            {(!isAquaticLevel || isCrab || (level.id === 'shipwreck_v2' && ent.id.startsWith('octopus'))) && !isGoal && !ent.isRepeatable && !ent.isPreset && !isRock && ent.containerType !== 'ore_vein' && !ent.id.startsWith('timber_tree') && (
              isClam ? (
                (!isDefeated && rewardItem && isBuried && isSelected) ? (
                  <div className="absolute -top-6 left-1/2 -translate-x-1/2 text-[7cqw] drop-shadow-md pointer-events-none z-20 animate-bounce">❓</div>
                ) : null
              ) : (!isDefeated && rewardItem && isBuried) ? (
                <>
                  <div className={`absolute top-0 left-0 text-[9cqw] drop-shadow-md pointer-events-none transition-all duration-500 ease-out ${visualX > 50 ? '-translate-x-12' : 'translate-x-12'} translate-y-2 scale-90 opacity-90 -z-20`}>🕳️</div>
                  <div className={`absolute top-0 left-0 text-[9cqw] drop-shadow-md pointer-events-none transition-all duration-500 ease-out ${isSelected ? `${visualX > 50 ? '-translate-x-16' : 'translate-x-16'} -translate-y-4 rotate-12 scale-110 z-0 opacity-100` : `${visualX > 50 ? '-translate-x-12' : 'translate-x-12'} translate-y-2 scale-0 opacity-0 -z-10`}`}>❓</div>
                </>
              ) : (!isDefeated && rewardItem && !isBuried) ? (
                <div
                  data-testid="guarded-reward-center"
                  className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none z-0"
                >
                  <div
                    data-testid="guarded-reward-offset"
                    className={`transition-all duration-500 ease-out ${rewardOffsetClass} ${isSelected ? '-translate-y-[2.2cqw] rotate-12 scale-110' : 'translate-y-[0.5cqw] rotate-0 scale-90 opacity-95'}`}
                  >
                    <div className={`${(isSelected || isCrab) ? '' : 'animate-bob'} ${level.id === 'sweet_alien_planet' && ent.id === 'water_alien' ? 'translate-y-[26px]' : ''}`}>
                      <div className="drop-shadow-md">
                        {isMurkyFar ? (
                          <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-sky-950/80 border border-cyan-400/50 flex items-center justify-center text-sm sm:text-base text-cyan-200 shadow-md">
                            ❓
                          </div>
                        ) : (
                          <span className="relative text-[8.2cqw] leading-none flex items-center justify-center">
                            <SpriteIcon
                              id={rewardItem.spriteId || rewardItem.id}
                              spriteSrc={rewardItem.spriteSrc}
                              emoji={rewardItem.emoji}
                              alt={dict.items?.[rewardItem.id] || rewardItem.name}
                            />
                            {rewardCount > 1 && (
                              <span
                                data-testid="reward-count-badge"
                                className={`absolute -bottom-1 ${rewardSide === 'left' ? '-left-3' : '-right-3'} bg-amber-500 text-stone-950 border border-stone-900 rounded-full px-1.5 py-0 text-[10px] sm:text-xs font-black leading-tight shadow`}
                              >
                                x{rewardCount}
                              </span>
                            )}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              ) : null
            )}

            <div className={`${bodyCarriesShadow ? '' : 'drop-shadow-xl'} relative z-10 ${
              ent.emoji === '🧌' 
                ? 'text-[18cqw]' 
                : (isRock || isChasm || ent.isExtraRock) 
                  ? (rockBounds ? 'w-full h-full' : ((ent.size || (ent.isGatekeeper ? 'large' : 'small')) === 'small' ? 'w-[20cqw] text-[20cqw]' : (ent.size || (ent.isGatekeeper ? 'large' : 'small')) === 'medium' ? 'w-[28cqw] text-[28cqw]' : 'w-[36cqw] text-[36cqw]')) 
                  : ent.id === 'zen_cairn'
                    ? 'text-[16cqw]'
                    : ent.isGatekeeper || (isGoal && ent.id !== 'marooned_spirit')
                      ? 'text-[15cqw]'
                      : isMinerSprite
                        ? 'text-[12.5cqw]'
                        : 'text-[9.5cqw]'
            }`}>
              {isChasm ? (
                <div className={`flex justify-center items-center w-full h-full ${!isDefeated ? 'cursor-pointer' : 'pointer-events-none'}`}>
                  {level.ChasmComponent ? (
                    <level.ChasmComponent
                      isDefeated={isDefeated}
                      isAlerting={isAlerting}
                      isBridging={Boolean(bridgingChasmIds?.[ent.id])}
                      isSelected={isSelected}
                      orientation={rockBounds?.orientation || 'horizontal'}
                      seed={ent.id}
                      heroPos={displayPlayerPos}
                      yNode={ent.y}
                      nodeX={ent.x}
                      boundsOverride={ent.collarBounds || null}
                      geometry={puzzle?.geometry || null}
                      yScale={effectiveYScale}
                    />
                  ) : (
                    <div className={`w-full h-4 rounded border border-stone-900 ${isDefeated ? 'bg-amber-700/90' : 'bg-black/95'}`} />
                  )}
                </div>
              ) : (isRock || ent.isExtraRock) ? (
                <div className={`flex justify-center items-center transition-transform w-full ${rockBounds ? 'h-full' : ''} ${isRock && !isDefeated ? 'cursor-pointer' : 'pointer-events-none'}`}>
                  {level.RockComponent ? (
                    <level.RockComponent 
                      isDefeated={isDefeated} 
                      isAlerting={isAlerting} 
                      isSqueezeAlert={isAlerting && alertReason === 'squeeze'}
                      isBreaking={Boolean(breakingRockIds[ent.id])} 
                      isCracking={Boolean(crackingRockIds[ent.id])}
                      maxPhases={maxPhases}
                      phaseProgress={phaseProgress}
                      peekable={Boolean(ent.peekable)}
                      isVaultBoulder={ent.id === 'vault_rock' && level.id !== 'underground'}
                      embeddedRewardEmoji={isRock && !segmentedRock && rewardItem ? rewardItem.emoji : null}
                      embeddedRewardId={isRock && !segmentedRock && rewardItem ? (rewardItem.spriteId || rewardItem.id) : null}
                      embeddedRewardSpriteSrc={isRock && !segmentedRock && rewardItem ? rewardItem.spriteSrc : null}
                      rockSegments={segmentedRock ? ent.rockSegments : null}
                      brokenSegmentIndices={brokenSegmentIndices}
                      breakingSegmentIndex={breakingSegmentIndex}
                      requiredAdjacent={ent.requiredAdjacent}
                      itemDefs={level.items}
                      onSegmentClick={segmentedRock ? (segIdx: number, ev: MouseEvent) => handleInteract(ent, ev, segIdx) : undefined}
                      seed={ent.id} 
                      size={ent.size || (ent.isGatekeeper ? 'large' : 'small')} 
                      heroPos={displayPlayerPos}
                      yNode={ent.y}
                      nodeX={ent.x}
                      boundsOverride={ent.collarBounds || null}
                      geometry={puzzle?.geometry || null}
                      yScale={effectiveYScale}
                    />
                  ) : (
                    <span className="text-[1.2em] drop-shadow-md">🪨</span>
                  )}
                </div>
              ) : isCurrent && isDefeated ? (
                <div className="text-[9cqw] opacity-0 scale-0 transition-all duration-500">🌀</div>
              ) : isCurrent && !isDefeated ? (
                <div className={`text-[12cqw] animate-spin-slow ${isAlerting ? 'animate-troll-mad text-red-500' : 'text-cyan-400'}`}>🌀</div>
              ) : (
                <div className={`${ent.filterClass || ''} ${isFlipped ? 'scale-x-[-1]' : ''} ${isAnimating ? 'animate-dog-dig' : ''} ${isAlerting && !ent.isPreset ? 'animate-troll-mad' : ''}`}>
                  {isAlerting && !ent.isPreset && !isSearchableContainer ? (
                    alertReason === 'inventory_full' ? '🎒' :
                    (ent.id.startsWith('mermaid') ? '🥺' : '😡')
                  ) : isAlerting && !isSearchableContainer ? (
                    alertReason === 'inventory_full' ? '🎒' : '🚫'
                  ) : level.id === 'underwater' ? (
                    ent.id === 'sea_witch' ? (
                      <SeaWitchGrottoSVG
                        isTransformed={isTransformed}
                        hasDeepTreasure={hasDeepTreasure}
                        returnRelicId={returnRelicItem?.spriteId || returnRelicId}
                        returnRelicEmoji={returnRelicEmoji}
                        emoji={ent.emoji}
                        spriteSrc={ent.spriteSrc}
                        isCastingMagic={isMagicAnimating}
                        carriesEntityShadow={bodyCarriesShadow}
                      />
                    ) : ent.id === 'giant_octopus' ? (
                      <GiantOctopusBreachSVG
                        isDefeated={isDefeated}
                        isAlerting={isAlerting}
                        isMurkyFar={isMurkyFar}
                        carriesEntityShadow={bodyCarriesShadow}
                      />
                    ) : ent.id === 'sunken_vault' ? (
                      <SunkenVaultSVG
                        reqEmojis={vaultReqEmojis}
                        isDefeated={isDefeated}
                        isAlerting={isAlerting}
                        isMurkyFar={isMurkyFar}
                      />
                    ) : ent.isPreset === 'sand_mound' ? (
                      <SeabedSandMoundSVG
                        rewardId={!isDefeated ? (rewardItem?.spriteId || rewardItem?.id) : null}
                        rewardSpriteSrc={!isDefeated ? rewardItem?.spriteSrc : null}
                        rewardEmoji={!isDefeated ? (rewardItem?.emoji || ent.emoji) : null}
                        isDefeated={isDefeated}
                        isMurkyFar={isMurkyFar}
                      />
                    ) : ent.isPreset === 'kelp' ? (
                      <InteractiveKelpSVG variant="harvest" carriesEntityShadow={bodyCarriesShadow} />
                    ) : ent.isPreset ? (
                      aquaticPresetBadge
                    ) : isElevator ? (
                      <div className="relative flex flex-col items-center">
                        <div
                          data-testid="dolphin-sprite"
                          style={!isCustomEntity && !isAnimating ? { animationPlayState: isSelected ? 'paused' : 'running' } : undefined}
                          className={`relative w-[18cqw] h-[18cqw] flex items-center justify-center text-[12cqw] font-sans ${
                            !isCustomEntity && !isAnimating
                              ? (visualY > 40 ? 'animate-dolphin-idle' : 'animate-dolphin-playful')
                              : ''
                          } ${isAlerting ? 'animate-troll-mad' : ''}`}
                        >
                          <span className={`inline-block ${bodyCarriesShadow ? 'drop-shadow-xl' : ''}`}>
                            <span className="inline-block drop-shadow-2xl">
                              <span className={!isCustomEntity ? 'inline-block scale-x-[-1]' : 'inline-block'}>
                                <SpriteIcon id="dolphin" spriteSrc={ent.spriteSrc} emoji={ent.emoji} />
                              </span>
                            </span>
                          </span>
                        </div>
                      </div>
                    ) : isMermaid ? (
                      <div
                        data-testid={`mermaid-orbit-${ent.id}`}
                        className={ent.orbit ? 'animate-mermaid-orbit-x' : ''}
                        style={{
                          '--orbit-rx': `${(ent.orbit?.rx ?? 18) * 0.72}cqw`,
                          '--orbit-dur': `${ent.orbit?.duration ?? 8}s`,
                          '--orbit-delay': `${ent.orbit?.delay ?? 0}s`,
                          animationPlayState: (isSelected || isDefeated) ? 'paused' : 'running'
                        } as CSSCustomProperties}
                      >
                        <div
                          className={ent.orbit ? 'animate-mermaid-orbit-y' : ''}
                          style={{
                            '--orbit-ry': `${(ent.orbit?.ry ?? 8) * 0.65}cqw`,
                            '--orbit-dur': `${ent.orbit?.duration ?? 8}s`,
                            '--orbit-delay': `${ent.orbit?.delay ?? 0}s`,
                            animationPlayState: (isSelected || isDefeated) ? 'paused' : 'running'
                          } as CSSCustomProperties}
                        >
                          <div className={`flex items-center justify-center text-[11cqw] ${!isAnimating ? 'animate-mermaid-swim' : ''}`}>
                            <div className={bodyCarriesShadow ? 'drop-shadow-xl' : ''}>
                              <div className={`drop-shadow-xl transition-all duration-700 ease-in-out ${isDefeated ? DEFEATED_FADE : ''}`}>
                                <SpriteIcon id={entitySpriteId} spriteSrc={entitySpriteSrc} emoji={ent.emoji} />
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    ) : isClam ? (
                      <GiantClamSVG
                        isDefeated={isDefeated}
                        isBuried={isBuried}
                        isDigger={isDigger}
                        isGoal={isGoal}
                        isAlerting={isAlerting}
                        rewardId={!isDefeated && !isBuried ? (rewardItem?.spriteId || rewardItem?.id) : null}
                        rewardSpriteSrc={!isDefeated && !isBuried ? rewardItem?.spriteSrc : null}
                        rewardEmoji={!isDefeated && !isBuried ? rewardItem?.emoji : null}
                        rewardCount={rewardCount}
                        isMurkyFar={isMurkyFar}
                      />
                    ) : isCrab ? (
                      <SpriteIcon id={entitySpriteId} spriteSrc={entitySpriteSrc} emoji={ent.emoji} />
                    ) : (
                      <SpriteIcon id={entitySpriteId} spriteSrc={entitySpriteSrc} emoji={ent.emoji} />
                    )
                  ) : (level.id === 'shipwreck' || level.id === 'shipwreck_v2') ? (
                    ent.id === 'sea_witch' ? (
                      <ShipwreckWitchSVG
                        isTransformed={isTransformed}
                        reqEmojis={vaultReqEmojis}
                        emoji={ent.emoji}
                        spriteSrc={ent.spriteSrc}
                        isCastingMagic={isMagicAnimating}
                      />
                    ) : ent.id === 'captains_chest' ? (
                      <CaptainsTreasureSVG
                        isDefeated={isDefeated}
                        isTransformed={isTransformed}
                        isAlerting={isAlerting}
                        reqEmojis={vaultReqEmojis}
                        tiltDeg={level.id === 'shipwreck_v2' ? 22 : 0}
                      />
                    ) : ent.id === 'marooned_spirit' ? (
                      <div
                        data-testid="marooned-spirit"
                        className={`relative flex items-center justify-center ${
                          isDefeated
                            ? 'pointer-events-none animate-ghost-ascend'
                            : isAlerting
                              ? 'animate-troll-mad'
                              : ''
                        }`}
                      >
                        {!isDefeated && (
                          <div
                            data-testid="marooned-spirit-glow"
                            aria-hidden="true"
                            className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[18cqw] h-[18cqw] rounded-full pointer-events-none -z-10 animate-pulse drop-shadow-xl"
                            style={{
                              background:
                                'radial-gradient(circle, rgba(186,230,253,0.72) 0%, rgba(103,232,249,0.34) 48%, rgba(34,211,238,0) 76%)'
                            }}
                          />
                        )}
                        <span
                          className={`inline-block ${isDefeated ? '' : 'animate-bob'}`}
                        >
                          <span className={`inline-block ${bodyCarriesShadow ? 'drop-shadow-xl' : ''}`}>
                            <span className="inline-block drop-shadow-[0_0_14px_rgba(125,211,252,0.85)]">
                              {ent.emoji || '👻'}
                            </span>
                          </span>
                        </span>
                        {isDefeated && (
                          <>
                            <span
                              aria-hidden="true"
                              className="absolute -bottom-1 left-0 text-[3.5cqw] pointer-events-none animate-ghost-wisp"
                              style={{ '--wisp-dx': '-3cqw', animationDelay: '0ms' } as CSSCustomProperties}
                            >
                              ✨
                            </span>
                            <span
                              aria-hidden="true"
                              className="absolute -bottom-2 left-1/2 -translate-x-1/2 text-[3cqw] pointer-events-none animate-ghost-wisp"
                              style={{ '--wisp-dx': '2cqw', animationDelay: '180ms' } as CSSCustomProperties}
                            >
                              ✨
                            </span>
                            <span
                              aria-hidden="true"
                              className="absolute -bottom-1 right-0 text-[3.5cqw] pointer-events-none animate-ghost-wisp"
                              style={{ '--wisp-dx': '4cqw', animationDelay: '320ms' } as CSSCustomProperties}
                            >
                              ✨
                            </span>
                          </>
                        )}
                      </div>
                    ) : ent.isPreset === 'sand_mound' ? (
                      <SeabedSandMoundSVG
                        rewardId={!isDefeated ? (rewardItem?.spriteId || rewardItem?.id) : null}
                        rewardSpriteSrc={!isDefeated ? rewardItem?.spriteSrc : null}
                        rewardEmoji={!isDefeated ? (rewardItem?.emoji || ent.emoji) : null}
                        isDefeated={isDefeated}
                        isMurkyFar={isMurkyFar}
                      />
                    ) : ent.isPreset === 'kelp' ? (
                      <InteractiveKelpSVG variant="harvest" carriesEntityShadow={bodyCarriesShadow} />
                    ) : ent.isPreset ? (
                      aquaticPresetBadge
                    ) : isClam ? (
                      <GiantClamSVG
                        isDefeated={isDefeated}
                        isBuried={isBuried}
                        isDigger={isDigger}
                        isGoal={isGoal}
                        isAlerting={isAlerting}
                        rewardId={!isDefeated && !isBuried ? (rewardItem?.spriteId || rewardItem?.id) : null}
                        rewardSpriteSrc={!isDefeated && !isBuried ? rewardItem?.spriteSrc : null}
                        rewardEmoji={!isDefeated && !isBuried ? rewardItem?.emoji : null}
                        rewardCount={rewardCount}
                        isMurkyFar={isMurkyFar}
                      />
                    ) : isCrab ? (
                      <SpriteIcon id={entitySpriteId} spriteSrc={entitySpriteSrc} emoji={ent.emoji} />
                    ) : (
                      <SpriteIcon id={entitySpriteId} spriteSrc={entitySpriteSrc} emoji={ent.emoji} />
                    )
                  ) : ent.isExit ? (
                    <AbyssalExitSVG
                      label={dict.deeperCaveExit || dict.exit}
                      isAlerting={isAlerting}
                      isDefeated={isDefeated}
                    />
                  ) : ent.containerType === 'crate' ? (
                    <MineCrateSVG
                      rewardId={!isDefeated ? (rewardItem?.spriteId || rewardItem?.id || (typeof ent.isPreset === 'string' && ent.isPreset !== 'empty_crate' ? ent.isPreset : undefined)) : undefined}
                      rewardEmoji={!isDefeated ? (rewardItem?.emoji || (ent.reward ? ent.emoji : undefined)) : undefined}
                      rewardSpriteSrc={!isDefeated ? (rewardItem?.spriteSrc || entitySpriteSrc) : undefined}
                      isAlerting={isAlerting}
                      isSelected={isSelected}
                      isAnimating={isAnimating}
                      isOpened={isContainerOpened}
                      isDefeated={isDefeated}
                    />
                  ) : ent.containerType === 'mound' ? (
                    <DirtMoundSVG
                      rewardId={!isDefeated ? (rewardItem?.spriteId || rewardItem?.id || (typeof ent.isPreset === 'string' ? ent.isPreset : undefined)) : undefined}
                      rewardEmoji={!isDefeated ? (rewardItem?.emoji || (ent.reward ? ent.emoji : undefined)) : undefined}
                      rewardSpriteSrc={!isDefeated ? (rewardItem?.spriteSrc || entitySpriteSrc) : undefined}
                      isAlerting={isAlerting}
                      isSelected={isSelected}
                      isAnimating={isAnimating}
                      isOpened={isContainerOpened}
                      isDefeated={isDefeated}
                    />
                  ) : ent.containerType === 'ore_vein' ? (
                    <OreVeinSVG
                      rewardId={rewardItem?.spriteId || rewardItem?.id}
                      rewardEmoji={rewardItem?.emoji || ent.emoji}
                      rewardSpriteSrc={rewardItem?.spriteSrc || entitySpriteSrc}
                      isDefeated={isDefeated}
                      isAlerting={isAlerting}
                      isSelected={isSelected}
                      isAnimating={isAnimating}
                    />
                  ) : level.id === 'ninja_garden' && ent.id === 'zen_cairn' ? (
                    <ZenCairnSVG
                      maxPhases={maxPhases}
                      phaseProgress={phaseProgress}
                      isDefeated={isDefeated}
                      portalSections={ent.portalSections || []}
                      placedItems={ninjaPortalPlaced}
                      placedOrientations={ninjaPortalOrientations}
                      litBraziers={ninjaLitBraziers}
                      hideIndividualMatch={ninjaHidePortalMatch}
                      inspectedSectionIndex={inspectedPortalSection}
                      sputteringIndices={portalSputterIndices}
                      hasSelectedItem={hasSelectedItem}
                      mysticalAwakening={ninjaMysticalAwakening}
                      renderInspectExternally
                      onClickSection={(sectionIdx, e) => onPortalSectionClick?.(ent, sectionIdx, e)}
                      onRotateSection={(sectionIdx, e) => onPortalSectionRotate?.(ent, sectionIdx, e)}
                      onRemoveSection={(sectionIdx, e) => onPortalSectionRemove?.(ent, sectionIdx, e)}
                      onCloseInspect={onPortalCloseInspect}
                    />
                  ) : level.id === 'ninja_garden' && ent.id.startsWith('shrine_') ? (
                    <GardenSanctuarySVG
                      shrineId={ent.id}
                      isDefeated={isDefeated}
                      isAlerting={isAlerting}
                      mysticalAwakening={ninjaMysticalAwakening}
                    />
                  ) : level.id === 'ninja_garden' && ent.id.startsWith('ninja_') ? (
                    <MeditatingNinjaSVG
                      isDefeated={isDefeated}
                      hasPendingTrade={Boolean(ent.requires && ent.requires.length > 0 && !isDefeated)}
                      ninjaIndex={Math.max(0, (Number.parseInt(ent.id.replace('ninja_', ''), 10) || 1) - 1)}
                    />
                  ) : level.id === 'ninja_garden' && ent.id.startsWith('pickup_') ? (
                    <FloorPickupSVG
                      itemId={ent.reward || ''}
                      emoji={rewardItem?.emoji || ent.emoji || '✨'}
                      isShiny={Boolean(ent.isShiny)}
                      isDirectLit={ninjaDirectLit}
                      isIlluminated={Boolean(ninjaDirectLit || (ent.isShiny && (ninjaReflectionState?.lit ?? ninjaIlluminatedIds?.has(ent.id))))}
                      isNearHero={ninjaNearHero}
                      reflectionTint={ninjaReflectionState?.tint ?? null}
                      reflectionIntensity={ninjaReflectionState?.intensity ?? 0}
                      adaptRatio={ninjaAdaptRatio}
                    />
                  ) : level.id === 'home_village' && ent.id === 'forage_apple' ? (
                    <OrchardTreeSVG
                      isPicked={isDefeated}
                      isSelected={isSelected}
                      isAnimating={isAnimating}
                    />
                  ) : level.id === 'home_village' && ent.id.startsWith('timber_tree') ? (
                    <TimberTreeSVG
                      isDefeated={isDefeated}
                      isSelected={isSelected}
                      isAnimating={isAnimating}
                    />
                  ) : level.id === 'home_village' && ent.id === 'raft_dock' ? (
                    <RaftDockSVG
                      buildStage={riverRaftBuildStage}
                      isDefeated={isDefeated}
                      isSelected={isSelected}
                    />
                  ) : level.id === 'waterfall_cove' && ent.id === 'waterfall_ledge' ? (
                    <WaterfallLedgeSVG
                      isDefeated={isDefeated}
                      isSelected={isSelected}
                      isAnimating={isAnimating}
                    />
                  ) : level.id === 'waterfall_cove' && ent.id === 'hidden_cavern' ? (
                    <HiddenCavernSVG
                      isRevealed={unlockedZones.includes(2) && (inventory.includes('lantern') || defeated.includes('cave_dwarf') || isDefeated)}
                      isSelected={isSelected}
                      exitLabel={dict.exit || 'EXIT'}
                    />
                  ) : level.id === 'waterfall_cove' && ent.id === 'raft_outlet' ? (
                    <DamagedRaftOutletSVG
                      isRepaired={isDefeated}
                      isSelected={isSelected}
                    />
                  ) : level.id === 'sweet_alien_planet' ? (
                    <SweetAlienSprite
                      entityId={ent.id}
                      emoji={ent.emoji || rewardItem?.emoji}
                      isGoal={isGoal}
                      isDefeated={isDefeated}
                    />
                  ) : (
                    <div className={`relative inline-flex items-center justify-center ${ent.isPreset ? 'animate-bob' : ''}`}>
                      {level.id === 'underground' && ent.id?.startsWith('spider') && <SpiderWebAccentSVG />}
                      <SpriteIcon
                        id={entitySpriteId}
                        spriteSrc={entitySpriteSrc}
                        emoji={ent.emoji || rewardItem?.emoji}
                        sizeClassName={level.id === 'home_village' && !ent.isPreset ? 'w-[1.45em] h-[1.45em]' : undefined}
                      />
                    </div>
                  )}
                </div>
              )}
            </div>
            {level.id === 'sweet_alien_planet' && ent.id === 'water_alien' && (
              <div
                data-testid="water-alien-submersion-overlay"
                aria-hidden="true"
                className="absolute left-[-46px] right-[-46px] top-[52%] bottom-[-12px] pointer-events-none z-20 rounded-b-full overflow-hidden"
                style={{
                  background:
                    'linear-gradient(180deg, rgba(165, 243, 252, 0.42) 0%, rgba(56, 189, 248, 0.56) 35%, rgba(2, 132, 199, 0.62) 100%)',
                  borderTop: '2.5px solid rgba(255, 255, 255, 0.72)',
                  backdropFilter: 'blur(0.6px)',
                  boxShadow: 'inset 0 2px 6px rgba(255, 255, 255, 0.35)'
                }}
              >
                <div
                  className="absolute top-[18%] left-1/2 -translate-x-1/2 w-[78%] h-[10px] rounded-full"
                  style={{
                    borderTop: '1.5px solid rgba(255, 255, 255, 0.55)'
                  }}
                />
                <div
                  className="absolute top-[50%] left-1/2 -translate-x-1/2 w-[54%] h-[8px] rounded-full"
                  style={{
                    borderTop: '1.5px solid rgba(255, 255, 255, 0.38)'
                  }}
                />
              </div>
            )}
          </div>
        </div>
        {ent.isGatekeeper && isAlerting && alertReason !== 'squeeze' && (
          <div
            data-testid="gatekeeper-blocked-badge"
            className="absolute -bottom-5 bg-red-700 text-white text-sm font-black px-2 py-0.5 rounded-full border-2 border-red-200 shadow-md scale-110 z-30"
          >
            🚫
          </div>
        )}
        {isGoal && !ent.isExit && !isRock && !isDefeated && !isAlerting && level.id !== 'home_village' && level.id !== 'waterfall_cove' && !isAquaticLevel && level.id !== 'ninja_garden' && (
          <div className="absolute -bottom-6 left-1/2 transform -translate-x-1/2 text-purple-950 font-black tracking-widest text-lg drop-shadow-md z-30 bg-amber-100/80 px-2 rounded">
            {dict.exit}
          </div>
        )}
        {level.id === 'ninja_garden' && ent.id === 'zen_cairn' && (() => {
          const displayedPortalProgress =
            isDefeated
              ? maxPhases
              : ninjaHidePortalMatch
                ? Object.keys(ninjaPortalPlaced).length
                : phaseProgress;
          return (
            <div
              data-testid="moon-gate-exit-badge"
              className={`absolute -bottom-5 left-1/2 transform -translate-x-1/2 text-[2.8cqw] sm:text-xs font-bold px-2.5 py-0.5 rounded-full shadow-md whitespace-nowrap z-30 border ${
                isDefeated || (!ninjaHidePortalMatch && displayedPortalProgress >= maxPhases)
                  ? 'bg-cyan-950/95 border-cyan-300 text-cyan-100 shadow-[0_0_12px_rgba(34,211,238,0.65)]'
                  : 'bg-slate-950/90 border-cyan-300/60 text-cyan-100'
              }`}
            >
              {isDefeated || (!ninjaHidePortalMatch && displayedPortalProgress >= maxPhases)
                ? `✨ ${dict.exit} ✨`
                : `⛩️ ${dict.exit} · ${displayedPortalProgress}/${maxPhases}`}
            </div>
          );
        })()}
      </div>
    </div>
  );
});

export default GameEntity;
