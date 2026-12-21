import React from 'react';
import { SpriteIcon } from '../../components/sprites/SpriteIcon.tsx';
import type { CSSCustomProperties } from '../../types/index.ts';
import { CaptainsTreasureSVG, ShipwreckWitchSVG } from '../shipwreck/components.tsx';
import { GiantClamSVG, InteractiveKelpSVG, SeabedSandMoundSVG } from '../underwater/components.tsx';
import { AquaticPresetBadge, type EntitySpriteRenderContext } from './renderEntityShared.tsx';

export function createShipwreckEntityRenderer(tiltDeg: number) {
  return function renderShipwreckEntity(ctx: EntitySpriteRenderContext) {
    const {
      ent, isDefeated, isAlerting, isGoal, isBuried, isDigger, isClam, isMurkyFar,
      isTransformed, isMagicAnimating, bodyCarriesShadow, rewardItem, rewardCount,
      entitySpriteId, entitySpriteSrc, vaultReqEmojis
    } = ctx;

    if (ent.id === 'sea_witch') {
      return (
        <ShipwreckWitchSVG
          isTransformed={isTransformed}
          reqEmojis={vaultReqEmojis}
          emoji={ent.emoji}
          spriteSrc={ent.spriteSrc}
          isCastingMagic={isMagicAnimating}
        />
      );
    }
    if (ent.id === 'captains_chest') {
      return (
        <CaptainsTreasureSVG
          isDefeated={isDefeated}
          isTransformed={isTransformed}
          isAlerting={isAlerting}
          reqEmojis={vaultReqEmojis}
          tiltDeg={tiltDeg}
        />
      );
    }
    if (ent.id === 'marooned_spirit') {
      return (
        <div
          data-testid="marooned-spirit"
          className={`relative flex items-center justify-center ${
            isDefeated
              ? 'pointer-events-none animate-ghost-ascend'
              : isAlerting
                ? 'animate-troll-mad'
                : ''
          }`}
        >
          {!isDefeated && (
            <div
              data-testid="marooned-spirit-glow"
              aria-hidden="true"
              className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[18cqw] h-[18cqw] rounded-full pointer-events-none -z-10 animate-pulse drop-shadow-xl"
              style={{
                background:
                  'radial-gradient(circle, rgba(186,230,253,0.72) 0%, rgba(103,232,249,0.34) 48%, rgba(34,211,238,0) 76%)'
              }}
            />
          )}
          <span className={`inline-block ${isDefeated ? '' : 'animate-bob'}`}>
            <span className={`inline-block ${bodyCarriesShadow ? 'drop-shadow-xl' : ''}`}>
              <span className="inline-block drop-shadow-[0_0_14px_rgba(125,211,252,0.85)]">
                {ent.emoji || '👻'}
              </span>
            </span>
          </span>
          {isDefeated && (
            <>
              <span
                aria-hidden="true"
                className="absolute -bottom-1 left-0 text-[3.5cqw] pointer-events-none animate-ghost-wisp"
                style={{ '--wisp-dx': '-3cqw', animationDelay: '0ms' } as CSSCustomProperties}
              >
                ✨
              </span>
              <span
                aria-hidden="true"
                className="absolute -bottom-2 left-1/2 -translate-x-1/2 text-[3cqw] pointer-events-none animate-ghost-wisp"
                style={{ '--wisp-dx': '2cqw', animationDelay: '180ms' } as CSSCustomProperties}
              >
                ✨
              </span>
              <span
                aria-hidden="true"
                className="absolute -bottom-1 right-0 text-[3.5cqw] pointer-events-none animate-ghost-wisp"
                style={{ '--wisp-dx': '4cqw', animationDelay: '320ms' } as CSSCustomProperties}
              >
                ✨
              </span>
            </>
          )}
        </div>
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
  };
}
