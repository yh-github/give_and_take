import React, { useEffect, useMemo, useState, type MouseEvent } from 'react';
import { SpriteIcon } from '../../components/sprites/SpriteIcon.tsx';
import type { Point2D, PuzzleEntity, TranslationDictionary } from '../../types/index.ts';
import {
  CRITTER_PERCHES,
  GARDEN_BRAZIERS,
  GARDEN_PROPS,
  HIDING_SPOTS,
  HONOR_LINE_POSITIONS,
  LOW_COVER_PROPS,
  TEA_PAVILION_CAMP,
  type GardenBrazierSpec,
  type GardenPropSpec,
  type HidingSpotSpec
} from './data.ts';
import {
  getNinjaEyeGlintStrength,
  HERO_LANTERN_SCOUT_RADIUS,
  isPointLitByGardenLight,
  type NinjaCritterState,
  type NinjaScatterArc
} from './logic.ts';
import type { NinjaGardenSettings } from './presets.ts';

export const SHADOW_FILL_HEX = '#0d1322';
const SCATTER_FLIGHT_MS = 1450;
const SCATTER_TOTAL_MS = 1850;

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
      className="w-[3.4cqw] h-[1.2cqw] pointer-events-none"
      style={{
        opacity,
        filter: 'drop-shadow(0 0 5px rgba(255, 255, 255, 0.95))'
      }}
      aria-hidden="true"
    >
      <path d="M2 5 Q6.5 1 11.5 5 Q6.5 8.5 2 5 Z" fill="#ffffff" />
      <path d="M16.5 5 Q21.5 1 26 5 Q21.5 8.5 16.5 5 Z" fill="#ffffff" />
    </svg>
  );
}

/**
 * Full-color bold-ink cel-shaded nocturnal critters (eyes shadowed so SharedEyeSlitsSVG aligns cleanly).
 * Rendered dark in shadow and illuminated to vivid full color when lit by Lantern or Brazier!
 */
