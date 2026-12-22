/**
 * Under the Sea: what each difficulty tier consists of (docs/HEADLESS_ENGINE_PLAN.md §6.1).
 *
 * Every tier has two acts. Act 1: three mermaids want trinkets from the boats, for the songs the Sea Witch asks.
 * Act 2: traders on the seabed pay the 8 doubloons that the Giant Octopus wants. Within a tier, every shape takes the
 * same number of trades. The two buried doubloons are a bonus the solution never counts on.
 */
import type { TradeSpec } from '../sea_shared/tiers.ts';

export type UnderwaterTierId = 'easy' | 'normal' | 'hard' | 'expert';

/** Trinkets by the fish their boat asks for: `fish`, `gold` (goldfish), `lantern` (lanternfish). */
type Trinket = 'fishTrinket' | 'fishTrinket2' | 'goldTrinket' | 'goldTrinket2' | 'lanternTrinket';

export type UnderwaterItemRole =
  | Trinket
  | 'fish' | 'gold_fish' | 'blowfish' | 'starfish' | 'doubloon'
  /** The treasure the deepest mermaid wants (Hard and Expert). */
  | 'mermaidRelic'
  | 'relicA' | 'relicB' | 'relicC'
  /** Nobody wants the first; nobody gives the second. */
  | 'junkRelic' | 'unobtainable';

export interface UnderwaterTrade extends TradeSpec<UnderwaterItemRole> {
  /** Gives back the doubloon it takes: it costs something and gains nothing. */
  isFalseProfit?: true;
}

export interface UnderwaterTier {
  id: UnderwaterTierId;
  /** Without `deepest`, the three trinkets are dealt to the mermaids in any order. */
  mermaids: { trinkets: readonly Trinket[]; deepest?: readonly UnderwaterItemRole[] };
  /** Seabed traders (more when the clam setting needs them). */
  traders: number;
  /** The first trade of each shape belongs to act 1 and always goes to a crab, whose wish is in plain sight. */
  firstTradeIsVisible?: true;
  /** The trades that pay for the octopus. The seed picks one shape. */
  shapes: ReadonlyArray<readonly UnderwaterTrade[]>;
  /** Trades that lead away from the goal. They go to closed clams first. */
  traps: readonly UnderwaterTrade[];
  /** What traders left without a part do. */
  filler: UnderwaterTrade;
}

const NOBODY_CAN_PAY: UnderwaterTrade = { wants: ['unobtainable'], gives: 'junkRelic' };
/** Takes the relic that an investment chain needs. */
const COMPETING_BUYER: UnderwaterTrade = { wants: ['relicA'], gives: 'junkRelic' };

const EXPERT: UnderwaterTier = {
  id: 'expert',
  mermaids: { trinkets: ['fishTrinket', 'goldTrinket'], deepest: ['lanternTrinket', 'mermaidRelic'] },
  traders: 9,
  firstTradeIsVisible: true,
  // One shape only: Expert is play-tested as it is. Two investments: 3 - 1 - 1 + 4 + 3 = 8.
  shapes: [[
    { wants: ['goldTrinket2'], gives: 'mermaidRelic' },
    { wants: ['blowfish'], gives: 'doubloon', count: 3 },
    { wants: ['blowfish', 'doubloon'], gives: 'relicA' },
    { wants: ['gold_fish', 'doubloon'], gives: 'relicB' },
    { wants: ['relicA'], gives: 'doubloon', count: 4 },
    { wants: ['relicB'], gives: 'doubloon', count: 3 },
    // Leads to the false profit below.
    { wants: ['gold_fish', 'fish'], gives: 'relicC' }
  ]],
  traps: [
    // The greedy bundle: 1 + 4 = 5, and 7 with the buried doubloons, one short.
    { wants: ['relicA', 'relicB'], gives: 'doubloon', count: 4 },
    { wants: ['relicC', 'doubloon'], gives: 'doubloon', isFalseProfit: true }
  ],
  filler: NOBODY_CAN_PAY
};

