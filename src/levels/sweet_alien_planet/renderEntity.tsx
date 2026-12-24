import React from 'react';
import { SpriteIcon } from '../../components/sprites/SpriteIcon.tsx';
import { AlienPond, IngredientPatch, SweetAlienSprite } from './components.tsx';
import { CONE_SLOTS, coneFitsOrder, isFinishedCone, scoopsOf, type IceCreamOrder } from './cones.ts';
import { IceCreamConstraintBubble } from './IceCreamOrderCard.tsx';
import { lookOf } from './data.ts';
import { guardOf, type SweetAlienRole } from './rules.ts';
import type { EntitySpriteRenderContext } from '../sea_shared/renderEntityShared.tsx';

/**
 * An alien's order with the last wrong cone it ate and the cones in the backpack: how far along the unfinished ones are,
 * and whether the finished ones fit (unless the order leaves that to the player). What the Ice Cream Girl does.
 */
export function renderSweetAlienBubble({ ent, level, inventory, dislikedItem }: EntitySpriteRenderContext) {
  const role = ent.role as SweetAlienRole | undefined;
  if (role === 'girl') {
    return (
      <div data-testid="girl-bubble" className="flex flex-col items-center gap-0.5 text-stone-800">
        <span>🍓 ➔ 🪣 ➔ 🍦</span>
        {ent.offersToppings ? <span>🍒 + 🍦</span> : null}
        <span>🍦 ➔ 😋</span>
      </div>
    );
  }
  const order = ent.order as IceCreamOrder | undefined;
  if (!order) return null;
  const cones = [...new Set(inventory)].filter(id => scoopsOf(id) && !(order.hidesVerdict && isFinishedCone(id)));
  const pictureOf = (id: string) => (
    <SpriteIcon id={id} spriteSrc={level.items.find(i => i.id === id)?.spriteSrc} emoji="🍦" />
  );
  return (
    <div className="flex flex-col items-center gap-1">
      <IceCreamConstraintBubble
        constraints={order.rules}
        targetSlots={order.slots}
        compact={false}
        className="!border-0 !shadow-none !p-0 !gap-3"
      />
      {dislikedItem && (
        <div
          data-testid="disliked-cone"
          className="flex items-center gap-1 border-t-2 border-stone-200 pt-1 text-4xl"
        >
          <span className="text-2xl">🤢</span>
          {pictureOf(dislikedItem)}
        </div>
      )}
      {cones.length > 0 && (
        <div className="flex flex-wrap items-center justify-center gap-2 border-t-2 border-stone-200 pt-1">
          {cones.map(id => {
            const scoops = scoopsOf(id)!.length;
            const isFinished = isFinishedCone(id);
            const fits = coneFitsOrder(id, order);
            return (
              <span key={id} data-testid={isFinished ? 'cone-verdict' : 'cone-progress'} data-fits={fits} className="flex items-center text-4xl">
                {pictureOf(id)}
                <span
                  dir="ltr"
                  className={`text-base font-black ${!isFinished ? 'text-stone-500' : fits ? 'text-emerald-600' : 'text-rose-500'}`}
                >
                  {!isFinished ? `${scoops}/${CONE_SLOTS}` : fits ? '✓' : '✗'}
                </span>
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function renderSweetAlienEntity(ctx: EntitySpriteRenderContext) {
  const { ent, rewardItem, isGoal, isDefeated, defeated, dislikedItem } = ctx;
  if ((ent.role as SweetAlienRole | undefined) === 'patch') {
    return <IngredientPatch emoji={rewardItem?.emoji ?? '❓'} isGuarded={guardOf(ent, defeated) !== null} />;
  }
  // Things that lie around are drawn like in any level.
  if (ent.isPreset) return undefined;
  return (
    // A new wrong cone starts the shudder again.
    <div key={dislikedItem ?? 'content'} className={`relative ${dislikedItem ? 'animate-inventory-shake' : ''}`}>
      <SweetAlienSprite
        entityId={ent.id}
        emoji={ent.emoji || rewardItem?.emoji}
        isGoal={isGoal}
        isDefeated={isDefeated}
      />
      {dislikedItem && (
        <span data-testid="unhappy-alien" className="absolute -top-2 -right-2 z-30 text-3xl leading-none pointer-events-none">
          🤢
        </span>
      )}
    </div>
  );
}

/** The pond behind a Water Alien and its payment, and the water in front of the alien. */
export function renderSweetAlienEntityOverlay(ctx: EntitySpriteRenderContext) {
  if (lookOf(ctx.ent.id) !== 'water_alien') return null;
  return (
    <>
      <AlienPond />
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
    </>
  );
}
