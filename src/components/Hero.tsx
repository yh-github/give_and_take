import React, { memo } from 'react';
import { getLevelRules } from '../engine/index.ts';
import { getLanternfishGlowOpacity } from '../logic/underwater.ts';
import type { CSSCustomProperties, FishReachCueState, LevelDefinition } from '../types/index.ts';

export interface HeroProps {
  playerVisualX: number;
  playerVisualY: number;
  playerVisualXPct?: number | null;
  playerVisualYPct?: number | null;
  playerRotation: number;
  playerScale: string;
  playerFilter: string;
  playerZ: number;
  playerTransition: string;
  playerTransitionDuration?: string;
  /** Overrides the easing of `playerTransition`. */
  playerTransitionEasing?: string;
  isTransformed: boolean;
  isSubmerged: boolean;
  isDrowning: boolean;
  heroFace: string;
  level: LevelDefinition;
  isAnimatingLoot: boolean;
  isInventoryFullAlert?: boolean;
  isHeavy?: boolean;
  lanternfishLightCount?: number;
  fishReachCue?: FishReachCueState | null;
  isPortalSucking?: boolean;
}

export const Hero = memo(function Hero({
  playerVisualX,
  playerVisualY,
  playerVisualXPct = null,
  playerVisualYPct = null,
  playerRotation,
  playerScale,
  playerFilter,
  playerZ,
  playerTransition,
  playerTransitionDuration,
  playerTransitionEasing,
  isTransformed,
  isSubmerged,
  isDrowning,
  heroFace,
  level,
  isAnimatingLoot,
  isInventoryFullAlert = false,
  isHeavy = false,
  lanternfishLightCount = 0,
  fishReachCue = null,
  isPortalSucking = false
}: HeroProps) {
  const sea = getLevelRules(level.id).sea ?? null;
  const isShipwreck = Boolean(sea?.hull);
  const isShipwreckV2 = Boolean(sea?.view?.needsLanternfish);
  const heroGlowOpacity = getLanternfishGlowOpacity(level, { x: playerVisualX, y: playerVisualY });
  const shouldBob = Boolean(level.mechanics.heroBobs && !isDrowning && (!isShipwreck || isSubmerged));

  return (
    <div 
      data-testid={isDrowning ? 'drowned-hero' : 'hero-sprite'}
      className={`absolute transform transition-[left,top,transform,opacity] ${playerTransition} pointer-events-none flex items-center justify-center ${playerScale} ${playerFilter}`} 
      style={{ 
        left: `${playerVisualXPct ?? playerVisualX}%`, 
        top: `${playerVisualYPct ?? playerVisualY}%`,  
        zIndex: Math.max(playerZ, isDrowning ? 190 : 160), 
        transform: `translate(-50%, -50%) rotate(${playerRotation}deg)`,
        ...(playerTransitionDuration ? { transitionDuration: playerTransitionDuration } : {}),
        ...(playerTransitionEasing ? { transitionTimingFunction: playerTransitionEasing } : {})
      }}
    >
      {/* Pulsing Hypoxia Ring when Drowning */}
      {isDrowning && (
        <div
          aria-hidden="true"
          className="absolute inset-[-38%] rounded-full border-2 border-rose-400/80 bg-rose-500/20 animate-ping pointer-events-none"
        />
      )}

      {/* Cartoon Thought Bubble when Inventory is Full */}
      {isInventoryFullAlert && (
        <div className="absolute -top-12 left-1/2 -translate-x-1/2 z-[220] pointer-events-none animate-bounce flex flex-col items-center">
          <div className="bg-white border-2 border-amber-600 rounded-2xl px-2 py-0.5 flex items-center gap-1 shadow-2xl text-sm font-black whitespace-nowrap">
            <span className="text-base">🎒</span>
            <span className="text-red-600 text-xs font-black">✕</span>
          </div>
          <div className="w-2 h-2 bg-white border-b-2 border-r-2 border-amber-600 rotate-45 -mt-1" />
        </div>
      )}

      <div
        data-testid="hero-bob-wrapper"
        style={isHeavy && shouldBob && !isTransformed ? { animationDuration: '5.5s' } : undefined}
        className={`relative flex items-center justify-center ${isPortalSucking ? 'animate-hero-portal-suck' : shouldBob ? 'animate-bob' : ''}`}
      >
        {/* Soft organic Bioluminescent Lanternfish Glow (no drawn circle border) */}
        {lanternfishLightCount > 0 && level.mechanics.hasMurkyWater && !isDrowning && (
          <div
            data-testid="hero-lantern-glow"
            data-light-stacks={lanternfishLightCount}
            aria-hidden="true"
            className={`absolute pointer-events-none transition-opacity duration-300 -z-10 ${isShipwreckV2 ? 'animate-pulse' : ''}`}
            style={{
              width: isShipwreckV2
                ? `${18 + Math.min(2, lanternfishLightCount) * 4}cqw`
                : `${24 + lanternfishLightCount * 12}cqw`,
              height: isShipwreckV2
                ? `${18 + Math.min(2, lanternfishLightCount) * 4}cqw`
                : `${24 + lanternfishLightCount * 12}cqw`,
              opacity: heroGlowOpacity,
              background: isShipwreckV2
                ? 'radial-gradient(ellipse 68% 58% at 46% 48%, rgba(254,240,138,0.58) 0%, rgba(103,232,249,0.32) 34%, rgba(34,211,238,0.09) 56%, rgba(34,211,238,0) 72%), radial-gradient(ellipse 56% 68% at 54% 52%, rgba(125,211,252,0.30) 0%, rgba(34,211,238,0.10) 42%, rgba(34,211,238,0) 70%)'
                : 'radial-gradient(circle, rgba(254,240,138,0.60) 0%, rgba(103,232,249,0.34) 44%, rgba(34,211,238,0.10) 66%, rgba(34,211,238,0) 82%)'
            }}
          />
        )}

        {/* Brief grab-reach ring shown when clicking an out-of-range fish */}
        {fishReachCue && (
          <div
            key={fishReachCue.id}
            data-testid="hero-reach-cue"
            aria-hidden="true"
            className="absolute rounded-full border-2 border-dashed border-amber-300/85 bg-amber-300/10 pointer-events-none -z-10 animate-reach-flash"
            style={{
              width: `${fishReachCue.radiusCqw * 2}cqw`,
              height: `${fishReachCue.radiusCqw * 2}cqw`
            }}
          />
        )}

        <div 
          className={`text-white w-[10cqw] h-[10cqw] rounded-full flex items-center justify-center shadow-[0_1cqw_2cqw_rgba(0,0,0,0.8)] text-[6cqw] relative z-10 ${
            isDrowning
              ? 'bg-indigo-950 border-2 border-rose-400 shadow-[0_0_24px_rgba(244,63,94,0.95)] animate-drown-limp'
              : isShipwreckV2 && lanternfishLightCount > 0
                ? (isTransformed
                    ? 'bg-cyan-400 border-2 border-cyan-100 shadow-[0_0_18px_rgba(103,232,249,0.95),0_0_8px_rgba(254,240,138,0.65)]'
                    : `bg-teal-700 border-2 border-cyan-200 shadow-[0_0_18px_rgba(103,232,249,0.95),0_0_8px_rgba(254,240,138,0.65)] ${isHeavy ? 'ring-2 ring-amber-400/90' : ''}`)
                : isTransformed 
                  ? (isShipwreckV2 && lanternfishLightCount === 0
                      ? 'bg-cyan-500 border-2 border-cyan-200'
                      : 'bg-cyan-400 border-2 border-cyan-100 shadow-[0_0_15px_rgba(34,211,238,0.8)]')
                  : isSubmerged 
                    ? `bg-teal-700 border-2 border-cyan-300 shadow-[0_0_15px_rgba(6,182,212,0.9)] ${isHeavy ? 'ring-2 ring-amber-400/90' : ''}` 
                    : level.mechanics.hasAir 
                      ? `bg-amber-600 border-2 border-amber-200 ${isHeavy ? 'ring-2 ring-amber-400/90' : ''}` 
                      : 'bg-blue-600 border-2 border-white'
          }`}
        >
          {heroFace}
          {isDrowning && (
            <div
              aria-hidden="true"
              className="absolute inset-0 pointer-events-none z-50"
              style={{ transform: `rotate(${-playerRotation}deg)` }}
            >
              {[0, 1, 2, 3].map(i => (
                <div
                  key={`drown-bub-${i}`}
                  className="absolute text-sm sm:text-base animate-hero-air-bubble select-none"
                  style={{
                    left: '50%',
                    top: '10%',
                    '--start-dx': `${(i - 1.5) * 9}px`,
                    '--end-dx': `${(i - 1.5) * 18}px`,
                    animationDelay: `${i * 180}ms`,
                    animationIterationCount: 'infinite',
                    animationDuration: '1.4s',
                  } as CSSCustomProperties}
                >
                  🫧
                </div>
              ))}
            </div>
          )}
          {isHeavy && isSubmerged && !isDrowning && !isTransformed && (
            <span
              data-testid="hero-heavy-badge"
              className="absolute -left-2 -bottom-1 text-xs drop-shadow-md select-none"
            >
              🎒
            </span>
          )}
          {(Boolean(sea?.hasSurface) || (isShipwreck && isSubmerged)) && !isTransformed && isAnimatingLoot && (
            <div className="absolute inset-0 pointer-events-none z-50">
              {[0, 1, 2].map(i => (
                <div
                  key={i}
                  className="absolute text-sm sm:text-base animate-hero-air-bubble select-none"
                  style={{
                    left: '50%',
                    top: '0%',
                    '--start-dx': `${(i - 1) * 8}px`,
                    '--end-dx': `${(i - 1) * 16}px`,
                    animationDelay: `${i * 150}ms`,
                    animationDuration: '1.0s',
                  } as CSSCustomProperties}
                >
                  🫧
                </div>
              ))}
            </div>
          )}
          {level.mechanics.darknessType === 'radial' && !isShipwreck && (
            <div className="absolute -right-3 -bottom-2 text-xl z-50 drop-shadow-[0_0_10px_rgba(251,191,36,1)]">
              🕯️
            </div>
          )}
        </div>
      </div>
    </div>
  );
});

export default Hero;
