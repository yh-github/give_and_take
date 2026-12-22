/**
 * Ship Wreck: what each difficulty tier consists of (docs/HEADLESS_ENGINE_PLAN.md §6.2).
 *
 * The merman collects treasures for the Sea Witch, who turns him human, and what opens the captain's chest. One piece
 * of each salvage (kelp, starfish, doubloon, spyglass) lies around, so spending it on a decoy can lose the game.
 */
import type { TradeSpec } from '../sea_shared/tiers.ts';

export type ShipwreckItemRole =
  | 'kelp' | 'starfish' | 'doubloon' | 'spyglass'
  /** Expert starts with it. */
  | 'shell'
  /** Relics traded on the way. `lastRelic` is the one of the two that no decoy gives (never the shell). */
  | 'relic1' | 'relic2' | 'firstRelic' | 'lastRelic'
  | 'treasure1' | 'treasure2' | 'treasure3'
  | 'key' | 'compass';

export interface ShipwreckShape {
  trades: ReadonlyArray<TradeSpec<ShipwreckItemRole>>;
  witchWants: readonly ShipwreckItemRole[];
}

export interface ShipwreckTier {
  /** The seed picks one shape. All shapes of a tier have the same number of trades. */
  shapes: readonly ShipwreckShape[];
  chestWants: readonly ShipwreckItemRole[];
  startsWithShell?: true;
  /** Traders that are not needed, on top of one per clam. `Infinity`: every free place gets one. */
  decoys: number;
}

/** 9 steps: a three-hop treasure, three treasures in all, and a chest with two locks. Play-tested: one shape only. */
const EXPERT: ShipwreckTier = {
  shapes: [{
    trades: [
      { wants: ['kelp'], gives: 'relic1' },
      { wants: ['relic1'], gives: 'relic2' },
      { wants: ['relic2'], gives: 'treasure1' },
      { wants: ['starfish'], gives: 'treasure2' },
      { wants: ['shell'], gives: 'treasure3' },
      { wants: ['doubloon'], gives: 'key' },
      { wants: ['spyglass'], gives: 'compass' }
    ],
    witchWants: ['treasure1', 'treasure2', 'treasure3']
  }],
  chestWants: ['key', 'compass'],
  startsWithShell: true,
  decoys: Infinity
};

/** 8 steps: Expert without the starting shell and with at most two hops. */
const HARD: ShipwreckTier = {
  shapes: [
    // Two treasures, two hops each.
    {
      trades: [
        { wants: ['kelp'], gives: 'relic1' },
        { wants: ['relic1'], gives: 'treasure1' },
        { wants: ['starfish'], gives: 'relic2' },
        { wants: ['relic2'], gives: 'treasure2' },
        { wants: ['doubloon'], gives: 'key' },
        { wants: ['spyglass'], gives: 'compass' }
      ],
      witchWants: ['treasure1', 'treasure2']
    },
    // The key takes two hops as well.
    {
      trades: [
        { wants: ['kelp'], gives: 'relic1' },
        { wants: ['relic1'], gives: 'treasure1' },
        { wants: ['starfish'], gives: 'treasure2' },
        { wants: ['doubloon'], gives: 'relic2' },
        { wants: ['relic2'], gives: 'key' },
        { wants: ['spyglass'], gives: 'compass' }
      ],
      witchWants: ['treasure1', 'treasure2']
    },
    // One trader gives a pair of relics, one for each treasure.
    {
      trades: [
        { wants: ['kelp'], gives: 'relic1', count: 2 },
        { wants: ['relic1'], gives: 'treasure1' },
        { wants: ['relic1'], gives: 'treasure2' },
        { wants: ['starfish'], gives: 'relic2' },
        { wants: ['relic2'], gives: 'key' },
        { wants: ['doubloon'], gives: 'compass' }
      ],
      witchWants: ['treasure1', 'treasure2']
    }
  ],
  chestWants: ['key', 'compass'],
  decoys: Infinity
};

/** 7 steps: Hard with a single lock on the chest. */
const NORMAL: ShipwreckTier = {
  shapes: [
    // Three treasures, one of them two hops away.
    {
      trades: [
        { wants: ['kelp'], gives: 'relic1' },
        { wants: ['relic1'], gives: 'treasure1' },
        { wants: ['starfish'], gives: 'treasure2' },
        { wants: ['doubloon'], gives: 'treasure3' },
        { wants: ['spyglass'], gives: 'key' }
      ],
      witchWants: ['treasure1', 'treasure2', 'treasure3']
    },
    // Two treasures, one of them three hops away.
    {
      trades: [
        { wants: ['kelp'], gives: 'firstRelic' },
        { wants: ['firstRelic'], gives: 'lastRelic' },
        { wants: ['lastRelic'], gives: 'treasure1' },
        { wants: ['starfish'], gives: 'treasure2' },
        { wants: ['doubloon'], gives: 'key' }
      ],
      witchWants: ['treasure1', 'treasure2']
    },
    // Three treasures, two of them from one pair of relics.
    {
      trades: [
        { wants: ['kelp'], gives: 'relic1', count: 2 },
        { wants: ['relic1'], gives: 'treasure1' },
        { wants: ['relic1'], gives: 'treasure2' },
        { wants: ['starfish'], gives: 'treasure3' },
        { wants: ['doubloon'], gives: 'key' }
      ],
      witchWants: ['treasure1', 'treasure2', 'treasure3']
    }
  ],
  chestWants: ['key'],
  decoys: 3
};

/** 6 steps, between Easy and Normal. Only the custom steps setting gets here. */
const CUSTOM_FIVE: ShipwreckTier = {
  shapes: [{
    trades: [
      { wants: ['kelp'], gives: 'relic1' },
      { wants: ['relic1'], gives: 'treasure1' },
      { wants: ['starfish'], gives: 'treasure2' },
      { wants: ['doubloon'], gives: 'key' }
    ],
    witchWants: ['treasure1', 'treasure2']
  }],
  chestWants: ['key'],
  decoys: 2
};

/** 5 steps and a single decoy. */
const EASY: ShipwreckTier = {
  shapes: [
    // Everything is one hop away.
    {
      trades: [
        { wants: ['kelp'], gives: 'treasure1' },
        { wants: ['starfish'], gives: 'treasure2' },
        { wants: ['doubloon'], gives: 'key' }
      ],
      witchWants: ['treasure1', 'treasure2']
    },
    // The witch wants a pair that one trader gives; the key is two hops away.
    {
      trades: [
        { wants: ['kelp'], gives: 'treasure1', count: 2 },
        { wants: ['starfish'], gives: 'relic1' },
        { wants: ['relic1'], gives: 'key' }
      ],
      witchWants: ['treasure1', 'treasure1']
    }
  ],
  chestWants: ['key'],
  decoys: 1
};

/** By steps setting; Easy, Normal, Hard and Expert are 4, 6, 7 and 8. */
export function shipwreckTierOf(targetSteps: number): ShipwreckTier {
  if (targetSteps <= 4) return EASY;
  if (targetSteps >= 8) return EXPERT;
  if (targetSteps === 7) return HARD;
  return targetSteps === 5 ? CUSTOM_FIVE : NORMAL;
}