function CritterSpriteSVG({ kind, isLit }: { kind: 'frog' | 'owl'; isLit: boolean }) {
  const lightFilter = isLit
    ? 'brightness(1.05) saturate(1.1) drop-shadow(0 2px 6px rgba(251,191,36,0.4))'
    : 'brightness(0.24) saturate(0.25) contrast(1.05)';

  if (kind === 'owl') {
    return (
      <svg
        viewBox="0 0 52 56"
        className="w-[8.2cqw] h-[8.8cqw] transition-all duration-300"
        style={{ filter: lightFilter }}
      >
        {/* Body & ear tufts */}
        <path
          d="M14 14 L10 5 L20 10 Q26 8 32 10 L42 5 L38 14 Q44 23 41 38 Q38 48 26 49 Q14 48 11 38 Q8 23 14 14 Z"
          fill="#7c5238"
          stroke="#1a110b"
          strokeWidth="2.8"
          strokeLinejoin="round"
        />
        {/* Warm cream chest */}
        <ellipse cx="26" cy="34" rx="9" ry="11" fill="#e7d3b3" stroke="#3b2618" strokeWidth="1.6" />
        <path d="M22 31 Q24 33 26 31 M26 36 Q28 38 30 36" fill="none" stroke="#85583a" strokeWidth="1.5" strokeLinecap="round" />
        {/* Wings */}
        <path d="M12 24 Q7 33 13 42 M40 24 Q45 33 39 42" fill="none" stroke="#422a1b" strokeWidth="2.4" strokeLinecap="round" />
        {/* Facial disc & beak (dark eye sockets for shared glint) */}
        <circle cx="20" cy="21" r="5" fill="#543725" />
        <circle cx="32" cy="21" r="5" fill="#543725" />
        <path d="M23 23 L29 23 L26 28 Z" fill="#f59e0b" stroke="#1a110b" strokeWidth="1.8" strokeLinejoin="round" />
        {/* Feet */}
        <path d="M20 48 L18 52 M22 48 L22 52 M30 48 L30 52 M32 48 L34 52" stroke="#d97706" strokeWidth="2.2" strokeLinecap="round" />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 56 44"
      className="w-[8.4cqw] h-[6.6cqw] transition-all duration-300"
      style={{ filter: lightFilter }}
    >
      {/* Plump pond frog */}
      <path
        d="M12 31 Q6 23 14 17 Q17 9 23 12 Q28 11 33 12 Q39 9 42 17 Q50 23 44 31 Q46 37 36 38 L20 38 Q10 37 12 31 Z"
        fill="#4d8b31"
        stroke="#13260c"
        strokeWidth="2.8"
        strokeLinejoin="round"
      />
      {/* Cream belly & spots */}
      <ellipse cx="28" cy="31" rx="11" ry="6" fill="#d9f99d" stroke="#365314" strokeWidth="1.4" />
      <circle cx="17" cy="24" r="2.2" fill="#365314" opacity="0.65" />
      <circle cx="39" cy="23" r="2.5" fill="#365314" opacity="0.65" />
      {/* Eye bumps (dark shadowed lids so shared glint pops) */}
      <circle cx="21" cy="14" r="3.6" fill="#2f571d" />
      <circle cx="35" cy="14" r="3.6" fill="#2f571d" />
      <path d="M22 23 Q28 26 34 23" fill="none" stroke="#1a2e05" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function LowCoverPropSVG({ kind }: { kind: 'boulder' | 'reeds' }) {
  if (kind === 'reeds') {
    return (
      <svg viewBox="0 0 80 76" className="w-[12.5cqw] h-[11.5cqw] drop-shadow-md">
        <path d="M18 70 Q14 40 10 14" stroke="#1e4620" strokeWidth="4" strokeLinecap="round" fill="none" />
        <path d="M28 72 Q26 42 25 8" stroke="#2d6a30" strokeWidth="4.5" strokeLinecap="round" fill="none" />
        <path d="M40 72 Q42 40 44 10" stroke="#1e4620" strokeWidth="4" strokeLinecap="round" fill="none" />
        <path d="M52 72 Q56 44 62 16" stroke="#2d6a30" strokeWidth="4.2" strokeLinecap="round" fill="none" />
        <path d="M64 70 Q68 46 72 24" stroke="#1e4620" strokeWidth="3.8" strokeLinecap="round" fill="none" />
        <ellipse cx="25" cy="18" rx="3.8" ry="8.5" fill="#5c3a21" stroke="#1c110a" strokeWidth="1.8" />
        <ellipse cx="44" cy="20" rx="3.8" ry="8.5" fill="#5c3a21" stroke="#1c110a" strokeWidth="1.8" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 110 74" className="w-[15.5cqw] h-[10.5cqw] drop-shadow-lg">
      <path
        d="M10 58 Q8 34 26 22 Q48 8 78 18 Q100 28 98 58 Q74 68 38 66 Q16 64 10 58 Z"
        fill="#64748b"
        stroke="#0f172a"
        strokeWidth="3.5"
        strokeLinejoin="round"
      />
      <path d="M24 28 Q48 16 74 23" fill="none" stroke="#94a3b8" strokeWidth="2.5" strokeLinecap="round" opacity="0.7" />
      <path d="M18 48 Q26 38 36 46 Q28 54 18 48 Z" fill="#4d7c0f" stroke="#1a2e05" strokeWidth="1.8" />
      <path d="M72 34 Q82 28 90 38 Q80 44 72 34 Z" fill="#4d7c0f" stroke="#1a2e05" strokeWidth="1.8" />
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
 * Renders raked sand ripples, stone sanctuary dais, Tea Pavilion veranda, and mountain skyline.
 */
export function NinjaGardenBackground() {
  return (
    <div className="absolute inset-0 pointer-events-none overflow-hidden select-none" style={{ background: 'linear-gradient(180deg, #0b1326 0%, #15223b 45%, #192942 100%)' }}>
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
        <path d="M0 140 Q180 55 360 115 Q520 25 690 105 Q850 50 1000 130 L1000 0 L0 0 Z" fill="#090f1d" opacity="0.85" />
        <circle cx="835" cy="78" r="36" fill="#e2e8f0" opacity="0.88" />
        <circle cx="823" cy="72" r="30" fill="#cbd5e1" opacity="0.25" />

        <rect x="180" y="135" width="760" height="810" rx="46" fill="#1e293b" stroke="#334155" strokeWidth="3" opacity="0.62" />
        <rect x="196" y="150" width="728" height="780" rx="38" fill="url(#ng-sand-ripples)" />

        <ellipse cx="520" cy="520" rx="140" ry="72" fill="none" stroke="#cbd5e1" strokeWidth="2" strokeDasharray="8 6" opacity="0.16" />
        <ellipse cx="500" cy="175" rx="120" ry="58" fill="#25324a" stroke="#475569" strokeWidth="3" opacity="0.72" />

        {[
          [200, 820], [285, 760], [375, 705], [440, 610], [450, 440], [475, 330], [495, 245]
        ].map(([sx, sy], i) => (
          <ellipse key={i} cx={sx} cy={sy} rx="24" ry="13" fill="#334155" stroke="#0f172a" strokeWidth="2.5" opacity="0.75" />
        ))}

        <rect x="38" y="210" width="132" height="580" rx="20" fill="#231c1a" stroke="#44362f" strokeWidth="3" opacity="0.88" />
        <line x1="60" y1="228" x2="60" y2="770" stroke="#78350f" strokeWidth="2" opacity="0.45" />
        <line x1="148" y1="228" x2="148" y2="770" stroke="#78350f" strokeWidth="2" opacity="0.45" />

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
 * - Renders Y-sorted trees, obelisks, terracotta statues, boulders, reeds, braziers, koi pond restoration,
 *   6 distinct hiding methods, exact pixel-aligned shared eye-slits piercing darkness, full-color illuminated
 *   critters, dramatic Lantern ON vs. Moonlight contrast, and smooth 1.85s parabolic Smoke-Scatter leaps.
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
  onToggleBrazier
}: NinjaGardenOverlayProps) {
  const [localTime, setLocalTime] = useState(0);
  const [animNow, setAnimNow] = useState(() => Date.now());
  const isScattering = scatterArcs.length > 0;

  useEffect(() => {
    if (gameTime > 0) return;
    const isTestEnv = typeof process !== 'undefined' && process.env?.NODE_ENV === 'test';
    if (isTestEnv) return;
    const start = Date.now();
    const intervalMs = isScattering ? 45 : 110;
    const timer = window.setInterval(() => {
      const now = Date.now();
      setLocalTime(now - start);
      setAnimNow(now);
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [gameTime, isScattering]);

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
  const restorationProgress = Math.min(
    1,
    (cairnCompletedPhases / totalNinjas) * 0.75 + (foundNinjaCount / totalNinjas) * 0.25
  );

  const isDarkAdapted = !lanternOn && adaptationMoves >= settings.adaptMoves;
  const leafCount = Math.round(4 + settings.windIntensity * 7);
  const hintedSpotId = hintedEntityId ? hidingSlots[hintedEntityId] : null;
  const activeScatterIds = useMemo(() => new Set(scatterArcs.map(a => a.id)), [scatterArcs]);

  return (
    <>
      {/* Progressive Koi Pond */}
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

      {/* Cast Shadow Pools (#0d1322 exact parity with shadow masks) */}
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

      {/* 2.5D Props (Sakura, Obelisks, Terracotta Warriors) */}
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

      {/* Low Cover Props (Mossy Zen Boulders for top_peek & Pond Reeds for pond_reed) */}
      {LOW_COVER_PROPS.map(cover => (
        <div
          key={cover.id}
          data-testid={`low-cover-${cover.id}`}
          className="absolute transform -translate-x-1/2 -translate-y-[68%] pointer-events-none"
          style={{ left: `${cover.x}%`, top: `${cover.y}%`, zIndex: Math.round(cover.y) * 2 }}
        >
          <LowCoverPropSVG kind={cover.kind} />
        </div>
      ))}

      {/* Stationary Tōrō Stone Braziers */}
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
                className="absolute inset-[-70%] rounded-full pointer-events-none animate-pulse"
                style={{
                  background: 'radial-gradient(circle, rgba(251,191,36,0.44) 0%, rgba(245,158,11,0.14) 55%, transparent 78%)'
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

      {/* Hidden Ninjas across 6 Distinct Methods + Pixel-Accurate Eye-Slits Above Veil */}
      {ninjaEntities.map((ninja, idx) => {
        if (defeated.includes(ninja.id)) return null;
        // Hide destination spot while this ninja is mid-air on a Smoke-Scatter arc
        if (activeScatterIds.has(ninja.id)) return null;

        const spotId = hidingSlots[ninja.id] || (ninja.hidingSpotId as string);
        const spot = HIDING_SPOTS.find(s => s.id === spotId) || HIDING_SPOTS[idx % HIDING_SPOTS.length];
        const parentProp = GARDEN_PROPS.find(p => p.id === spot.propId);
        const parentLowCover = LOW_COVER_PROPS.find(p => p.id === spot.propId);

        let zIdx = Math.round(spot.y) * 2 - 1;
        if (parentProp) {
          zIdx = spot.method === 'canopy_perch' ? Math.round(parentProp.y) * 2 + 1 : Math.round(parentProp.y) * 2 - 1;
        } else if (parentLowCover) {
          zIdx = Math.round(parentLowCover.y) * 2 - 1;
        }

        const isRevealing = revealingNinjaId === ninja.id;
        const isSpooked = spookedSpotId === spot.id;
        const isHinted = hintedSpotId === spot.id;

        const cycleMs = settings.glintIntervalMs + idx * 340;
        const phaseMs = (effectiveTime + idx * 710) % cycleMs;
        const inBlinkWindow = phaseMs < settings.glintDurationMs;
        const glintStrength = (isRevealing || isSpooked)
          ? 0
          : inBlinkWindow
            ? getNinjaEyeGlintStrength(spot, heroPos, lanternOn, adaptationMoves, settings.adaptMoves, litBraziers)
            : 0;

        const peekWiggle = spot.kind === 'behind' && spot.method !== 'statue_mimic'
          ? Math.sin(effectiveTime * 0.002 + idx) * 1.5
          : 0;
        const flipX = spot.peekSide === 'right' ? -1 : 1;

        // Visual configuration per hiding method
        let spriteSrc = './sprites/ninja_hide_peek.png';
        let imgFilter = spot.kind === 'behind' ? 'brightness(0.45) contrast(1.06)' : 'none';
        let imgClipPath = 'none';
        let extraTransform = '';
        let spriteSize = '9.6cqw';
        // Measured face eye center for ninja_hide_peek.png: (66.5%, 29.5%)
        let eyeLeftPct = 66.5;
        let eyeTopPct = 29.5;

        if (spot.method === 'edge_peek') {
          imgClipPath = 'inset(0 0 0 28%)';
        } else if (spot.method === 'top_peek') {
          imgClipPath = 'inset(0 0 44% 0)';
          extraTransform = 'translateY(14%)';
        } else if (spot.method === 'canopy_perch') {
          spriteSize = '8.2cqw';
          imgFilter = 'brightness(0.32) contrast(1.1)';
        } else if (spot.method === 'statue_mimic') {
          spriteSrc = './sprites/ninja_revealed.png';
          spriteSize = '11.2cqw';
          // Weathered clay-stone disguise matching Terracotta Warriors!
          imgFilter = isRevealing ? 'none' : 'sepia(0.88) hue-rotate(-14deg) saturate(0.72) brightness(0.68) contrast(1.08)';
          eyeLeftPct = 49.2;
          eyeTopPct = 32.6;
        } else if (spot.method === 'pond_reed') {
          imgClipPath = 'inset(0 0 22% 0)';
        } else if (spot.method === 'ground_shadow') {
          spriteSrc = './sprites/ninja_scatter_shadow.png';
          imgFilter = 'none';
          extraTransform = 'scaleY(0.76) rotate(-14deg)';
          eyeLeftPct = 78.0;
          eyeTopPct = 29.0;
        }

        if (isRevealing) {
          imgFilter = 'none';
          imgClipPath = 'none';
        }

        const boxTransform = `translate(-50%, -68%) scaleX(${flipX}) translateX(${peekWiggle}px) ${extraTransform}`;

        return (
          <React.Fragment key={ninja.id}>
            {/* Body sprite (Y-sorted behind foreground props or merged into shadows) */}
            <div
              data-testid={`hidden-ninja-visual-${ninja.id}`}
              className={`absolute pointer-events-none transition-transform duration-200 ${
                isHinted ? 'ring-2 ring-amber-400 rounded-full animate-pulse' : ''
              }`}
              style={{
                left: `${spot.x}%`,
                top: `${spot.y}%`,
                width: spriteSize,
                height: spriteSize,
                transform: boxTransform,
                zIndex: isRevealing ? 140 : zIdx
              }}
            >
              {isRevealing && (
                <div className="absolute inset-[-30%] flex items-center justify-center text-4xl animate-ping pointer-events-none">
                  💨
                </div>
              )}
              <img
                src={spriteSrc}
                alt="Hidden Ninja"
                className="w-full h-full object-contain select-none"
                style={{
                  filter: imgFilter,
                  clipPath: imgClipPath
                }}
                draggable={false}
              />
            </div>

            {/* Pixel-aligned eye-slit glint layer ABOVE the moonlight veil so eyes always align & pierce dark */}
            <div
              className="absolute pointer-events-none"
              style={{
                left: `${spot.x}%`,
                top: `${spot.y}%`,
                width: spriteSize,
                height: spriteSize,
                transform: boxTransform,
                zIndex: 204
              }}
            >
              <div
                className="absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none"
                style={{ left: `${eyeLeftPct}%`, top: `${eyeTopPct}%` }}
              >
                <SharedEyeSlitsSVG opacity={glintStrength} />
              </div>
              {isSpooked && (
                <div
                  className="absolute -top-6 left-1/2 bg-amber-950/95 border border-amber-400 text-amber-100 rounded-full px-2 py-0.5 text-xs font-bold whitespace-nowrap shadow-lg"
                  style={{ transform: `translateX(-50%) scaleX(${flipX})` }}
                >
                  {lanternOn ? '🏮 Too bright!' : '🌒 Adapting...'}
                </div>
              )}
            </div>

            {/* Exposed clickable hitbox above prop transparent margins */}
            <button
              type="button"
              data-testid={`hidden-ninja-${ninja.id}`}
              data-hiding-kind={spot.kind}
              data-hiding-method={spot.method}
              onClick={(e) => {
                e.stopPropagation();
                onCatchNinja(ninja, spot, e);
              }}
              aria-label="Suspicious Shadow"
              className="absolute transform -translate-x-1/2 -translate-y-[68%] bg-transparent border-0 p-0 cursor-pointer focus:outline-none"
              style={{
                left: `${spot.x}%`,
                top: `${spot.y}%`,
                width: spriteSize,
                height: spriteSize,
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

      {/* Nocturnal Critters (dark in shadow, full-color when illuminated by Lantern or Brazier!) */}
      {critters.map((critter, idx) => {
        const perch = CRITTER_PERCHES.find(p => p.id === critter.perchId) || CRITTER_PERCHES[0];
        const isLit = isPointLitByGardenLight(perch, heroPos, lanternOn, litBraziers);
        const cycleMs = settings.glintIntervalMs + 420 * (idx + 1);
        const phaseMs = (effectiveTime + 450 * (idx + 1)) % cycleMs;
        const blinkOn = phaseMs < settings.glintDurationMs * 1.15;
        // Critters keep blinking even when lit (Lantern Test!)
        const eyeOpacity = blinkOn ? (isLit || lanternOn || isDarkAdapted ? 0.9 : 0.45) : 0;
        const critterEyeTop = critter.kind === 'owl' ? '37%' : '32%';

        return (
          <React.Fragment key={critter.id}>
            <div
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
              <CritterSpriteSVG kind={critter.kind} isLit={isLit} />
            </div>

            {/* Critter eye-slit glint above moonlight veil */}
            <div
              className="absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none"
              style={{
                left: `${perch.x}%`,
                top: `${perch.y}%`,
                width: '8.4cqw',
                height: '8.4cqw',
                zIndex: 204
              }}
            >
              <div
                className="absolute left-1/2 -translate-x-1/2 -translate-y-1/2"
                style={{ top: critterEyeTop }}
              >
                <SharedEyeSlitsSVG opacity={eyeOpacity} />
              </div>
            </div>
          </React.Fragment>
        );
      })}

      {/* Smooth Parabolic Smoke-Scatter Arcs + Trajectory Trails (1.85s) */}
      {scatterArcs.length > 0 && (
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 w-full h-full pointer-events-none" style={{ zIndex: 202 }}>
          {scatterArcs.map(arc => {
            const mx = (arc.fromX + arc.toX) * 0.5;
            const my = Math.min(arc.fromY, arc.toY) - 14;
            return (
              <path
                key={`trail-${arc.id}`}
                d={`M ${arc.fromX} ${arc.fromY} Q ${mx} ${my} ${arc.toX} ${arc.toY}`}
                fill="none"
                stroke="#cbd5e1"
                strokeWidth="0.6"
                strokeDasharray="1.8 1.4"
                opacity="0.7"
              />
            );
          })}
        </svg>
      )}

      {scatterArcs.map(arc => {
        const elapsed = Math.max(0, animNow - (arc.startedAt || animNow));
        const rawT = Math.min(1, elapsed / SCATTER_FLIGHT_MS);
        // Smooth ease-in-out along quadratic Bezier leap arc
        const t = rawT < 0.5 ? 2 * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 2) / 2;
        const mx = (arc.fromX + arc.toX) * 0.5;
        const my = Math.min(arc.fromY, arc.toY) - 16;
        const curX = (1 - t) * (1 - t) * arc.fromX + 2 * (1 - t) * t * mx + t * t * arc.toX;
        const curY = (1 - t) * (1 - t) * arc.fromY + 2 * (1 - t) * t * my + t * t * arc.toY;
        const isLanding = elapsed >= SCATTER_FLIGHT_MS;

        return (
          <React.Fragment key={`arc-${arc.id}-${arc.toX}-${arc.toY}`}>
            {/* Origin smoke puff */}
            {elapsed < 650 && (
              <div
                className="absolute -translate-x-1/2 -translate-y-1/2 text-3xl pointer-events-none animate-ping"
                style={{ left: `${arc.fromX}%`, top: `${arc.fromY}%`, zIndex: 203 }}
              >
                💨
              </div>
            )}
            {/* Smoothly leaping ninja sprite */}
            {!isLanding ? (
              <div
                data-testid={`scatter-arc-${arc.id}`}
                className="absolute transform -translate-x-1/2 -translate-y-1/2 pointer-events-none"
                style={{
                  left: `${curX}%`,
                  top: `${curY}%`,
                  zIndex: 206
                }}
              >
                <img
                  src={arc.isShadow ? './sprites/ninja_scatter_shadow.png' : './sprites/ninja_scatter.png'}
                  alt="Leaping Ninja"
                  className="w-[10.5cqw] h-[10.5cqw] object-contain select-none drop-shadow-xl"
                  style={{
                    transform: arc.toX < arc.fromX ? 'scaleX(-1)' : 'none'
                  }}
                  draggable={false}
                />
              </div>
            ) : (
              /* Landing puff at destination before tucking into cover */
              <div
                data-testid={`scatter-arc-${arc.id}`}
                className="absolute -translate-x-1/2 -translate-y-1/2 text-3xl pointer-events-none animate-pulse"
                style={{ left: `${arc.toX}%`, top: `${arc.toY}%`, zIndex: 206 }}
              >
                💨
              </div>
            )}
          </React.Fragment>
        );
      })}

      {/* Scatter notification pill so player always understands what is happening */}
      {scatterArcs.length > 0 && (
        <div
          data-testid="ninja-scatter-banner"
          className="absolute top-14 left-1/2 -translate-x-1/2 z-[210] bg-slate-950/90 border border-slate-400/60 text-slate-100 px-3 py-1 rounded-full text-xs font-bold shadow-xl pointer-events-none"
        >
          💨 Ninjas scattered to new hiding spots!
        </div>
      )}

      {/* Hard-Mode Kawarimi Decoy Logs */}
      {decoyLogs.map(log => (
        <div
          key={log.id}
          data-testid={`kawarimi-log-${log.id}`}
          className="absolute transform -translate-x-1/2 -translate-y-1/2 pointer-events-none"
          style={{ left: `${log.x}%`, top: `${log.y}%`, zIndex: Math.round(log.y) * 2 - 1 }}
        >
          <KawarimiLogSVG />
        </div>
      ))}

      {/* Handheld Glowing Lantern Held Next to Hero when Lantern ON */}
      {lanternOn && (
        <div
          data-testid="hero-held-lantern"
          className="absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none"
          style={{ left: `${heroPos.x + 2.8}%`, top: `${heroPos.y - 1.4}%`, zIndex: Math.round(heroPos.y) * 2 + 2 }}
        >
          <span className="text-[3.8cqw] drop-shadow-[0_0_10px_rgba(251,191,36,0.95)]">🏮</span>
        </div>
      )}

      {/* Dramatic 3-Light Contrast Veil: Warm Amber Lantern Beam vs. Silvery Moonlight + Noise */}
      <div
        data-testid="ninja-moonlight-veil"
        data-lantern-on={lanternOn ? 'true' : 'false'}
        className="absolute inset-0 pointer-events-none transition-all duration-500"
        style={{
          zIndex: 130,
          background: lanternOn
            ? `radial-gradient(circle at ${heroPos.x}% ${heroPos.y}%, rgba(254,240,138,0.16) 0%, rgba(245,158,11,0.12) 12%, rgba(8,12,24,0.72) ${HERO_LANTERN_SCOUT_RADIUS + 4}%)`
            : isDarkAdapted
              ? `radial-gradient(circle at ${heroPos.x}% ${heroPos.y}%, rgba(148,163,184,0.06) 0%, rgba(12,20,40,${Math.max(0.14, 0.22 - restorationProgress * 0.1)}) 58%)`
              : `radial-gradient(circle at ${heroPos.x}% ${heroPos.y}%, rgba(15,23,42,0.34) 0%, rgba(8,14,28,0.56) 45%)`
        }}
      >
        {/* Warm amber glow ring around Hero when Lantern ON */}
        {lanternOn && (
          <div
            className="absolute transform -translate-x-1/2 -translate-y-1/2 rounded-full pointer-events-none"
            style={{
              left: `${heroPos.x}%`,
              top: `${heroPos.y}%`,
              width: '36%',
              height: '36%',
              background: 'radial-gradient(circle, rgba(251,191,36,0.28) 0%, rgba(245,158,11,0.08) 55%, transparent 74%)'
            }}
          />
        )}

        {/* Warm light cutouts around lit Tōrō braziers */}
        {GARDEN_BRAZIERS.filter(b => litBraziers.includes(b.id)).map(b => (
          <div
            key={`brazier-glow-${b.id}`}
            className="absolute transform -translate-x-1/2 -translate-y-1/2 rounded-full pointer-events-none"
            style={{
              left: `${b.x}%`,
              top: `${b.y}%`,
              width: `${b.radius * 2.1}%`,
              height: `${b.radius * 2.1}%`,
              background: 'radial-gradient(circle, rgba(251,191,36,0.28) 0%, rgba(245,158,11,0.08) 55%, transparent 75%)'
            }}
          />
        ))}

        {/* Lightweight textured nocturnal noise grain */}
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
        className="absolute transform -translate-x-1/2 pointer-events-none text-[1.4cqw] font-bold text-amber-200/80 tracking-wide"
        style={{ left: `${TEA_PAVILION_CAMP.x}%`, top: `${TEA_PAVILION_CAMP.y + 7}%`, zIndex: 25 }}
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
            ? 'bg-amber-500/95 border-amber-200 text-stone-950 hover:bg-amber-400 shadow-amber-500/30'
            : 'bg-slate-900/90 border-sky-400/70 text-sky-100 hover:bg-slate-800 shadow-sky-900/40'
        }`}
        title={lanternOn ? 'Click to switch Lantern OFF and stalk in moonlight' : 'Click to switch Lantern ON to scout & illuminate'}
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
