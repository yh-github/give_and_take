/**
 * Ship Wreck v2: what each difficulty tier consists of (docs/HEADLESS_ENGINE_PLAN.md §6.2).
 *
 * The Sea Witch wants two treasures, then the Marooned Spirit in the bow wants the rest. The lower the tier, the more
 * salvage floats around for free; from Hard on, traders near the entrance waste what the bundles need.
 */
import type { TradeSpec } from '../sea_shared/tiers.ts';

export type ShipwreckV2ItemRole =
  /** Free salvage. `spareSalvage` is not needed for the solution. */
  | 'salvage1' | 'salvage2' | 'salvage3' | 'spareSalvage'
  /** Starting items. */
  | 'sea_kelp' | 'shell'
  | 'witch1' | 'witch2'
  /** The spirit wants this one in numbers. */
  | 'bundle'
  | 'spirit'
  | 'relic1' | 'relic2'
  /** Nobody wants it. */
  | 'useless';

export interface ShipwreckV2Trade extends TradeSpec<ShipwreckV2ItemRole> {
  /** Goes to a giant clam first, when the clam setting allows. */
  preferBundleClam?: true;
  /** Stands near the entrance. */
  preferNear?: true;
}

export interface ShipwreckV2Shape {
  trades: readonly ShipwreckV2Trade[];
  traps?: readonly ShipwreckV2Trade[];
  spiritWants: readonly ShipwreckV2ItemRole[];
}

export interface ShipwreckV2Tier {
  startItems: ReadonlyArray<'sea_kelp' | 'shell'>;
  salvage: { useful: number; spare: number };
  /** The seed picks one shape. All shapes of a tier have the same number of trades. */
  shapes: readonly ShipwreckV2Shape[];
}

const USELESS_TRADE: ShipwreckV2Trade = { wants: ['spareSalvage'], gives: 'useless' };

/** 9 steps, no free salvage that helps. Play-tested: one shape only. */
const EXPERT: ShipwreckV2Tier = {
  startItems: ['sea_kelp', 'shell'],
  salvage: { useful: 0, spare: 1 },
  shapes: [{
    trades: [
      { wants: ['sea_kelp'], gives: 'relic1', count: 2, preferBundleClam: true },
      { wants: ['relic1'], gives: 'witch1' },
      // The witch's own treasure buys the bundle, so the hero needs it twice.
      { wants: ['witch1'], gives: 'bundle', count: 3, preferBundleClam: true },
      { wants: ['bundle'], gives: 'witch2' },
      { wants: ['relic1'], gives: 'spirit' },
      { wants: ['shell'], gives: 'relic2' },
      { wants: ['relic2'], gives: 'witch1' }
    ],
    traps: [
      { wants: ['sea_kelp'], gives: 'witch2', preferNear: true },
      { wants: ['shell'], gives: 'spirit', preferNear: true },
      USELESS_TRADE
    ],
    spiritWants: ['bundle', 'bundle', 'spirit']
  }]
};

/** 7 steps: Expert without the treasure that is needed twice. The traps stay. */
const HARD: ShipwreckV2Tier = {
  startItems: ['shell'],
  salvage: { useful: 1, spare: 1 },
  shapes: [
    // A pair for the witch and the spirit, and a bundle of three.
    {
      trades: [
        { wants: ['salvage1'], gives: 'relic1', count: 2, preferBundleClam: true },
        { wants: ['relic1'], gives: 'witch1' },
        { wants: ['relic1'], gives: 'spirit' },
        { wants: ['shell'], gives: 'bundle', count: 3, preferBundleClam: true },
        { wants: ['bundle'], gives: 'witch2' }
      ],
      traps: [
        { wants: ['shell'], gives: 'witch2', preferNear: true },
        { wants: ['salvage1'], gives: 'spirit', preferNear: true },
        USELESS_TRADE
      ],
      spiritWants: ['bundle', 'bundle', 'spirit']
    },
    // The pair is all for the witch; the spirit's treasure comes out of the bundle.
    {
      trades: [
        { wants: ['shell'], gives: 'relic1', count: 2, preferBundleClam: true },
        { wants: ['relic1'], gives: 'witch1' },
        { wants: ['relic1'], gives: 'witch2' },
        { wants: ['salvage1'], gives: 'bundle', count: 3, preferBundleClam: true },
        { wants: ['bundle'], gives: 'spirit' }
      ],
      traps: [
        { wants: ['shell'], gives: 'witch1', preferNear: true },
        { wants: ['salvage1'], gives: 'spirit', preferNear: true },
        USELESS_TRADE
      ],
      spiritWants: ['bundle', 'bundle', 'spirit']
    },
    // Three relics for three traders.
    {
      trades: [
        { wants: ['salvage1'], gives: 'relic1', count: 3, preferBundleClam: true },
        { wants: ['relic1'], gives: 'witch1' },
        { wants: ['relic1'], gives: 'witch2' },
        { wants: ['relic1'], gives: 'spirit' },
        { wants: ['shell'], gives: 'bundle', count: 2, preferBundleClam: true }
      ],
      traps: [
        { wants: ['shell'], gives: 'spirit', preferNear: true },
        { wants: ['salvage1'], gives: 'witch1', preferNear: true },
        USELESS_TRADE
      ],
      spiritWants: ['bundle', 'bundle', 'spirit']
    }
  ]
};

