import React, { useMemo, type MouseEvent } from 'react';
import type { ObstacleSegment, Point2D, PuzzleEntity } from '../../types/index.ts';
import { isPointInVisibilityPolygon } from '../../logic/visibility.ts';
import {
  GARDEN_PROPS,
  GARDEN_SCREENS,
  HIDING_SPOTS,
  LOW_COVER_PROPS,
  WATER_BUFFALO_HERD,
  type HidingSpotSpec
} from './data.ts';
import {
  getNinjaEyeGlintStrength,
  getNinjaPeekPhase,
  getPointReflectionState,
  isHeroTooCloseToSpot,
  isPointInBrazierLight,
  type BrazierLightPolygon
} from './logic.ts';
import type { NinjaGardenSettings } from './presets.ts';
import { resolveNinjaVisualPose } from './pose.ts';
import { computeWorldLookDir } from './eyeAnchors.ts';
import { SpriteEyeOverlay, type EyeStyleId } from './eyeOverlays.tsx';
import { gardenYToZ } from './SceneryLayers.tsx';
import { WaterBuffaloSVG } from './sprites.tsx';

interface ActorLightProps {
  brazierPolygons: readonly BrazierLightPolygon[];
  sweepPolygon: readonly Point2D[] | null;
  lightningActive: boolean;
  obstacleSegments: readonly ObstacleSegment[];
  heroPos: Point2D;
  heroInLight: boolean;
  isDarkAdapted: boolean;
  settings: NinjaGardenSettings;
  eyeStyle: EyeStyleId;
  /** Milliseconds since the level opened; drives blinking. */
  timeMs: number;
}

/** Resting water buffalo herd with light-dependent shading and eye glints. */
export const BuffaloHerdLayer = React.memo(function BuffaloHerdLayer({
  brazierPolygons,
  sweepPolygon,
  lightningActive,
  obstacleSegments,
  heroPos,
  heroInLight,
  adaptRatio,
  isDarkAdapted,
  settings,
  eyeStyle,
  timeMs
}: ActorLightProps & { adaptRatio: number }) {
  // Precompute buffalo reflection & lighting outside tick-dependent blink math
  const buffaloStates = useMemo(() => {
    return WATER_BUFFALO_HERD.map(buf => {
      const refl = getPointReflectionState(
        buf,
        brazierPolygons,
        sweepPolygon,
        lightningActive,
        obstacleSegments,
        GARDEN_SCREENS,
        heroPos
      );
      const inBufSweep = Boolean(
        sweepPolygon && isPointInVisibilityPolygon({ x: buf.x, y: buf.y * GARDEN_SCREENS }, sweepPolygon)
      );
      const inDirectBeam =
        isPointInBrazierLight(buf, brazierPolygons, GARDEN_SCREENS) ||
        inBufSweep;
      const isLit = inDirectBeam || lightningActive;
      const isNearHero = isHeroTooCloseToSpot(heroPos, buf, GARDEN_SCREENS);
      return { buf, refl, inDirectBeam, isLit, isNearHero };
    });
  }, [brazierPolygons, sweepPolygon, lightningActive, obstacleSegments, heroPos]);

  return (
    <>
      {buffaloStates.map(({ buf, refl, inDirectBeam, isLit, isNearHero }, bIdx) => {
        const eyeCycleMs = settings.glintIntervalMs + bIdx * 480;
        const eyePhaseMs = (timeMs + buf.phaseOffsetMs) % eyeCycleMs;
        const blinkOn = lightningActive || eyePhaseMs < Math.min(eyeCycleMs * 0.82, settings.glintDurationMs * 1.15);
        // Option 7A: eyes never glow when directly lit by Tōrō/sweep, and never glow in darkness without a ray or lightning
        const eyeOpacity =
          !blinkOn || inDirectBeam
            ? 0
            : lightningActive
              ? 0.88
              : (heroInLight || isDarkAdapted) && refl.lit
                ? Math.max(0.74, refl.intensity)
                : 0;
        return (
          <React.Fragment key={buf.id}>
            <div
              data-testid={`garden-buffalo-${buf.id}`}
              data-lit={isLit ? 'true' : 'false'}
              className="absolute transform -translate-x-1/2 -translate-y-1/2 pointer-events-none"
              style={{ left: `${buf.x}%`, top: `${buf.y}%`, zIndex: gardenYToZ(buf.y) }}
            >
              <WaterBuffaloSVG scaleX={buf.scaleX} isLit={isLit} adaptRatio={adaptRatio} isNearHero={isNearHero} />
            </div>
            <div
              data-testid={`garden-buffalo-eyes-${buf.id}`}
              data-eye-opacity={eyeOpacity.toFixed(2)}
              className="absolute pointer-events-none"
              style={{
                left: `${buf.x}%`,
                top: `${buf.y}%`,
                width: '12.2cqw',
                height: '9.2cqw',
                transform: 'translate(-50%, -50%)',
                zIndex: 204
              }}
            >
              <SpriteEyeOverlay
                spriteFile="water_buffalo.png"
                boxWidthCqw={12.2}
                boxHeightCqw={9.2}
                flipX={buf.scaleX < 0}
                eyeStyle={eyeStyle}
                state={{
                  glintStrength: eyeOpacity,
                  bodyOpacity: 1,
                  isLit,
                  isBlinking: blinkOn,
                  tint: refl.tint,
                  lookDir: computeWorldLookDir(buf, heroPos, GARDEN_SCREENS),
                  phaseMs: timeMs + buf.phaseOffsetMs
                }}
              />
            </div>
          </React.Fragment>
        );
      })}
    </>
  );
});

