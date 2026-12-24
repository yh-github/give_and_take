import React from 'react';
import { ALIEN_SPRITE_CONFIGS, lookOf } from './data.ts';

/** Water Aliens differ in color, so an order is easy to remember by its alien. */
const TINTS: Record<string, string> = {
  water_alien_2: 'hue-rotate(75deg)',
  water_alien_3: 'hue-rotate(-60deg) saturate(1.2)',
  water_alien_4: 'hue-rotate(170deg)'
};

export function CampIcon() {
  return (
    <span className="inline-flex items-center justify-center text-2xl leading-none select-none">
      🧁
    </span>
  );
}

/** A patch where an ingredient grows; dimmed and locked while an alien guards it. */
export function IngredientPatch({ emoji, isGuarded }: { emoji: string; isGuarded: boolean }) {
  return (
    <div data-testid="ingredient-patch" data-guarded={isGuarded} className="relative w-[78px] h-[58px] select-none">
      <div
        aria-hidden="true"
        className="absolute inset-x-0 bottom-0 h-[30px] rounded-[50%] border-2 border-emerald-700/40 bg-gradient-to-b from-lime-200 to-emerald-400"
      />
      <div className={`absolute inset-0 leading-none ${isGuarded ? 'grayscale opacity-60' : ''}`}>
        <span className="absolute left-[4px] bottom-[10px] text-[24px]">{emoji}</span>
        <span className="absolute right-[4px] bottom-[10px] text-[24px]">{emoji}</span>
        <span className="absolute left-1/2 -translate-x-1/2 bottom-[16px] text-[32px]">{emoji}</span>
      </div>
      {isGuarded && <span className="absolute -right-1 -top-1 text-[20px] leading-none">🔒</span>}
    </div>
  );
}

export interface SweetAlienSpriteProps {
  entityId: string;
  emoji?: string;
  isGoal?: boolean;
  isDefeated?: boolean;
}

/**
 * Renders the alien sprites generously sized so the hand-drawn artwork shines.
 * Only the Water Aliens gently bob up and down in the water; the other aliens stay static until they are fed, and sway
 * happily from then on.
 */
export function SweetAlienSprite({
  entityId,
  emoji,
  isGoal = false,
  isDefeated = false
}: SweetAlienSpriteProps) {
  const look = lookOf(entityId);
  const cfg = ALIEN_SPRITE_CONFIGS[look];
  if (!cfg) {
    return <span className="text-4xl leading-none">{emoji ?? '👽'}</span>;
  }

  const isWaterAlien = look === 'water_alien';

  return (
    <div
      data-testid={`sweet-alien-sprite-${entityId}`}
      className="relative flex items-center justify-center select-none pointer-events-none"
      style={{
        width: `${cfg.widthPx}px`,
        height: `${cfg.heightPx}px`,
        filter: TINTS[entityId]
      }}
    >
      {/* Subtle ground shadow for land aliens; water_alien sits inside a translucent water overlay */}
      {!isWaterAlien && (
        <div
          aria-hidden="true"
          className="absolute -bottom-[2px] left-1/2 -translate-x-1/2 w-[62%] h-[12px] rounded-full"
          style={{
            background: 'radial-gradient(ellipse at center, rgba(88, 28, 135, 0.28) 0%, transparent 75%)'
          }}
        />
      )}

      {/* Removed boxy white radial glow on isGoal — keep drop-shadow on the sprite itself clean */}
      {isGoal && !isDefeated && null}

      <img
        src={cfg.spriteSrc}
        alt={cfg.alt}
        draggable={false}
        decoding="async"
        className={`w-full h-full object-contain drop-shadow-[0_6px_12px_rgba(76,29,149,0.22)] select-none pointer-events-none ${isWaterAlien ? 'animate-bob' : isDefeated ? 'animate-sway' : ''}`}
      />
    </div>
  );
}

/** The sweet aqua pond a Water Alien sits in. Drawn behind it, centered on it. */
export function AlienPond() {
  return (
    <div
      data-testid="alien-pond"
      aria-hidden="true"
      className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 -z-10 rounded-full pointer-events-none"
      style={{
        width: '210px',
        height: '132px',
        background:
          'radial-gradient(ellipse at 50% 48%, #a5f3fc 0%, #38bdf8 58%, #0284c7 88%, rgba(251, 207, 232, 0.78) 100%)',
        border: '6px solid rgba(255, 241, 242, 0.65)',
        boxShadow: 'inset 0 6px 18px rgba(12, 74, 110, 0.28), 0 4px 16px rgba(14, 165, 233, 0.22)'
      }}
    >
      <div
        className="absolute left-1/2 top-[44%] -translate-x-1/2 -translate-y-1/2 rounded-full"
        style={{ width: '72%', height: '58%', border: '2px solid rgba(255, 255, 255, 0.4)' }}
      />
    </div>
  );
}

/** Simple pink/purple gradient backdrop, without text. */
export function SweetAlienPlanetBackground() {
  return (
    <div
      data-testid="sweet-alien-planet-bg"
      className="absolute inset-0 w-full h-full overflow-hidden pointer-events-none select-none"
      style={{ background: 'linear-gradient(155deg, #fbcfe8 0%, #f5d0fe 42%, #ddd6fe 78%, #c4b5fd 100%)' }}
    />
  );
}