/** 7 steps: Hard without its traps, and with a second useful piece of salvage. */
const NORMAL: ShipwreckV2Tier = {
  startItems: ['shell'],
  salvage: { useful: 2, spare: 1 },
  shapes: [
    // A pair for the witch and the spirit.
    {
      trades: [
        { wants: ['salvage1'], gives: 'relic1', count: 2, preferBundleClam: true },
        { wants: ['relic1'], gives: 'witch1' },
        { wants: ['relic1'], gives: 'spirit' },
        { wants: ['salvage2'], gives: 'witch2' },
        { wants: ['shell'], gives: 'bundle', count: 2, preferBundleClam: true }
      ],
      spiritWants: ['bundle', 'bundle', 'spirit']
    },
    // The bundle is two hops away and also pays for one of the witch's treasures.
    {
      trades: [
        { wants: ['salvage1'], gives: 'relic1' },
        { wants: ['relic1'], gives: 'bundle', count: 3, preferBundleClam: true },
        { wants: ['bundle'], gives: 'witch1' },
        { wants: ['salvage2'], gives: 'witch2' },
        { wants: ['shell'], gives: 'spirit' }
      ],
      spiritWants: ['bundle', 'bundle', 'spirit']
    }
  ]
};

/** 6 steps, between Easy and Normal. Only the custom steps setting gets here. */
const CUSTOM_FIVE: ShipwreckV2Tier = {
  startItems: ['shell'],
  salvage: { useful: 2, spare: 0 },
  shapes: [{
    trades: [
      { wants: ['salvage1'], gives: 'relic1' },
      { wants: ['relic1'], gives: 'witch1' },
      { wants: ['salvage2'], gives: 'witch2' },
      { wants: ['shell'], gives: 'bundle', count: 2, preferBundleClam: true }
    ],
    spiritWants: ['bundle', 'bundle']
  }]
};

/** 5 steps, and enough free salvage for every chain. */
const EASY: ShipwreckV2Tier = {
  startItems: [],
  salvage: { useful: 3, spare: 0 },
  shapes: [
    // Everything is one hop away.
    {
      trades: [
        { wants: ['salvage1'], gives: 'witch1' },
        { wants: ['salvage2'], gives: 'witch2' },
        { wants: ['salvage3'], gives: 'spirit' }
      ],
      spiritWants: ['spirit']
    },
    // A pair: one buys the witch's second treasure, the other is for the spirit. The third salvage is a spare.
    {
      trades: [
        { wants: ['salvage1'], gives: 'witch1' },
        { wants: ['salvage2'], gives: 'bundle', count: 2, preferBundleClam: true },
        { wants: ['bundle'], gives: 'witch2' }
      ],
      spiritWants: ['bundle']
    }
  ]
};

/** By steps setting; Easy, Normal, Hard and Expert are 4, 6, 7 and 8. */
export function shipwreckV2TierOf(targetSteps: number): ShipwreckV2Tier {
  if (targetSteps <= 4) return EASY;
  if (targetSteps >= 8) return EXPERT;
  if (targetSteps === 7) return HARD;
  return targetSteps === 5 ? CUSTOM_FIVE : NORMAL;
}
