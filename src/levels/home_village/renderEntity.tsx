import React from 'react';
import { SpriteIcon } from '../../components/sprites/SpriteIcon.tsx';
import { OrchardTreeSVG, RaftDockSVG, TimberTreeSVG } from './components.tsx';
import type { EntitySpriteRenderContext } from '../sea_shared/renderEntityShared.tsx';

export function renderHomeVillageEntity(ctx: EntitySpriteRenderContext) {
  const {
    ent, isDefeated, isSelected, isAnimating, riverRaftBuildStage,
    entitySpriteId, entitySpriteSrc, rewardItem
  } = ctx;

  if (ent.id === 'forage_apple') {
    return (
      <OrchardTreeSVG
        isPicked={isDefeated}
        isSelected={isSelected}
        isAnimating={isAnimating}
      />
    );
  }
  if (ent.id.startsWith('timber_tree')) {
    return (
      <TimberTreeSVG
        isDefeated={isDefeated}
        isSelected={isSelected}
        isAnimating={isAnimating}
      />
    );
  }
  if (ent.id === 'raft_dock') {
    return (
      <RaftDockSVG
        buildStage={riverRaftBuildStage}
        isDefeated={isDefeated}
        isSelected={isSelected}
      />
    );
  }
  return (
    <div className={`relative inline-flex items-center justify-center ${ent.isPreset ? 'animate-bob' : ''}`}>
      <SpriteIcon
        id={entitySpriteId}
        spriteSrc={entitySpriteSrc}
        emoji={ent.emoji || rewardItem?.emoji}
        sizeClassName={!ent.isPreset ? 'w-[1.45em] h-[1.45em]' : undefined}
      />
    </div>
  );
}