/** Expert with one chain of relics instead of two, and a competing buyer instead of the greedy bundle. */
const HARD: UnderwaterTier = {
  id: 'hard',
  mermaids: { trinkets: ['fishTrinket', 'goldTrinket'], deepest: ['mermaidRelic'] },
  traders: 7,
  firstTradeIsVisible: true,
  shapes: [
    // Every shape needs all its trades and both relics, so each trap can lose the game.
    // Buy one relic, catch the other, sell them as a set: 3 - 1 + 6.
    [
      { wants: ['gold_fish'], gives: 'mermaidRelic' },
      { wants: ['blowfish'], gives: 'doubloon', count: 3 },
      { wants: ['doubloon'], gives: 'relicA' },
      { wants: ['relicA', 'relicB'], gives: 'doubloon', count: 6 },
      { wants: ['gold_fish'], gives: 'relicB' }
    ],
    // Buy a relic, trade it for a better one, sell that: 4 - 2 + 6.
    [
      { wants: ['gold_fish'], gives: 'mermaidRelic' },
      { wants: ['blowfish'], gives: 'doubloon', count: 4 },
      { wants: ['doubloon', 'doubloon'], gives: 'relicA' },
      { wants: ['relicA'], gives: 'relicB' },
      { wants: ['relicB'], gives: 'doubloon', count: 6 }
    ],
    // Two relics that only pay as a set, and a direct deal: 5 + 3.
    [
      { wants: ['gold_fish'], gives: 'mermaidRelic' },
      { wants: ['blowfish'], gives: 'relicA' },
      { wants: ['gold_fish'], gives: 'relicB' },
      { wants: ['relicA', 'relicB'], gives: 'doubloon', count: 5 },
      { wants: ['blowfish'], gives: 'doubloon', count: 3 }
    ]
  ],
  traps: [
    COMPETING_BUYER,
    { wants: ['relicB', 'doubloon'], gives: 'doubloon', isFalseProfit: true }
  ],
  filler: NOBODY_CAN_PAY
};

/** Hard without investments: the mermaids want trinkets only, and nobody takes doubloons. */
const NORMAL: UnderwaterTier = {
  id: 'normal',
  mermaids: { trinkets: ['fishTrinket', 'goldTrinket', 'lanternTrinket'] },
  traders: 5,
  shapes: [
    // One relic and two direct deals: 4 + 2 + 2.
    [
      { wants: ['relicA'], gives: 'doubloon', count: 4 },
      { wants: ['gold_fish'], gives: 'relicA' },
      { wants: ['goldTrinket'], gives: 'doubloon', count: 2 },
      { wants: ['gold_fish'], gives: 'doubloon', count: 2 }
    ],
    // Two relics: 5 + 3.
    [
      { wants: ['relicA'], gives: 'doubloon', count: 5 },
      { wants: ['gold_fish'], gives: 'relicA' },
      { wants: ['relicB'], gives: 'doubloon', count: 3 },
      { wants: ['goldTrinket'], gives: 'relicB' }
    ],
    // One relic traded for a better one, and a direct deal: 5 + 3.
    [
      { wants: ['relicB'], gives: 'doubloon', count: 5 },
      { wants: ['goldTrinket'], gives: 'relicA' },
      { wants: ['relicA'], gives: 'relicB' },
      { wants: ['gold_fish'], gives: 'doubloon', count: 3 }
    ]
  ],
  traps: [COMPETING_BUYER],
  filler: { wants: ['starfish'], gives: 'unobtainable' }
};

/** Normal without real traps: no trade can lose the game, and there are doubloons to spare. */
const EASY: UnderwaterTier = {
  id: 'easy',
  mermaids: { trinkets: ['fishTrinket', 'fishTrinket2', 'goldTrinket'] },
  traders: 5,
  shapes: [
    // Direct deals only: 13 doubloons on offer, two deals are enough.
    [
      { wants: ['fish'], gives: 'doubloon', count: 4 },
      { wants: ['fishTrinket'], gives: 'doubloon', count: 4 },
      { wants: ['gold_fish'], gives: 'doubloon', count: 3 },
      { wants: ['fish'], gives: 'doubloon', count: 2 }
    ],
    // One relic pays for everything: 8. The direct deals add up to 6.
    [
      { wants: ['fish'], gives: 'relicA' },
      { wants: ['relicA'], gives: 'doubloon', count: 8 },
      { wants: ['fishTrinket'], gives: 'doubloon', count: 3 },
      { wants: ['gold_fish'], gives: 'doubloon', count: 3 }
    ]
  ],
  // Harmless: goldfish are free.
  traps: [{ wants: ['gold_fish'], gives: 'junkRelic' }],
  filler: NOBODY_CAN_PAY
};

export const UNDERWATER_TIERS: Readonly<Record<UnderwaterTierId, UnderwaterTier>> = {
  easy: EASY,
  normal: NORMAL,
  hard: HARD,
  expert: EXPERT
};

/** The steps setting selects a tier; it is not a length. */
export function underwaterTierOf(targetSteps: unknown): UnderwaterTier {
  const steps = Number(targetSteps) || 5;
  if (steps >= 8) return EXPERT;
  if (steps === 7) return HARD;
  return steps <= 4 ? EASY : NORMAL;
}