/** Hidden ninjas: cover-occluded body, eye glints above the darkness, and the tappable spot. */
export const HiddenNinjasLayer = React.memo(function HiddenNinjasLayer({
  ninjaEntities,
  defeated,
  foundNinjaIds,
  surrenderingNinjaId,
  hidingSlots,
  hideUntilMap,
  spookedSpotId,
  spookReason,
  hintedSpotId,
  brazierPolygons,
  sweepPolygon,
  moonlightPoly,
  lightningActive,
  obstacleSegments,
  heroPos,
  heroInLight,
  isDarkAdapted,
  adaptationMoves,
  settings,
  eyeStyle,
  nowMs,
  timeMs,
  onCatchNinja
}: ActorLightProps & {
  ninjaEntities: readonly PuzzleEntity[];
  defeated: readonly string[];
  foundNinjaIds: readonly string[];
  surrenderingNinjaId: string | null;
  hidingSlots: Record<string, string>;
  hideUntilMap: Record<string, number>;
  spookedSpotId: string | null;
  spookReason: 'bright' | 'adapting' | 'hidden' | null;
  hintedSpotId: string | null;
  moonlightPoly: readonly Point2D[];
  adaptationMoves: number;
  nowMs: number;
  onCatchNinja: (ninja: PuzzleEntity, spot: HidingSpotSpec, e: MouseEvent) => void;
}) {
  // Ray casts depend on light and positions only, so blink ticks reuse them.
  const spotStates = useMemo(() => ninjaEntities.map((ninja, idx) => {
    const spotId = hidingSlots[ninja.id] || (ninja.hidingSpotId as string);
    const spot = HIDING_SPOTS.find(s => s.id === spotId) || HIDING_SPOTS[idx % HIDING_SPOTS.length];
    const scaledSpot = { x: spot.x, y: spot.y * GARDEN_SCREENS };
    return {
      spot,
      inBrazierLight: isPointInBrazierLight(spot, brazierPolygons, GARDEN_SCREENS),
      inSweepLight: Boolean(sweepPolygon && isPointInVisibilityPolygon(scaledSpot, sweepPolygon)),
      heroTooClose: isHeroTooCloseToSpot(heroPos, spot, GARDEN_SCREENS),
      eyeRefl: getPointReflectionState(
        spot,
        brazierPolygons,
        sweepPolygon,
        lightningActive,
        obstacleSegments,
        GARDEN_SCREENS,
        heroPos
      ),
      inMoonlight: moonlightPoly.length > 0 && isPointInVisibilityPolygon(scaledSpot, moonlightPoly)
    };
  }), [ninjaEntities, hidingSlots, brazierPolygons, sweepPolygon, lightningActive, obstacleSegments, heroPos, moonlightPoly]);

  return (
    <>
      {ninjaEntities.map((ninja, idx) => {
        if (foundNinjaIds.includes(ninja.id) || defeated.includes(ninja.id)) return null;
        if (surrenderingNinjaId === ninja.id) return null;

        const { spot, inBrazierLight, inSweepLight, heroTooClose, eyeRefl, inMoonlight } = spotStates[idx];
        const parentProp = GARDEN_PROPS.find(p => p.id === spot.propId);
        const parentLowCover = LOW_COVER_PROPS.find(p => p.id === spot.propId);

        let zIdx = gardenYToZ(spot.y) - 1;
        if (parentProp) {
          zIdx = spot.method === 'canopy_perch'
            ? gardenYToZ(parentProp.y) + 1
            : gardenYToZ(parentProp.y) - 1;
        } else if (parentLowCover) {
          zIdx = gardenYToZ(parentLowCover.y) - 1;
        }

        const isSpooked = spookedSpotId === spot.id;
        const isHinted = hintedSpotId === spot.id;

        const peekPhase = getNinjaPeekPhase(
          ninja.id,
          spot,
          nowMs,
          hideUntilMap[ninja.id] || 0,
          inBrazierLight,
          settings.glintDurationMs + 1450,
          settings.glintIntervalMs,
          inSweepLight,
          heroTooClose
        );

        const pose = resolveNinjaVisualPose(
          spot,
          peekPhase.state,
          peekPhase.progress,
          false,
          {
            inMoonlight,
            isDarkAdapted,
            nearHero: heroTooClose,
            lightningActive,
            reflectionLit: eyeRefl.lit,
            reflectionTint: eyeRefl.tint
          },
          idx
        );

        const eyeCycleMs = settings.glintIntervalMs + idx * 310;
        const eyePhaseMs = (timeMs + idx * 670) % eyeCycleMs;
        const inBlinkWindow =
          lightningActive ||
          inSweepLight ||
          (eyeRefl.lit && peekPhase.state === 'peeking') ||
          eyePhaseMs < settings.glintDurationMs ||
          peekPhase.state === 'peeking';

        const rawGlint =
          isSpooked || pose.bodyOpacity <= 0.05
            ? 0
            : getNinjaEyeGlintStrength(
                spot,
                brazierPolygons,
                adaptationMoves,
                settings.adaptMoves,
                peekPhase.state,
                GARDEN_SCREENS,
                inSweepLight,
                eyeRefl,
                heroInLight,
                lightningActive
              );
        const glintStrength = inBlinkWindow ? rawGlint : 0;

        const boxTransform =
          `translate(-50%, -68%) translate(${pose.slideXPct}%, ${pose.slideYPct}%) rotate(${pose.rotationDeg}deg) scaleX(${pose.scaleX ?? 1})`;
        const overlayBoxTransform =
          `translate(-50%, -68%) translate(${pose.slideXPct}%, ${pose.slideYPct}%) rotate(${pose.rotationDeg}deg)`;
        const ninjaFlipX = (pose.scaleX ?? 1) < 0;
        const ninjaInDirectLight = inBrazierLight || inSweepLight || lightningActive;
        const isVisiblyExposed = peekPhase.state === 'peeking';
        const isSpotClickable = isVisiblyExposed || peekPhase.state === 'ducked';

        const ninjaMotionTransition = isVisiblyExposed
          ? 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1), opacity 90ms ease-out'
          : 'transform 300ms cubic-bezier(0.4, 0, 0.2, 1), opacity 110ms ease-in 210ms';

        return (
          <React.Fragment key={ninja.id}>
            <div
              data-testid={`hidden-ninja-visual-${ninja.id}`}
              data-ninja-state={peekPhase.state}
              className={`absolute pointer-events-none ${
                isHinted ? 'ring-2 ring-amber-400 rounded-full animate-pulse' : ''
              }`}
              style={{
                left: `${spot.x}%`,
                top: `${spot.y}%`,
                width: pose.spriteSize,
                height: pose.spriteSize,
                opacity: pose.bodyOpacity,
                transform: boxTransform,
                transition: ninjaMotionTransition,
                zIndex: zIdx
              }}
            >
              <img
                src={pose.spriteSrc}
                alt="Hidden Ninja"
                className="w-full h-full object-contain select-none"
                style={{ filter: pose.imgFilter }}
                draggable={false}
              />
            </div>

            <div
              className="absolute pointer-events-none"
              style={{
                left: `${spot.x}%`,
                top: `${spot.y}%`,
                width: pose.spriteSize,
                height: pose.spriteSize,
                transform: overlayBoxTransform,
                transition: ninjaMotionTransition,
                zIndex: 204
              }}
            >
              <SpriteEyeOverlay
                spriteFile={pose.spriteFile}
                boxWidthCqw={pose.spriteSizeCqw}
                boxHeightCqw={pose.spriteSizeCqw}
                flipX={ninjaFlipX}
                eyeStyle={eyeStyle}
                state={{
                  glintStrength,
                  bodyOpacity: pose.bodyOpacity,
                  isLit: ninjaInDirectLight,
                  isBlinking: inBlinkWindow,
                  tint: eyeRefl.tint,
                  lookDir: computeWorldLookDir(spot, heroPos, GARDEN_SCREENS),
                  phaseMs: timeMs + idx * 670
                }}
              />
              {isSpooked && spookReason === 'adapting' && (
                <div
                  className="absolute -top-6 left-1/2 bg-slate-950/95 border border-amber-400 text-amber-100 rounded-full px-2 py-0.5 text-sm font-bold whitespace-nowrap shadow-lg"
                  style={{ transform: `translateX(-50%) rotate(${-pose.rotationDeg}deg)` }}
                >
                  🌒
                </div>
              )}
              {isSpooked && spookReason === 'bright' && (
                <div
                  data-testid="ninja-spook-bright"
                  className="absolute -top-6 left-1/2 bg-amber-950/95 border border-amber-300 text-amber-100 rounded-full px-2 py-0.5 text-sm font-bold whitespace-nowrap shadow-lg"
                  style={{ transform: `translateX(-50%) rotate(${-pose.rotationDeg}deg)` }}
                >
                  🔥
                </div>
              )}
            </div>

            <button
              type="button"
              data-testid={`hidden-ninja-${ninja.id}`}
              data-hiding-kind={spot.kind}
              data-hiding-method={spot.method}
              data-peek-state={peekPhase.state}
              disabled={!isSpotClickable}
              onClick={isSpotClickable ? (e) => {
                e.stopPropagation();
                onCatchNinja(ninja, spot, e);
              } : undefined}
              aria-label="Suspicious Spot"
              className={`absolute bg-transparent border-0 p-0 focus:outline-none ${
                isVisiblyExposed
                  ? 'cursor-pointer pointer-events-auto'
                  : isSpotClickable
                    ? 'cursor-default pointer-events-auto'
                    : 'pointer-events-none'
              }`}
              style={{
                left: `${spot.x}%`,
                top: `${spot.y}%`,
                width: pose.spriteSize,
                height: pose.spriteSize,
                transform: boxTransform,
                zIndex: 205
              }}
            />
          </React.Fragment>
        );
      })}
    </>
  );
});
