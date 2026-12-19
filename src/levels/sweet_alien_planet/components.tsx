import React from 'react';
import { ALIEN_SPRITE_CONFIGS } from './data.ts';

export function CampIcon() {
  return (
    <span className="inline-flex items-center justify-center text-2xl leading-none select-none">
      🧁
    </span>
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
 * Only `water_alien` gently bobs up and down in the water; the other aliens stay static.
 */
export function SweetAlienSprite({
  entityId,
  emoji,
  isGoal = false,
  isDefeated = false
}: SweetAlienSpriteProps) {
  const cfg = ALIEN_SPRITE_CONFIGS[entityId];
  if (!cfg) {
    return <span className="text-4xl leading-none">{emoji ?? '👽'}</span>;
  }

  const isWaterAlien = entityId === 'water_alien';

  return (
    <div
      data-testid={`sweet-alien-sprite-${entityId}`}
      className="relative flex items-center justify-center select-none pointer-events-none"
      style={{
        width: `${cfg.widthPx}px`,
        height: `${cfg.heightPx}px`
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

      {isGoal && !isDefeated && (
        <div
          aria-hidden="true"
          className="absolute inset-[-10px] rounded-full pointer-events-none"
          style={{
            background:
              'radial-gradient(circle at center, rgba(255, 255, 255, 0.42) 0%, rgba(244, 114, 182, 0.16) 52%, transparent 75%)'
          }}
        />
      )}

      <img
        src={cfg.spriteSrc}
        alt={cfg.alt}
        draggable={false}
        decoding="async"
        className={`w-full h-full object-contain drop-shadow-[0_6px_12px_rgba(76,29,149,0.22)] select-none pointer-events-none ${isWaterAlien ? 'animate-bob' : ''}`}
      />
    </div>
  );
}

/**
 * Simple pink/purple gradient backdrop (no text) with an aspect-locked
 * sweet aqua pond positioned under `water_alien`.
 */
export function SweetAlienPlanetBackground() {
  return (
    <div
      data-testid="sweet-alien-planet-bg"
      className="absolute inset-0 w-full h-full overflow-hidden pointer-events-none select-none"
      style={{
        background:
          'linear-gradient(155deg, #fbcfe8 0%, #f5d0fe 42%, #ddd6fe 78%, #c4b5fd 100%)'
      }}
    >
      {/* Overhead sweet berry-aqua pond centered under water_alien (x=22%, y=69%) */}
      <div
        aria-hidden="true"
        className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full"
        style={{
          left: '22%',
          top: '69%',
          width: '210px',
          height: '132px',
          background:
            'radial-gradient(ellipse at 50% 48%, #a5f3fc 0%, #38bdf8 58%, #0284c7 88%, rgba(251, 207, 232, 0.78) 100%)',
          border: '6px solid rgba(255, 241, 242, 0.65)',
          boxShadow:
            'inset 0 6px 18px rgba(12, 74, 110, 0.28), 0 4px 16px rgba(14, 165, 233, 0.22)'
        }}
      >
        <div
          className="absolute left-1/2 top-[44%] -translate-x-1/2 -translate-y-1/2 rounded-full"
          style={{
            width: '72%',
            height: '58%',
            border: '2px solid rgba(255, 255, 255, 0.4)'
          }}
        />
      </div>
    </div>
  );
}
