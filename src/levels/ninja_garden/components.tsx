import React, { useEffect, useMemo, useState, type MouseEvent } from 'react';
import { SpriteIcon } from '../../components/sprites/SpriteIcon.tsx';
import type { Point2D, PuzzleEntity, TranslationDictionary } from '../../types/index.ts';
import {
  CRITTER_PERCHES,
  GARDEN_BRAZIERS,
  GARDEN_PROPS,
  HIDING_SPOTS,
  HONOR_LINE_POSITIONS,
  TEA_PAVILION_CAMP,
  ZEN_CAIRN_POS,
  type GardenBrazierSpec,
  type GardenPropSpec,
  type HidingSpotSpec
} from './data.ts';
import {
  getNinjaEyeGlintStrength,
  HERO_LANTERN_SCOUT_RADIUS,
  type NinjaCritterState,
  type NinjaScatterArc
} from './logic.ts';
import type { NinjaGardenSettings } from './presets.ts';

export const SHADOW_FILL_HEX = '#0d1322';

export function NinjaGardenCampIcon() {
  return (
    <div className="relative flex flex-col items-center pointer-events-none select-none">
      <svg viewBox="0 0 64 54" className="w-[10.5cqw] h-[9cqw] drop-shadow-md">
        <path d="M8 22 Q32 8 56 22 L52 26 L12 26 Z" fill="#334155" stroke="#0f172a" strokeWidth="2.5" strokeLinejoin="round" />
        <path d="M14 21 Q32 11 50 21" fill="none" stroke="#94a3b8" strokeWidth="1.4" opacity="0.6" />
        <rect x="15" y="26" width="5" height="18" fill="#5c3a21" stroke="#1e1b18" strokeWidth="2" />
        <rect x="44" y="26" width="5" height="18" fill="#5c3a21" stroke="#1e1b18" strokeWidth="2" />
        <rect x="10" y="42" width="44" height="7" rx="2" fill="#78350f" stroke="#1e1b18" strokeWidth="2" />
        <circle cx="32" cy="31" r="4" fill="#fbbf24" opacity="0.85" />
      </svg>
    </div>
  );
}

/**
 * Shared white eye-slit graphic used identically by both hidden ninjas and wildlife critters.
 */
function SharedEyeSlitsSVG({ opacity }: { opacity: number }) {
  if (opacity <= 0.02) return null;
  return (
    <svg
      viewBox="0 0 28 10"
      className="w-[3.8cqw] h-[1.4cqw] pointer-events-none"
      style={{
        opacity,
        filter: 'drop-shadow(0 0 4px rgba(248, 250, 252, 0.9))'
      }}
      aria-hidden="true"
    >
      <path d="M2 5 Q6 1.5 11 5 Q6 8 2 5 Z" fill="#f8fafc" />
      <path d="M17 5 Q22 1.5 26 5 Q22 8 17 5 Z" fill="#f8fafc" />
    </svg>
  );
}

