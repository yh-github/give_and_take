import { useCallback, useRef, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import { ACTION_ANIM_MS } from '../../constants.ts';
import type { Action, SeaConfig } from '../../engine/index.ts';
import type { RiverRaftBuildStage } from '../../levels/home_village/components.tsx';
import { GARDEN_BRAZIERS } from '../../levels/ninja_garden/data.ts';
import type { RapidsResult } from '../../levels/waterfall_cove/WaterfallRapidsMiniGame.tsx';
import { buildFlyingRewardBurst } from '../../logic/rules.ts';
import type { TransformCinematicState } from '../WorldViewport.tsx';
import type { FlyingItemState, PathHistoryPoint, Point2D, PuzzleData } from '../../types/index.ts';

export interface UseVictoryCinematicsParams {
  puzzle: PuzzleData | null;
  sea: SeaConfig | null | undefined;
  scheduleTimeout: (fn: () => void, delayMs: number) => void;
  onVictory: ((outcome?: string) => void) | null | undefined;
  dispatch: (action: Action) => unknown;
  isVicRef: MutableRefObject<boolean>;
  isTransformedRef: MutableRefObject<boolean>;
  hasUnlockedMermanRef: MutableRefObject<boolean>;
  setIsVictorious: Dispatch<SetStateAction<boolean>>;
  setShowTrophy: Dispatch<SetStateAction<boolean>>;
  setShowVictoryMsg: Dispatch<SetStateAction<boolean>>;
  setWaterfallRapidsActive: Dispatch<SetStateAction<boolean>>;
  setWitchCameoPhase: Dispatch<SetStateAction<'idle' | 'descending' | 'casting' | 'entering'>>;
  setIsAnimatingLoot: Dispatch<SetStateAction<boolean>>;
  setCinematicZoom: Dispatch<SetStateAction<{ scale: number; worldX: number; worldY: number; durationMs?: number } | null>>;
  setIsMagicAnimating: Dispatch<SetStateAction<boolean>>;
  setTransformCinematic: Dispatch<SetStateAction<TransformCinematicState | null>>;
  setIsTransformed: Dispatch<SetStateAction<boolean>>;
  setHasUnlockedMerman: Dispatch<SetStateAction<boolean>>;
  setMoveDurationMs: Dispatch<SetStateAction<number>>;
  setTempPlayerPos: Dispatch<SetStateAction<PathHistoryPoint | null>>;
  setHeroEnteredShip: Dispatch<SetStateAction<boolean>>;
  setNinjaLightningActive: Dispatch<SetStateAction<boolean>>;
  setNinjaLightningIntensity: Dispatch<SetStateAction<number>>;
  setNinjaPortalCutsceneStage: Dispatch<SetStateAction<'idle' | 'awakening' | 'illuminating' | 'sucking' | 'flash'>>;
  setLitBraziers: Dispatch<SetStateAction<string[]>>;
  setRiverRaftCutsceneStage: Dispatch<SetStateAction<RiverRaftBuildStage>>;
  setFlyingItem: Dispatch<SetStateAction<FlyingItemState | null>>;
  setMassFlyingTreasures: Dispatch<SetStateAction<FlyingItemState[]>>;
}

/**
 * Owns victory triggers, level ending cinematics (Sea Witch cameo, Ninja Garden portal,
 * River Raft sailing, Strongroom chest burst), and flying-reward burst scheduling.
 */
export function useVictoryCinematics({
  puzzle,
  sea,
  scheduleTimeout,
  onVictory,
  dispatch,
  isVicRef,
  isTransformedRef,
  hasUnlockedMermanRef,
  setIsVictorious,
  setShowTrophy,
  setShowVictoryMsg,
  setWaterfallRapidsActive,
  setWitchCameoPhase,
  setIsAnimatingLoot,
  setCinematicZoom,
  setIsMagicAnimating,
  setTransformCinematic,
  setIsTransformed,
  setHasUnlockedMerman,
  setMoveDurationMs,
  setTempPlayerPos,
  setHeroEnteredShip,
  setNinjaLightningActive,
  setNinjaLightningIntensity,
  setNinjaPortalCutsceneStage,
  setLitBraziers,
  setRiverRaftCutsceneStage,
  setFlyingItem,
  setMassFlyingTreasures
}: UseVictoryCinematicsParams) {
  const massLootBurstIdRef = useRef(0);

  const triggerVictory = useCallback((outcome?: string) => {
    const alreadyWon = isVicRef.current;
    isVicRef.current = true;
    setIsVictorious(true);
    setShowTrophy(true);
    setShowVictoryMsg(true);
    if (!alreadyWon && onVictory) {
      onVictory(outcome);
    }
  }, [onVictory, isVicRef, setIsVictorious, setShowTrophy, setShowVictoryMsg]);

  const handleWaterfallRapidsComplete = useCallback((result: RapidsResult) => {
    setWaterfallRapidsActive(false);
    if (result.caughtBonusItems.length > 0) {
      // What does not fit washes up next to the camp (engine rule).
      dispatch({ type: 'collectRapidsItems', items: [...result.caughtBonusItems] });
    }
  }, [dispatch, setWaterfallRapidsActive]);

  const triggerUnderwaterGoalVictory = useCallback(() => {
    if (sea?.goalWitchCameo) {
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
  }, [
    sea,
    scheduleTimeout,
    triggerVictory,
    isTransformedRef,
    hasUnlockedMermanRef,
    setWitchCameoPhase,
    setIsAnimatingLoot,
    setCinematicZoom,
    setIsMagicAnimating,
    setTransformCinematic,
    setIsTransformed,
    setHasUnlockedMerman,
    setMoveDurationMs,
    setTempPlayerPos,
    setHeroEnteredShip
  ]);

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
  }, [
    scheduleTimeout,
    triggerVictory,
    setIsAnimatingLoot,
    setNinjaLightningActive,
    setNinjaLightningIntensity,
    setNinjaPortalCutsceneStage,
    setMoveDurationMs,
    setTempPlayerPos,
    setCinematicZoom,
    setLitBraziers,
    setHeroEnteredShip
  ]);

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
  }, [
    puzzle?.geometry?.homeVillageLayout,
    scheduleTimeout,
    triggerVictory,
    setIsAnimatingLoot,
    setRiverRaftCutsceneStage,
    setCinematicZoom,
    setMoveDurationMs,
    setTempPlayerPos
  ]);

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
  }, [scheduleTimeout, triggerVictory, setMassFlyingTreasures, setIsAnimatingLoot]);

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
  }, [scheduleTimeout, setFlyingItem, setMassFlyingTreasures]);

  return {
    massLootBurstIdRef,
    triggerVictory,
    handleWaterfallRapidsComplete,
    triggerUnderwaterGoalVictory,
    triggerNinjaGardenPortalVictory,
    triggerRiverRaftVictory,
    launchStrongroomChestFinale,
    launchFlyingReward
  };
}
