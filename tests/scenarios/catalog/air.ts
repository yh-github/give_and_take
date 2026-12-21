import type { Scenario } from '../types.ts';

/**
 * Air rules of the diving levels (handlePostActionAir, getDivingAirCost, shouldRefillAirOnTrade,
 * resolveOutOfAirDrop). Cost per action = 1 + max(0, items - 3), MAX_AIR = 20.
 * Ported from tests/underwater_mechanics.full.test.jsx ("charges 1 air for 0-3 items ...", OutOfAirModal).
 */
export const AIR_SCENARIOS: Scenario[] = [
  {
    name: 'catching fish costs air for the post-catch load',
    covers: 'handleCatchSchoolFish/handleResolveFishingCatch pass no preMoveItemCount',
    fixture: { level: 'underwater', puzzle: 'frozen' },
    actions: [
      { type: 'catchFish', fishType: 'fish', y: 40, then: { air: 19 } },
      { type: 'catchFish', fishType: 'fish', y: 40, then: { air: 18 } },
      { type: 'catchFish', fishType: 'fish', y: 40, then: { air: 17 } },
      { type: 'catchFish', fishType: 'fish', y: 40, then: { air: 15 } },
      { type: 'catchFish', fishType: 'gold_fish', y: 40, then: { air: 12 } }
    ],
    expect: { inventory: ['fish', 'fish', 'fish', 'fish', 'gold_fish'], air: 12, historyDepth: 5 }
  },
  {
    name: 'a refused trade at depth still costs air (pre-move load); returning to camp refills',
    fixture: { level: 'underwater', puzzle: 'frozen', start: { inventory: ['fish', 'fish', 'fish', 'fish'] } },
    actions: [
      { type: 'interact', entityId: 'mermaid_2', offer: ['fish'], then: { rejected: 'requirements_unmet', air: 18, historyDepth: 0, heroZone: 2 } },
      { type: 'goToCamp', then: { air: 20, atCamp: true, historyDepth: 1 } }
    ],
    expect: { air: 20, inventory: ['fish', 'fish', 'fish', 'fish'] }
  },
  {
    name: 'surface boat trade happens at the waterline and refills air',
    fixture: { level: 'underwater', puzzle: 'frozen', start: { inventory: ['fish'], air: 7, hero: { x: 50, y: 40, zone: 1 } } },
    actions: [
      { type: 'boatTrade', itemId: 'comb', reqItem: 'gold_fish', then: { rejected: 'requirements_unmet', air: 7 } },
      { type: 'boatTrade', itemId: 'comb', reqItem: 'fish' }
    ],
    expect: { inventory: ['comb'], air: 20, historyDepth: 1 }
  },
  {
    name: 'mermaid trades refill air to max',
    fixture: { level: 'underwater', puzzle: 'frozen', start: { inventory: ['boot', 'fish', 'fish', 'fish'], air: 9 } },
    actions: [{ type: 'interact', entityId: 'mermaid_2', offer: ['boot'] }],
    expect: { inventory: ['fish', 'fish', 'fish', 'mermaid_voice'], air: 20, defeated: ['mermaid_2'] }
  },
  {
    name: 'Sea Witch charges air, then turns the hero into a merman who breathes freely',
    covers: 'transformation cutscene flips form after handlePostActionAir; merman pays no air',
    fixture: {
      level: 'underwater',
      puzzle: 'frozen',
      start: { inventory: ['mermaid_voice', 'mermaid_voice', 'mermaid_voice', 'fish'] }
    },
    actions: [
      {
        type: 'interact',
        entityId: 'sea_witch',
        offer: ['mermaid_voice'],
        then: { air: 18, isTransformed: true, hasUnlockedMerman: true, inventory: ['fish'], defeatedExcludes: ['sea_witch'] }
      },
      { type: 'interact', entityId: 'crab_z3_0', offer: ['fish'], then: { air: 18 } },
      { type: 'interact', entityId: 'sea_witch', offer: ['doubloon'], then: { rejected: 'requirements_unmet' } }
    ],
    expect: { inventory: ['doubloon', 'doubloon', 'doubloon', 'doubloon'], air: 18, isTransformed: true }
  },
  {
    name: 'running out of air: the modal blocks everything until one item is kept',
    covers: 'handlePostActionAir → OutOfAirModal → handleConfirmOutOfAir / resolveOutOfAirDrop (sinkToSeabed)',
    fixture: {
      level: 'underwater',
      puzzle: 'frozen',
      start: { inventory: ['fish', 'comb', 'boot', 'mermaid_voice'], air: 1 }
    },
    actions: [
      {
        type: 'interact',
        entityId: 'crab_z3_0',
        offer: ['fish'],
        then: { air: 0, outOfAir: true, inventory: ['comb', 'boot', 'mermaid_voice', 'doubloon', 'doubloon', 'doubloon', 'doubloon'] }
      },
      { type: 'interact', entityId: 'crab_z3_1', offer: ['fish'], then: { rejected: 'out_of_air_pending' } },
      { type: 'undo', then: { rejected: 'out_of_air_pending', historyDepth: 1 } },
      { type: 'confirmOutOfAir', keep: 'comb' },
      { type: 'confirmOutOfAir', keep: 'comb', then: { rejected: 'no_out_of_air' } }
    ],
    expect: {
      inventory: ['comb'],
      worldItems: ['boot', 'mermaid_voice', 'doubloon', 'doubloon', 'doubloon', 'doubloon'],
      outOfAir: false,
      air: 20,
      atCamp: true,
      historyDepth: 1
    }
  },
  {
    name: 'drowning drops carried fish for good',
    fixture: {
      level: 'underwater',
      puzzle: 'frozen',
      start: { inventory: ['fish', 'fish', 'comb'], air: 1, hero: { x: 50, y: 40, zone: 1 } }
    },
    actions: [
      { type: 'interact', entityId: 'mermaid_2', offer: ['fish'], then: { rejected: 'requirements_unmet', outOfAir: true } },
      { type: 'confirmOutOfAir', keep: 'comb' }
    ],
    expect: { inventory: ['comb'], worldItems: [], air: 20 }
  },
  {
    name: 'the Giant Octopus refuses a human arriving on the last breath',
    covers: 'underwater goal pre-check: air - cost <= 0 → no trade',
    fixture: {
      level: 'underwater',
      puzzle: 'frozen',
      start: { inventory: ['doubloon', 'doubloon', 'doubloon', 'doubloon', 'doubloon', 'doubloon', 'doubloon', 'doubloon'], air: 6 }
    },
    actions: [{ type: 'interact', entityId: 'giant_octopus', offer: ['doubloon'], then: { rejected: 'not_enough_air' } }],
    expect: { status: 'playing', air: 0, outOfAir: true, historyDepth: 0, defeated: [] }
  },
  {
    name: 'a human with enough air can feed the Giant Octopus and win',
    fixture: {
      level: 'underwater',
      puzzle: 'frozen',
      start: { inventory: ['doubloon', 'doubloon', 'doubloon', 'doubloon', 'doubloon', 'doubloon', 'doubloon', 'doubloon'], air: 7 }
    },
    actions: [{ type: 'interact', entityId: 'giant_octopus', offer: ['doubloon'] }],
    expect: { status: 'won', air: 1, inventory: [], defeated: ['giant_octopus'] }
  },
  {
    name: 'Ship Wreck: the witch restores human form and full air; humans pay air outside air pockets',
    covers: 'transformedJustEnded → refill; isShipwreckAirPocketPos refill',
    fixture: {
      level: 'shipwreck',
      puzzle: 'frozen',
      start: { inventory: ['pearl', 'compass', 'doubloon'], air: 3 }
    },
    actions: [
      {
        type: 'interact',
        entityId: 'sea_witch',
        offer: ['pearl', 'compass'],
        then: { isTransformed: false, air: 20, defeated: ['sea_witch'], inventory: ['doubloon'] }
      },
      { type: 'interact', entityId: 'crab_deck_2', offer: ['doubloon'], then: { air: 19, inventory: ['anchor_key'] } },
      { type: 'interact', entityId: 'captains_chest', offer: ['anchor_key'] }
    ],
    expect: { status: 'won', air: 20, inventory: [] }
  },
  {
    name: 'merman form costs no air on Ship Wreck',
    fixture: { level: 'shipwreck', puzzle: 'frozen', start: { air: 5 } },
    actions: [
      { type: 'interact', entityId: 'preset_kelp_0' },
      { type: 'interact', entityId: 'preset_starfish_1' }
    ],
    expect: { air: 5, isTransformed: true, inventory: ['sea_kelp', 'starfish'] }
  }
];
