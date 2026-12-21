import React from 'react';
import { SpriteIcon } from '../../components/sprites/SpriteIcon.tsx';
import type { CSSCustomProperties } from '../../types/index.ts';
import {
  GiantClamSVG,
  GiantOctopusBreachSVG,
  InteractiveKelpSVG,
  SeabedSandMoundSVG,
  SeaWitchGrottoSVG,
  SunkenVaultSVG
} from './components.tsx';
import {
  AquaticPresetBadge,
  DEFEATED_FADE,
  type EntitySpriteRenderContext
} from '../sea_shared/renderEntityShared.tsx';

export function renderUnderwaterEntity(ctx: EntitySpriteRenderContext) {
  const {
    ent, isDefeated, isSelected, isAnimating, isAlerting, isGoal, isBuried, isDigger, isClam,
    isElevator, isMermaid, isMurkyFar, isTransformed, hasDeepTreasure, isMagicAnimating,
    isCustomEntity, bodyCarriesShadow, visualY, rewardItem, rewardCount, entitySpriteId,
    entitySpriteSrc, returnRelicId, returnRelicItem, returnRelicEmoji, vaultReqEmojis
  } = ctx;

  if (ent.id === 'sea_witch') {
    return (
      <SeaWitchGrottoSVG
        isTransformed={isTransformed}
        hasDeepTreasure={hasDeepTreasure}
        returnRelicId={returnRelicItem?.spriteId || returnRelicId}
        returnRelicEmoji={returnRelicEmoji}
        emoji={ent.emoji}
        spriteSrc={ent.spriteSrc}
        isCastingMagic={isMagicAnimating}
        carriesEntityShadow={bodyCarriesShadow}
      />
    );
  }
  if (ent.id === 'giant_octopus') {
    return (
      <GiantOctopusBreachSVG
        isDefeated={isDefeated}
        isAlerting={isAlerting}
        isMurkyFar={isMurkyFar}
        carriesEntityShadow={bodyCarriesShadow}
      />
    );
  }
  if (ent.id === 'sunken_vault') {
    return (
      <SunkenVaultSVG
        reqEmojis={vaultReqEmojis}
        isDefeated={isDefeated}
        isAlerting={isAlerting}
        isMurkyFar={isMurkyFar}
      />
    );
  }
  if (ent.isPreset === 'sand_mound') {
    return (
      <SeabedSandMoundSVG
        rewardId={!isDefeated ? (rewardItem?.spriteId || rewardItem?.id) : null}
        rewardSpriteSrc={!isDefeated ? rewardItem?.spriteSrc : null}
        rewardEmoji={!isDefeated ? (rewardItem?.emoji || ent.emoji) : null}
        isDefeated={isDefeated}
        isMurkyFar={isMurkyFar}
      />
    );
  }
  if (ent.isPreset === 'kelp') {
    return <InteractiveKelpSVG variant="harvest" carriesEntityShadow={bodyCarriesShadow} />;
  }
  if (ent.isPreset) {
    return (
      <AquaticPresetBadge
        entitySpriteId={entitySpriteId}
        entitySpriteSrc={entitySpriteSrc}
        emoji={ent.emoji || rewardItem?.emoji}
        bodyCarriesShadow={bodyCarriesShadow}
      />
    );
  }
  if (isElevator) {
    return (
      <div className="relative flex flex-col items-center">
        <div
          data-testid="dolphin-sprite"
          style={!isCustomEntity && !isAnimating ? { animationPlayState: isSelected ? 'paused' : 'running' } : undefined}
          className={`relative w-[18cqw] h-[18cqw] flex items-center justify-center text-[12cqw] font-sans ${
            !isCustomEntity && !isAnimating
              ? (visualY > 40 ? 'animate-dolphin-idle' : 'animate-dolphin-playful')
              : ''
          } ${isAlerting ? 'animate-troll-mad' : ''}`}
        >
          <span className={`inline-block ${bodyCarriesShadow ? 'drop-shadow-xl' : ''}`}>
            <span className="inline-block drop-shadow-2xl">
              <span className={!isCustomEntity ? 'inline-block scale-x-[-1]' : 'inline-block'}>
                <SpriteIcon id="dolphin" spriteSrc={ent.spriteSrc} emoji={ent.emoji} />
              </span>
            </span>
          </span>
        </div>
      </div>
    );
  }
  if (isMermaid) {
    return (
      <div
        data-testid={`mermaid-orbit-${ent.id}`}
        className={ent.orbit ? 'animate-mermaid-orbit-x' : ''}
        style={{
          '--orbit-rx': `${(ent.orbit?.rx ?? 18) * 0.72}cqw`,
          '--orbit-dur': `${ent.orbit?.duration ?? 8}s`,
          '--orbit-delay': `${ent.orbit?.delay ?? 0}s`,
          animationPlayState: (isSelected || isDefeated) ? 'paused' : 'running'
        } as CSSCustomProperties}
      >
        <div
          className={ent.orbit ? 'animate-mermaid-orbit-y' : ''}
          style={{
            '--orbit-ry': `${(ent.orbit?.ry ?? 8) * 0.65}cqw`,
            '--orbit-dur': `${ent.orbit?.duration ?? 8}s`,
            '--orbit-delay': `${ent.orbit?.delay ?? 0}s`,
            animationPlayState: (isSelected || isDefeated) ? 'paused' : 'running'
          } as CSSCustomProperties}
        >
          <div className={`flex items-center justify-center text-[11cqw] ${!isAnimating ? 'animate-mermaid-swim' : ''}`}>
            <div className={bodyCarriesShadow ? 'drop-shadow-xl' : ''}>
              <div className={`drop-shadow-xl transition-all duration-700 ease-in-out ${isDefeated ? DEFEATED_FADE : ''}`}>
                <SpriteIcon id={entitySpriteId} spriteSrc={entitySpriteSrc} emoji={ent.emoji} />
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }
  if (isClam) {
    return (
      <GiantClamSVG
        isDefeated={isDefeated}
        isBuried={isBuried}
        isDigger={isDigger}
        isGoal={isGoal}
        isAlerting={isAlerting}
        rewardId={!isDefeated && !isBuried ? (rewardItem?.spriteId || rewardItem?.id) : null}
        rewardSpriteSrc={!isDefeated && !isBuried ? rewardItem?.spriteSrc : null}
        rewardEmoji={!isDefeated && !isBuried ? rewardItem?.emoji : null}
        rewardCount={rewardCount}
        isMurkyFar={isMurkyFar}
      />
    );
  }
  return <SpriteIcon id={entitySpriteId} spriteSrc={entitySpriteSrc} emoji={ent.emoji} />;
}