function CritterSilhouetteSVG({ kind }: { kind: 'frog' | 'owl' }) {
  if (kind === 'owl') {
    return (
      <svg viewBox="0 0 44 48" className="w-[7.2cqw] h-[7.8cqw] drop-shadow-md">
        <path
          d="M12 12 L9 5 L17 9 Q22 7 27 9 L35 5 L32 12 Q37 20 35 33 Q33 42 22 43 Q11 42 9 33 Q7 20 12 12 Z"
          fill="#1b2438"
          stroke="#090d16"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        <path d="M13 24 Q9 31 12 37 M31 24 Q35 31 32 37" fill="none" stroke="#334155" strokeWidth="1.6" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 48 36" className="w-[7.4cqw] h-[5.6cqw] drop-shadow-md">
      <path
        d="M10 27 Q6 20 13 15 Q16 9 20 11 Q24 10 28 11 Q32 9 35 15 Q42 20 38 27 Q39 32 32 32 L16 32 Q9 32 10 27 Z"
        fill="#1a2733"
        stroke="#090d16"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function KawarimiLogSVG() {
  return (
    <svg viewBox="0 0 48 42" className="w-[7.6cqw] h-[6.8cqw] drop-shadow-lg">
      <rect x="10" y="13" width="28" height="22" rx="6" fill="#78492a" stroke="#1c110a" strokeWidth="2.5" />
      <ellipse cx="24" cy="14" rx="14" ry="5" fill="#b07d52" stroke="#1c110a" strokeWidth="2.2" />
      <ellipse cx="24" cy="14" rx="8" ry="2.5" fill="none" stroke="#6b3e1f" strokeWidth="1.2" />
      <rect x="9" y="21" width="30" height="4.5" rx="1.5" fill="#991b1b" stroke="#1c110a" strokeWidth="1.8" />
      <path d="M38 22 L45 19 L42 25 Z" fill="#991b1b" stroke="#1c110a" strokeWidth="1.5" />
      <path d="M24 11 Q29 4 36 8 Q30 13 24 11 Z" fill="#4d7c0f" stroke="#1a2e05" strokeWidth="1.6" />
    </svg>
  );
}

function PropImage({
  prop,
  restorationProgress
}: {
  prop: GardenPropSpec;
  restorationProgress: number;
}) {
  if (prop.kind === 'sakura') {
    const bloomOpacity = Math.max(0, Math.min(1, restorationProgress * 1.15));
    return (
      <div className="relative" style={{ width: `${prop.widthCqw}cqw`, height: `${prop.heightCqw}cqw` }}>
        <img
          src="./sprites/sakura_dormant.png"
          alt="Dormant Sakura"
          className="w-full h-full object-contain select-none pointer-events-none drop-shadow-lg"
          style={{ opacity: 1 - bloomOpacity * 0.85 }}
          draggable={false}
        />
        {bloomOpacity > 0.02 && (
          <img
            src="./sprites/sakura_blooming.png"
            alt="Blooming Sakura"
            className="absolute inset-0 w-full h-full object-contain select-none pointer-events-none drop-shadow-lg transition-opacity duration-700"
            style={{ opacity: bloomOpacity }}
            draggable={false}
          />
        )}
      </div>
    );
  }

  const src = prop.kind === 'obelisk' ? './sprites/obelisk_stone.png' : './sprites/terracotta_warrior.png';
  const alt = prop.kind === 'obelisk' ? 'Stone Obelisk' : 'Terracotta Guardian';
  return (
    <div className="relative" style={{ width: `${prop.widthCqw}cqw`, height: `${prop.heightCqw}cqw` }}>
      <img
        src={src}
        alt={alt}
        className="w-full h-full object-contain select-none pointer-events-none drop-shadow-lg"
        draggable={false}
      />
      {prop.kind === 'obelisk' && restorationProgress > 0.2 && (
        <div
          className="absolute inset-x-[32%] top-[24%] bottom-[26%] rounded-full pointer-events-none blur-[6px] transition-opacity duration-700"
          style={{
            background: 'radial-gradient(circle, rgba(94,234,212,0.55) 0%, transparent 72%)',
            opacity: Math.min(0.85, restorationProgress)
          }}
        />
      )}
    </div>
  );
}

/**
 * Base Moonlit Zen Courtyard Background (`zIndex: 0`).
 * Renders raked sand ripples, stone sanctuary dais, Tea Pavilion veranda, and koi pond basin.
 */
export function NinjaGardenBackground() {
  return (
    <div className="absolute inset-0 pointer-events-none overflow-hidden select-none" style={{ background: 'linear-gradient(180deg, #0b1326 0%, #15223b 45%, #192942 100%)' }}>
      {/* Distant misty mountain silhouette & moon */}
      <svg viewBox="0 0 1000 1000" preserveAspectRatio="none" className="absolute inset-0 w-full h-full opacity-90">
        <defs>
          <radialGradient id="ng-moon-glow" cx="50%" cy="10%" r="36%">
            <stop offset="0%" stopColor="#e0f2fe" stopOpacity="0.28" />
            <stop offset="55%" stopColor="#7dd3fc" stopOpacity="0.08" />
            <stop offset="100%" stopColor="#0b1326" stopOpacity="0" />
          </radialGradient>
          <pattern id="ng-sand-ripples" width="48" height="24" patternUnits="userSpaceOnUse">
            <path d="M0 12 Q12 6 24 12 T48 12" fill="none" stroke="#94a3b8" strokeWidth="1.2" opacity="0.16" />
          </pattern>
        </defs>

        <rect width="1000" height="1000" fill="url(#ng-moon-glow)" />
        {/* Mountain silhouette behind summit shrine */}
        <path d="M0 140 Q180 55 360 115 Q520 25 690 105 Q850 50 1000 130 L1000 0 L0 0 Z" fill="#090f1d" opacity="0.85" />
        {/* Moon disc */}
        <circle cx="835" cy="78" r="36" fill="#e2e8f0" opacity="0.88" />
        <circle cx="823" cy="72" r="30" fill="#cbd5e1" opacity="0.25" />

        {/* Courtyard raked sand & stone terrace */}
        <rect x="180" y="135" width="760" height="810" rx="46" fill="#1e293b" stroke="#334155" strokeWidth="3" opacity="0.62" />
        <rect x="196" y="150" width="728" height="780" rx="38" fill="url(#ng-sand-ripples)" />

        {/* Concentric zen sand rings around center obelisk & summit dais */}
        <ellipse cx="520" cy="520" rx="140" ry="72" fill="none" stroke="#cbd5e1" strokeWidth="2" strokeDasharray="8 6" opacity="0.16" />
        <ellipse cx="500" cy="175" rx="120" ry="58" fill="#25324a" stroke="#475569" strokeWidth="3" opacity="0.72" />

        {/* Stepping stone path from Camp to Summit Shrine */}
        {[
          [200, 820], [285, 760], [375, 705], [440, 610], [450, 440], [475, 330], [495, 245]
        ].map(([sx, sy], i) => (
          <ellipse key={i} cx={sx} cy={sy} rx="24" ry="13" fill="#334155" stroke="#0f172a" strokeWidth="2.5" opacity="0.75" />
        ))}

        {/* Left Tea Pavilion honor walkway for caught ninjas */}
        <rect x="38" y="210" width="132" height="580" rx="20" fill="#231c1a" stroke="#44362f" strokeWidth="3" opacity="0.88" />
        <line x1="60" y1="228" x2="60" y2="770" stroke="#78350f" strokeWidth="2" opacity="0.45" />
        <line x1="148" y1="228" x2="148" y2="770" stroke="#78350f" strokeWidth="2" opacity="0.45" />

        {/* Bamboo silhouettes framing edges */}
        {[24, 54, 955, 978].map((bx, i) => (
          <g key={i} opacity="0.52">
            <line x1={bx} y1="120" x2={bx + (i % 2 === 0 ? 12 : -10)} y2="960" stroke="#0f2922" strokeWidth="10" />
            <line x1={bx} y1="120" x2={bx + (i % 2 === 0 ? 12 : -10)} y2="960" stroke="#1e463a" strokeWidth="4" />
          </g>
        ))}
      </svg>
    </div>
  );
}

export interface NinjaGardenOverlayProps {
  puzzleEntities: readonly PuzzleEntity[];
  defeated: readonly string[];
  heroPos: Point2D;
  litBraziers: readonly string[];
  lanternOn: boolean;
  adaptationMoves: number;
  settings: NinjaGardenSettings;
  hidingSlots: Record<string, string>;
  critters: readonly NinjaCritterState[];
  scatterArcs: readonly NinjaScatterArc[];
  decoyLogs: ReadonlyArray<{ id: string; x: number; y: number }>;
  revealingNinjaId: string | null;
  spookedSpotId: string | null;
  tappedPropId: string | null;
  gameTime: number;
  hintedEntityId: string | null;
  onCatchNinja: (ninja: PuzzleEntity, spot: HidingSpotSpec, e: MouseEvent) => void;
  onClickCritter: (critter: NinjaCritterState, e: MouseEvent) => void;
  onToggleBrazier: (brazier: GardenBrazierSpec, e: MouseEvent) => void;
  onTapProp: (prop: GardenPropSpec, e: MouseEvent) => void;
}

/**
 * Interactive 2.5D Ninja Stone Garden Layer:
 * - Renders Y-sorted trees, obelisks, terracotta statues, braziers, koi pond restoration,
 *   2.5D behind-prop occluded ninjas, exact-color shadow ninjas, shared blinking eye-slits,
 *   nocturnal critters, scatter arcs, Kawarimi logs, wind leaves, and noisy moonlit lighting.
 */
export function NinjaGardenOverlay({
  puzzleEntities,
  defeated,
  heroPos,
  litBraziers,
  lanternOn,
  adaptationMoves,
  settings,
  hidingSlots,
  critters,
  scatterArcs,
  decoyLogs,
  revealingNinjaId,
  spookedSpotId,
  tappedPropId,
  gameTime,
  hintedEntityId,
  onCatchNinja,
  onClickCritter,
  onToggleBrazier,
  onTapProp
}: NinjaGardenOverlayProps) {
  const [localTime, setLocalTime] = useState(0);
  useEffect(() => {
    if (gameTime > 0) return;
    const isTestEnv = typeof process !== 'undefined' && process.env?.NODE_ENV === 'test';
    if (isTestEnv) return;
    const start = Date.now();
    const timer = window.setInterval(() => {
      setLocalTime(Date.now() - start);
    }, 110);
    return () => window.clearInterval(timer);
  }, [gameTime]);

  const effectiveTime = gameTime > 0 ? gameTime : localTime;

  const ninjaEntities = useMemo(
    () => puzzleEntities.filter(e => e.id.startsWith('ninja_')),
    [puzzleEntities]
  );
  const goalEntity = useMemo(
    () => puzzleEntities.find(e => e.isGoal),
    [puzzleEntities]
  );

  const totalNinjas = Math.max(1, ninjaEntities.length);
  let cairnCompletedPhases = 0;
  if (goalEntity) {
    if (defeated.includes(goalEntity.id)) {
      cairnCompletedPhases = totalNinjas;
    } else {
      for (let k = 1; k < totalNinjas; k++) {
        if (defeated.includes(`${goalEntity.id}#p${k}`)) cairnCompletedPhases = k;
        else break;
      }
    }
  }
  const foundNinjaCount = ninjaEntities.filter(n => defeated.includes(n.id)).length;
  // Restoration responds both to caught ninjas (25%) and stacked cairn phases (75%)
  const restorationProgress = Math.min(
    1,
    (cairnCompletedPhases / totalNinjas) * 0.75 + (foundNinjaCount / totalNinjas) * 0.25
  );

  const isDarkAdapted = !lanternOn && adaptationMoves >= settings.adaptMoves;
  const leafCount = Math.round(4 + settings.windIntensity * 7);

  // Determine which ninja is currently hinted by Show Solution
  const hintedSpotId = hintedEntityId ? hidingSlots[hintedEntityId] : null;

  return (
    <>
      {/* Progressive Koi Pond (murky twilight -> luminous jade koi & lotus) */}
      <div
        data-testid="ninja-koi-pond"
        className="absolute transform -translate-x-1/2 -translate-y-1/2 pointer-events-none"
        style={{ left: '28%', top: '57%', width: '25cqw', height: '19cqw', zIndex: 5 }}
      >
        <svg viewBox="0 0 240 170" className="w-full h-full">
          <defs>
            <radialGradient id="ng-pond-grad" cx="50%" cy="50%" r="55%">
              <stop offset="0%" stopColor={restorationProgress > 0.35 ? '#0e7490' : '#0f172a'} />
              <stop offset="75%" stopColor={restorationProgress > 0.35 ? '#155e75' : '#09111e'} />
              <stop offset="100%" stopColor="#1e293b" />
            </radialGradient>
          </defs>
          <path
            d="M25 82 Q28 24 112 20 Q206 18 218 80 Q222 146 122 150 Q26 148 25 82 Z"
            fill="url(#ng-pond-grad)"
            stroke="#475569"
            strokeWidth="5"
          />
          {/* Lily pads & lotus blooms appear as restoration grows */}
          <g style={{ opacity: 0.3 + restorationProgress * 0.7 }}>
            <circle cx="72" cy="64" r="13" fill="#166534" stroke="#052e16" strokeWidth="2" />
            <circle cx="165" cy="108" r="15" fill="#15803d" stroke="#052e16" strokeWidth="2" />
            {restorationProgress > 0.25 && (
              <>
                <circle cx="72" cy="64" r="5" fill="#f9a8d4" />
                <circle cx="165" cy="108" r="6" fill="#fbcfe8" />
                <ellipse
                  cx={110 + Math.sin(effectiveTime * 0.0012) * 28}
                  cy={86 + Math.cos(effectiveTime * 0.0012) * 14}
                  rx="11"
                  ry="5"
                  fill="#fb923c"
                  opacity="0.88"
                />
                <ellipse
                  cx={140 + Math.cos(effectiveTime * 0.0009) * 22}
                  cy={68 + Math.sin(effectiveTime * 0.0009) * 10}
                  rx="9"
                  ry="4"
                  fill="#fde047"
                  opacity="0.82"
                />
              </>
            )}
          </g>
          {/* Water ripples */}
          <ellipse
            cx="120"
            cy="88"
            rx={32 + (effectiveTime * 0.01) % 24}
            ry={14 + ((effectiveTime * 0.005) % 10)}
            fill="none"
            stroke="#67e8f9"
            strokeWidth="1.5"
            opacity={Math.max(0.08, restorationProgress * 0.45)}
          />
        </svg>
      </div>

      {/* Cast Shadow Pools (#0d1322 exact parity with ninja_hide_peek_shadow.png) */}
      {GARDEN_PROPS.map(prop => (
        <div
          key={`shadow-${prop.id}`}
          className="absolute transform -translate-x-1/2 -translate-y-1/2 pointer-events-none"
          style={{
            left: `${prop.x + prop.shadowOffsetX}%`,
            top: `${prop.y + prop.shadowOffsetY}%`,
            width: `${prop.shadowRx * 2.15}cqw`,
            height: `${prop.shadowRy * 2.1}cqw`,
            zIndex: 8,
            borderRadius: '9999px',
            background: SHADOW_FILL_HEX,
            opacity: 0.92
          }}
        />
      ))}

      {/* 2.5D Props sorted by Y-depth (trees, obelisks, terracotta statues) — pointer-events-none so transparent margins never swallow clicks */}
      {GARDEN_PROPS.map(prop => {
        const zIdx = Math.round(prop.y) * 2;
        const isTapped = tappedPropId === prop.id;
        return (
          <div
            key={prop.id}
            data-testid={`garden-prop-${prop.id}`}
            className={`absolute transform -translate-x-1/2 -translate-y-[78%] pointer-events-none transition-transform duration-150 ${
              isTapped ? 'scale-[0.97]' : ''
            }`}
            style={{ left: `${prop.x}%`, top: `${prop.y}%`, zIndex: zIdx }}
          >
            <PropImage prop={prop} restorationProgress={restorationProgress} />
          </div>
        );
      })}

      {/* Stationary Tōrō Stone Braziers (click to toggle lit / unlit) */}
      {GARDEN_BRAZIERS.map(brazier => {
        const isLit = litBraziers.includes(brazier.id);
        const zIdx = Math.round(brazier.y) * 2;
        return (
          <div
            key={brazier.id}
            data-testid={`garden-brazier-${brazier.id}`}
            onClick={(e) => {
              e.stopPropagation();
              onToggleBrazier(brazier, e);
            }}
            className="absolute transform -translate-x-1/2 -translate-y-[74%] cursor-pointer hover:scale-105 transition-transform"
            style={{ left: `${brazier.x}%`, top: `${brazier.y}%`, zIndex: zIdx }}
            title={isLit ? 'Lit Stone Lantern (Click to extinguish)' : 'Unlit Stone Lantern (Click to light)'}
          >
            {isLit && (
              <div
                className="absolute inset-[-65%] rounded-full pointer-events-none animate-pulse"
                style={{
                  background: 'radial-gradient(circle, rgba(251,191,36,0.34) 0%, rgba(245,158,11,0.08) 55%, transparent 75%)'
                }}
              />
            )}
            <img
              src={isLit ? './sprites/stone_lantern_lit.png' : './sprites/stone_lantern_unlit.png'}
              alt={isLit ? 'Lit Stone Lantern' : 'Unlit Stone Lantern'}
              className="w-[11.5cqw] h-[13cqw] object-contain select-none drop-shadow-lg"
              draggable={false}
            />
          </div>
        );
      })}

      {/* Hidden Ninjas: visual sprite sits behind 2.5D prop (Y-sorted), while tight peek hitbox sits above prop margins so clicks never get swallowed */}
      {ninjaEntities.map((ninja, idx) => {
        const isFound = defeated.includes(ninja.id);
        if (isFound) return null;

        const spotId = hidingSlots[ninja.id] || (ninja.hidingSpotId as string);
        const spot = HIDING_SPOTS.find(s => s.id === spotId) || HIDING_SPOTS[idx % HIDING_SPOTS.length];
        const parentProp = GARDEN_PROPS.find(p => p.id === spot.propId);
        const zIdx = spot.kind === 'behind' && parentProp ? Math.round(parentProp.y) * 2 - 1 : Math.round(spot.y) * 2 - 1;
        const isRevealing = revealingNinjaId === ninja.id;
        const isSpooked = spookedSpotId === spot.id;
        const isHinted = hintedSpotId === spot.id;

        // Deterministic periodic eye-glint timing per ninja
        const cycleMs = settings.glintIntervalMs + idx * 340;
        const phaseMs = (effectiveTime + idx * 710) % cycleMs;
        const inBlinkWindow = phaseMs < settings.glintDurationMs;
        const glintStrength = isRevealing
          ? 0
          : isSpooked
            ? 0
            : inBlinkWindow
              ? getNinjaEyeGlintStrength(spot, heroPos, lanternOn, adaptationMoves, settings.adaptMoves, litBraziers)
              : 0;

        // Subtle periodic head peek shift for behind-cover ninjas
        const peekWiggle = spot.kind === 'behind' ? Math.sin(effectiveTime * 0.002 + idx) * 1.6 : 0;
        const flipX = spot.peekSide === 'right' ? -1 : 1;

        return (
          <React.Fragment key={ninja.id}>
            <div
              data-testid={`hidden-ninja-visual-${ninja.id}`}
              className={`absolute transform -translate-x-1/2 -translate-y-[68%] pointer-events-none transition-transform duration-200 ${
                isHinted ? 'ring-2 ring-amber-400 rounded-full animate-pulse' : ''
              } ${isRevealing ? 'scale-110' : ''}`}
              style={{
                left: `${spot.x}%`,
                top: `${spot.y}%`,
                zIndex: isRevealing ? 140 : zIdx
              }}
            >
              {isRevealing && (
                <div className="absolute inset-[-30%] flex items-center justify-center text-4xl animate-ping pointer-events-none">
                  💨
                </div>
              )}
              {isSpooked && (
                <div className="absolute -top-6 left-1/2 -translate-x-1/2 bg-amber-950/95 border border-amber-400 text-amber-100 rounded-full px-2 py-0.5 text-xs font-bold whitespace-nowrap shadow-lg pointer-events-none z-30">
                  {lanternOn ? '🏮 Too bright!' : '🌒 Adapting...'}
                </div>
              )}
              <img
                src={
                  isRevealing || spot.kind === 'behind'
                    ? './sprites/ninja_hide_peek.png'
                    : './sprites/ninja_hide_peek_shadow.png'
                }
                alt="Hidden Ninja"
                className="w-[9.6cqw] h-[9.6cqw] object-contain select-none"
                style={{
                  transform: `scaleX(${flipX}) translateX(${peekWiggle}px)`,
                  filter:
                    !isRevealing && spot.kind === 'behind'
                      ? 'brightness(0.42) contrast(1.08)'
                      : 'none'
                }}
                draggable={false}
              />
              <div
                className="absolute left-1/2 top-[34%] -translate-x-1/2 pointer-events-none"
                style={{ marginLeft: `${spot.eyeOffsetX}cqw`, marginTop: `${spot.eyeOffsetY}cqw` }}
              >
                <SharedEyeSlitsSVG opacity={glintStrength} />
              </div>
            </div>

            {/* Dedicated exposed peek click target so foreground prop transparent padding never blocks catches */}
            <button
              type="button"
              data-testid={`hidden-ninja-${ninja.id}`}
              data-hiding-kind={spot.kind}
              onClick={(e) => {
                e.stopPropagation();
                onCatchNinja(ninja, spot, e);
              }}
              aria-label="Suspicious Shadow"
              className="absolute transform -translate-x-1/2 -translate-y-[68%] bg-transparent border-0 p-0 cursor-pointer focus:outline-none"
              style={{
                left: `${spot.x}%`,
                top: `${spot.y}%`,
                width: '9.6cqw',
                height: '9.6cqw',
                zIndex: 205
              }}
            />
          </React.Fragment>
        );
      })}

      {/* Revealed Ninjas Standing Peacefully in Honor Line Beside Tea Pavilion */}
      {ninjaEntities.map((ninja, idx) => {
        if (!defeated.includes(ninja.id)) return null;
        const linePos = HONOR_LINE_POSITIONS[idx % HONOR_LINE_POSITIONS.length];
        return (
          <div
            key={`honor-${ninja.id}`}
            data-testid={`revealed-ninja-${ninja.id}`}
            className="absolute transform -translate-x-1/2 -translate-y-[74%] pointer-events-none transition-all duration-700"
            style={{
              left: `${linePos.x}%`,
              top: `${linePos.y}%`,
              zIndex: Math.round(linePos.y) * 2
            }}
          >
            <img
              src="./sprites/ninja_revealed.png"
              alt="Respectful Ninja"
              className="w-[10.5cqw] h-[10.5cqw] object-contain select-none drop-shadow-md"
              draggable={false}
            />
          </div>
        );
      })}

      {/* Nocturnal Misdirection Critters (sharing identical eye-slits) */}
      {critters.map((critter, idx) => {
        const perch = CRITTER_PERCHES.find(p => p.id === critter.perchId) || CRITTER_PERCHES[0];
        const cycleMs = settings.glintIntervalMs + 420 * (idx + 1);
        const phaseMs = (effectiveTime + 450 * (idx + 1)) % cycleMs;
        const blinkOn = phaseMs < settings.glintDurationMs * 1.15;
        // Critters keep blinking even in light (Lantern Test distinguishes them from ninjas!)
        const eyeOpacity = blinkOn ? (lanternOn || isDarkAdapted ? 0.85 : 0.4) : 0;

        return (
          <div
            key={critter.id}
            data-testid={`garden-critter-${critter.id}`}
            onClick={(e) => {
              e.stopPropagation();
              onClickCritter(critter, e);
            }}
            className="absolute transform -translate-x-1/2 -translate-y-1/2 cursor-pointer transition-all duration-300"
            style={{
              left: `${perch.x}%`,
              top: `${perch.y}%`,
              zIndex: Math.round(perch.y) * 2
            }}
            title={critter.kind === 'owl' ? 'Night Owl' : 'Pond Frog'}
          >
            <CritterSilhouetteSVG kind={critter.kind} />
            <div className="absolute left-1/2 top-[30%] -translate-x-1/2 pointer-events-none">
              <SharedEyeSlitsSVG opacity={eyeOpacity} />
            </div>
          </div>
        );
      })}

      {/* Smoke-Scatter Leaping Arcs */}
      {scatterArcs.map(arc => (
        <div
          key={`arc-${arc.id}-${arc.toX}-${arc.toY}`}
          data-testid={`scatter-arc-${arc.id}`}
          className="absolute transform -translate-x-1/2 -translate-y-1/2 pointer-events-none animate-bounce"
          style={{
            left: `${(arc.fromX + arc.toX) * 0.5}%`,
            top: `${Math.min(arc.fromY, arc.toY) - 6}%`,
            zIndex: 145
          }}
        >
          <div className="relative flex items-center justify-center">
            <span className="absolute -left-4 -top-2 text-xl opacity-80">💨</span>
            <img
              src={arc.isShadow ? './sprites/ninja_scatter_shadow.png' : './sprites/ninja_scatter.png'}
              alt="Leaping Ninja"
              className="w-[10.5cqw] h-[10.5cqw] object-contain select-none"
              style={{
                transform: arc.toX < arc.fromX ? 'scaleX(-1)' : 'none'
              }}
              draggable={false}
            />
          </div>
        </div>
      ))}

      {/* Hard-Mode Kawarimi Decoy Logs */}
      {decoyLogs.map(log => (
        <div
          key={log.id}
          data-testid={`kawarimi-log-${log.id}`}
          className="absolute transform -translate-x-1/2 -translate-y-1/2 pointer-events-none animate-fade-in"
          style={{ left: `${log.x}%`, top: `${log.y}%`, zIndex: Math.round(log.y) * 2 - 1 }}
        >
          <KawarimiLogSVG />
        </div>
      ))}

      {/* Noisy Moonlit Darkness, Wind-Blown Dry Leaves & Dynamic Light Pools */}
      <div
        data-testid="ninja-moonlight-veil"
        className="absolute inset-0 pointer-events-none transition-all duration-500"
        style={{
          zIndex: 130,
          background: (() => {
            const darkStrength = lanternOn
              ? 0.42
              : isDarkAdapted
                ? Math.max(0.14, 0.28 - restorationProgress * 0.14)
                : 0.46;
            return `radial-gradient(circle at ${heroPos.x}% ${heroPos.y}%, rgba(15,23,42,${lanternOn ? 0.0 : darkStrength * 0.7}) 0%, rgba(10,16,32,${darkStrength}) ${lanternOn ? HERO_LANTERN_SCOUT_RADIUS : 38}%)`;
          })()
        }}
      >
        {/* Warm light cutouts around lit Tōrō braziers */}
        {GARDEN_BRAZIERS.filter(b => litBraziers.includes(b.id)).map(b => (
          <div
            key={`brazier-glow-${b.id}`}
            className="absolute transform -translate-x-1/2 -translate-y-1/2 rounded-full pointer-events-none"
            style={{
              left: `${b.x}%`,
              top: `${b.y}%`,
              width: `${b.radius * 1.9}%`,
              height: `${b.radius * 1.9}%`,
              background: 'radial-gradient(circle, rgba(251,191,36,0.22) 0%, rgba(251,191,36,0.06) 55%, transparent 75%)'
            }}
          />
        ))}

        {/* Lightweight textured nocturnal noise grain (CSS radial pattern — smooth at any zoom level!) */}
        <div
          className="absolute inset-0 pointer-events-none opacity-20"
          style={{
            backgroundImage: 'radial-gradient(rgba(148,163,184,0.35) 1px, transparent 1px), radial-gradient(rgba(15,23,42,0.5) 1px, transparent 1px)',
            backgroundSize: '14px 14px, 9px 9px',
            backgroundPosition: '0 0, 5px 7px'
          }}
        />

        {Array.from({ length: leafCount }).map((_, idx) => {
          const speed = 0.004 + (idx % 3) * 0.002 * settings.windIntensity;
          const lx = ((idx * 17 + effectiveTime * speed) % 108) - 4;
          const ly = (14 + idx * 11 + Math.sin(effectiveTime * 0.0018 + idx) * 6) % 94;
          const rot = Math.round((effectiveTime * 0.05 + idx * 45) % 360);
          const isPetal = restorationProgress >= 0.65 && idx % 2 === 0;
          return (
            <div
              key={`wind-leaf-${idx}`}
              className="absolute pointer-events-none"
              style={{
                left: `${lx}%`,
                top: `${ly}%`,
                transform: `rotate(${rot}deg)`,
                opacity: 0.55
              }}
            >
              <span className="text-xs select-none">{isPetal ? '🌸' : '🍂'}</span>
            </div>
          );
        })}
      </div>

      {/* Tea Pavilion Camp Label */}
      <div
        className="absolute transform -translate-x-1/2 pointer-events-none text-[1.1cqw] font-bold text-amber-200/75 tracking-wide"
        style={{ left: `${TEA_PAVILION_CAMP.x}%`, top: `${TEA_PAVILION_CAMP.y + 6}%`, zIndex: 25 }}
      >
        🍵 Tea Pavilion
      </div>
    </>
  );
}

export interface NinjaGardenHudProps {
  lanternOn: boolean;
  adaptationMoves: number;
  requiredAdaptMoves: number;
  foundCount: number;
  totalNinjas: number;
  cairnPhases: number;
  onToggleLantern: () => void;
  onRingGong: () => void;
  dict: TranslationDictionary;
}

export function NinjaGardenHud({
  lanternOn,
  adaptationMoves,
  requiredAdaptMoves,
  foundCount,
  totalNinjas,
  cairnPhases,
  onToggleLantern,
  onRingGong
}: NinjaGardenHudProps) {
  const isAdapted = !lanternOn && adaptationMoves >= requiredAdaptMoves;
  return (
    <div
      data-testid="ninja-garden-hud"
      onClick={(e) => e.stopPropagation()}
      className="absolute top-3 left-3 z-[150] flex flex-wrap items-center gap-1.5 sm:gap-2 pointer-events-auto"
    >
      <button
        type="button"
        data-testid="ninja-lantern-toggle"
        onClick={onToggleLantern}
        className={`px-3 py-1.5 rounded-full border-2 text-xs sm:text-sm font-bold shadow-lg flex items-center gap-1.5 transition-all ${
          lanternOn
            ? 'bg-amber-500/90 border-amber-200 text-stone-950 hover:bg-amber-400'
            : 'bg-slate-900/90 border-sky-400/60 text-sky-100 hover:bg-slate-800'
        }`}
        title={lanternOn ? 'Click to switch Lantern OFF and stalk in moonlight' : 'Click to switch Lantern ON to scout & read'}
      >
        <span>{lanternOn ? '🏮' : '🌙'}</span>
        <span>{lanternOn ? 'Lantern ON' : 'Moonlight'}</span>
      </button>

      <div
        data-testid="ninja-adaptation-badge"
        className={`px-2.5 py-1.5 rounded-full border text-xs font-bold shadow-md flex items-center gap-1 ${
          lanternOn
            ? 'bg-amber-950/85 border-amber-500/50 text-amber-200'
            : isAdapted
              ? 'bg-emerald-950/85 border-emerald-400/60 text-emerald-200'
              : 'bg-slate-900/85 border-slate-500/60 text-slate-300'
        }`}
      >
        <span>{lanternOn ? '✨' : isAdapted ? '👁️' : '🌒'}</span>
        <span>
          {lanternOn
            ? 'Dazzled'
            : isAdapted
              ? 'Night Vision'
              : `Adapting ${adaptationMoves}/${requiredAdaptMoves}`}
        </span>
      </div>

      <div
        data-testid="ninja-progress-badge"
        className="px-2.5 py-1.5 rounded-full bg-slate-900/85 border border-slate-600 text-slate-100 text-xs font-bold shadow-md flex items-center gap-2"
      >
        <span>🥷 {foundCount}/{totalNinjas}</span>
        <span className="text-slate-500">|</span>
        <span className="inline-flex items-center gap-1">
          <SpriteIcon id="stone_token" emoji="🪨" /> {cairnPhases}/{totalNinjas}
        </span>
      </div>

      {foundCount < totalNinjas && (
        <button
          type="button"
          data-testid="ninja-gong-button"
          onClick={onRingGong}
          className="px-2.5 py-1.5 rounded-full bg-stone-900/85 hover:bg-stone-800 border border-amber-500/60 text-amber-200 text-xs font-bold shadow-md flex items-center gap-1 transition-colors"
          title="Ring Temple Gong to flush & glimpse hidden ninjas"
        >
          <span>🔔</span>
          <span className="hidden sm:inline">Gong</span>
        </button>
      )}
    </div>
  );
}
