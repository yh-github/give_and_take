import React from 'react';
import { SweetAlienSprite } from './components.tsx';
import type { EntitySpriteRenderContext } from '../sea_shared/renderEntityShared.tsx';

export function renderSweetAlienEntity(ctx: EntitySpriteRenderContext) {
  const { ent, rewardItem, isGoal, isDefeated } = ctx;
  return (
    <SweetAlienSprite
      entityId={ent.id}
      emoji={ent.emoji || rewardItem?.emoji}
      isGoal={isGoal}
      isDefeated={isDefeated}
    />
  );
}

export function renderSweetAlienEntityOverlay(ctx: EntitySpriteRenderContext) {
  if (ctx.ent.id !== 'water_alien') return null;
  return (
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
  );
}
