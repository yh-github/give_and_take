import type { SpriteAsset } from './types.ts';
import { LanternfishSprite } from './items/LanternfishSprite.tsx';
import { GoldNuggetSprite } from './items/GoldNuggetSprite.tsx';
import {
  SeaCrownSprite,
  EnchantedTridentSprite,
  TidecallerOrbSprite
} from './items/MagicalSeaRelicSprites.tsx';

/**
 * Central sprite registry mapping item/entity IDs (or explicit `spriteId` keys)
 * to either inline React SVG components (`kind: 'svg'`) or raster/external image assets (`kind: 'image'`).
 * Anything not registered here automatically falls back to its emoji.
 */
export const SPRITE_REGISTRY: Record<string, SpriteAsset> = {
  rope: {
    kind: 'image',
    src: './sprites/rope.png',
    alt: 'Rope'
  },
  lantern: {
    kind: 'image',
    src: './sprites/old_lantern.png',
    alt: 'Lantern'
  },
  blowfish: {
    kind: 'svg',
    Component: LanternfishSprite,
    label: 'Lanternfish'
  },
  gold_nugget: {
    kind: 'svg',
    Component: GoldNuggetSprite,
    label: 'Gold Nugget'
  },
  sea_crown: {
    kind: 'svg',
    Component: SeaCrownSprite,
    label: 'Sea Crown'
  },
  enchanted_trident: {
    kind: 'svg',
    Component: EnchantedTridentSprite,
    label: 'Arcane Trident'
  },
  tide_orb: {
    kind: 'svg',
    Component: TidecallerOrbSprite,
    label: 'Tidecaller Orb'
  },
  sea_witch: {
    kind: 'image',
    src: './sprites/sea_witch.png',
    alt: 'Sea Witch'
  },
  miner: {
    kind: 'image',
    src: './sprites/miner.png',
    alt: 'Dwarven Miner'
  },
  baker: {
    kind: 'image',
    src: './sprites/village_baker.png',
    alt: 'Baker'
  },
  farmer: {
    kind: 'image',
    src: './sprites/village_farmer.png',
    alt: 'Farmer'
  },
  fisherman: {
    kind: 'image',
    src: './sprites/village_fisherman.png',
    alt: 'Pier Fisherman'
  },
  carpenter: {
    kind: 'image',
    src: './sprites/village_toolmaker.png',
    alt: 'Village Toolmaker'
  },
  forage_apple: {
    kind: 'image',
    src: './sprites/apple_tree.png',
    alt: 'Orchard Apple Tree'
  },
  emerald: {
    kind: 'image',
    src: './sprites/emerald.png',
    alt: 'Emerald'
  },
  chalice: {
    kind: 'image',
    src: './sprites/chalice.png',
    alt: 'Dwarven Chalice'
  },
  ninja_revealed: {
    kind: 'image',
    src: './sprites/ninja_revealed.png',
    alt: 'Shadow Ninja'
  },
  zen_cairn: {
    kind: 'image',
    src: './sprites/moon_gate_open_front.png',
    alt: 'Moon-Gate Portal'
  },
  pyrite_cluster: {
    kind: 'image',
    src: './sprites/pyrite_cluster.png',
    alt: 'Pyrite Cubes'
  },
  quartz_cluster: {
    kind: 'image',
    src: './sprites/quartz_cluster.png',
    alt: 'Quartz Cluster'
  },
  geode_half: {
    kind: 'image',
    src: './sprites/geode_half.png',
    alt: 'Quartz Geode'
  },
  banded_basalt: {
    kind: 'image',
    src: './sprites/banded_basalt.png',
    alt: 'Banded Basalt'
  },
  ammonite_fossil: {
    kind: 'image',
    src: './sprites/ammonite_fossil.png',
    alt: 'Ammonite Fossil'
  },
  hagstone: {
    kind: 'image',
    src: './sprites/hagstone.png',
    alt: 'Hagstone'
  },
  hagstone_jade: {
    kind: 'image',
    src: './sprites/hagstone_jade.png',
    alt: 'Jade Hagstone'
  },
  hagstone_rose: {
    kind: 'image',
    src: './sprites/hagstone_rose.png',
    alt: 'Rose Hagstone'
  },
  moon_shard: {
    kind: 'image',
    src: './sprites/unused/moon_shard.png',
    alt: 'Moonstone Shard'
  },
  amber_drop: {
    kind: 'image',
    src: './sprites/unused/amber_drop.png',
    alt: 'Sunstone Tear'
  },
  river_pebble: {
    kind: 'image',
    src: './sprites/unused/river_pebble.png',
    alt: 'Zen River Pebble'
  },
  jade_magatama: {
    kind: 'image',
    src: './sprites/unused/jade_magatama.png',
    alt: 'Carved Magatama'
  },
  pond_lily: {
    kind: 'image',
    src: './sprites/pond_lily.png',
    alt: 'Moonlit Pond Lily'
  },
  gold_koban: {
    kind: 'image',
    src: './sprites/gold_koban.png',
    alt: 'Gold Koban'
  },
  brass_mirror: {
    kind: 'image',
    src: './sprites/brass_mirror.png',
    alt: 'Brass Mirror'
  },
  stone_seal: {
    kind: 'image',
    src: './sprites/unused/stone_seal.png',
    alt: 'Carved Stone Seal'
  },
  shinobi_scroll: {
    kind: 'image',
    src: './sprites/shinobi_scroll.png',
    alt: 'Shinobi Scroll'
  },
  smoke_pouch: {
    kind: 'image',
    src: './sprites/smoke_pouch.png',
    alt: 'Smoke Pouch'
  },
  stone_token: {
    kind: 'image',
    src: './sprites/stone_token.png',
    alt: 'Rune Keystone'
  }
};

const ENTITY_SPRITE_PREFIXES = ['miner', 'ninja', 'baker', 'farmer', 'fisherman', 'carpenter'] as const;

export function resolveSpriteAsset(id?: string | null, spriteSrc?: string | null): SpriteAsset | null {
  if (spriteSrc) {
    return {
      kind: 'image',
      src: spriteSrc,
      alt: id || undefined
    };
  }
  if (!id) return null;
  if (SPRITE_REGISTRY[id]) return SPRITE_REGISTRY[id];

  for (const prefix of ENTITY_SPRITE_PREFIXES) {
    if (id.startsWith(`${prefix}_`) && SPRITE_REGISTRY[prefix]) {
      return SPRITE_REGISTRY[prefix];
    }
  }
  return null;
}

export function hasCustomSprite(id?: string | null, spriteSrc?: string | null): boolean {
  return Boolean(resolveSpriteAsset(id, spriteSrc));
}
