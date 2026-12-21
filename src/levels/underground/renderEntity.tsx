import React from 'react';
import { SpriteIcon } from '../../components/sprites/SpriteIcon.tsx';
import { SpiderWebAccentSVG } from './components.tsx';
import type { EntitySpriteRenderContext } from '../sea_shared/renderEntityShared.tsx';

export function renderUndergroundEntity(ctx: EntitySpriteRenderContext) {
  const { ent, entitySpriteId, entitySpriteSrc, rewardItem } = ctx;
  if (ent.isExit || ent.containerType === 'crate' || ent.containerType === 'mound' || ent.containerType === 'ore_vein') {
    return undefined;
  }
  return (
    <div className={`relative inline-flex items-center justify-center ${ent.isPreset ? 'animate-bob' : ''}`}>
      {ent.id?.startsWith('spider') && <SpiderWebAccentSVG />}
      <SpriteIcon
        id={entitySpriteId}
        spriteSrc={entitySpriteSrc}
        emoji={ent.emoji || rewardItem?.emoji}
      />
    </div>
  );
}
