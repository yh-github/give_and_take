import type { Scenario } from '../types.ts';

/** Core trade rules of handleInteract (evaluateEntityTrade / canFitInInventory / presets). */
export const TRADE_SCENARIOS: Scenario[] = [
  {
    name: 'OR trade: the selected item is consumed and the reward granted',
    fixture: { level: 'home_village', puzzle: 'frozen', start: { inventory: ['honey', 'apple'] } },
    actions: [
      {
        type: 'interact',
        entityId: 'baker_dec_s3',
        offer: ['honey'],
        then: { inventory: ['apple', 'bread'], defeated: ['baker_dec_s3'], historyDepth: 1 }
      },
      { type: 'interact', entityId: 'farmer_dec_s2', offer: ['bread'] }
    ],
    expect: { inventory: ['apple', 'egg'], defeated: ['baker_dec_s3', 'farmer_dec_s2'], historyDepth: 2, status: 'playing' }
  },
  {
    name: 'AND trade with only part of the requirement selected is refused (no undo step)',
    covers: 'evaluateEntityTrade selectionMatches; failed trade only alerts',
    fixture: { level: 'home_village', puzzle: 'frozen', start: { inventory: ['flower', 'fish'] } },
    actions: [{ type: 'interact', entityId: 'troll', offer: ['flower'], then: { rejected: 'requirements_unmet' } }],
    expect: { inventory: ['flower', 'fish'], defeated: [], unlockedZones: [1], historyDepth: 0 }
  },
  {
    name: 'OR trade offering the wrong item is refused',
    fixture: { level: 'home_village', puzzle: 'frozen', start: { inventory: ['apple', 'honey'] } },
    actions: [{ type: 'interact', entityId: 'farmer_dec_s2', offer: ['apple'], then: { rejected: 'requirements_unmet' } }],
    expect: { inventory: ['apple', 'honey'], defeated: [], historyDepth: 0 }
  },
  {
    name: 'trade refused when the reward would need a 5th backpack slot',
    covers: 'tradeResult.exceedsCapacity → triggerInventoryFullAlert',
    fixture: {
      level: 'home_village',
      puzzle: 'frozen',
      start: { inventory: ['cheese', 'cheese', 'apple', 'bread', 'honey'] }
    },
    actions: [{ type: 'interact', entityId: 'fisherman_dec_s0', offer: ['cheese'], then: { rejected: 'inventory_full' } }],
    expect: { inventory: ['cheese', 'cheese', 'apple', 'bread', 'honey'], defeated: [], historyDepth: 0 }
  },
  {
    name: 'trade allowed when consuming the last copy frees the slot for the reward',
    fixture: { level: 'home_village', puzzle: 'frozen', start: { inventory: ['cheese', 'apple', 'bread', 'honey'] } },
    actions: [{ type: 'interact', entityId: 'fisherman_dec_s0', offer: ['cheese'] }],
    expect: { inventory: ['apple', 'bread', 'honey', 'gold'], defeated: ['fisherman_dec_s0'] }
  },
  {
    name: 'keepRequires: the axe is kept while every tree gives wood',
    fixture: {
      level: 'home_village',
      puzzle: 'frozen',
      start: { inventory: ['axe'], defeated: ['troll'], unlockedZones: [1, 2], hero: { x: 30, y: 20, zone: 2 } }
    },
    actions: [
      { type: 'interact', entityId: 'timber_tree_0', offer: ['axe'] },
      { type: 'interact', entityId: 'timber_tree_1', offer: ['axe'] },
      { type: 'interact', entityId: 'timber_tree_0', offer: ['axe'], then: { rejected: 'already_done' } }
    ],
    expect: { inventory: ['axe', 'wood', 'wood'], defeated: ['troll', 'timber_tree_0', 'timber_tree_1'], historyDepth: 2 }
  },
  {
    name: 'multi-item AND goal trade wins the River level',
    fixture: {
      level: 'home_village',
      puzzle: 'frozen',
      start: {
        inventory: ['wood', 'wood', 'wood', 'wood', 'rope', 'axe'],
        defeated: ['troll'],
        unlockedZones: [1, 2]
      }
    },
    actions: [
      { type: 'interact', entityId: 'raft_dock', offer: ['wood', 'rope'], then: { status: 'won', inventory: ['axe'] } },
      { type: 'interact', entityId: 'bear_na0', offer: [], then: { rejected: 'game_over' } }
    ],
    expect: { status: 'won', defeated: ['troll', 'raft_dock'] }
  },
  {
    name: 'repeatable forage spot gives an apple every time and never disappears',
    fixture: { level: 'home_village', puzzle: 'frozen', start: { inventory: [] } },
    actions: [
      { type: 'interact', entityId: 'forage_apple' },
      { type: 'interact', entityId: 'forage_apple' },
      { type: 'interact', entityId: 'forage_flower' },
      { type: 'interact', entityId: 'forage_flower', then: { rejected: 'already_done' } }
    ],
    expect: { inventory: ['apple', 'apple', 'flower'], defeated: ['forage_flower'], historyDepth: 3 }
  },
  {
    name: 'free pickup refused with a full backpack (hero walks there, no undo step)',
    fixture: {
      level: 'home_village',
      puzzle: 'frozen',
      start: { inventory: ['gold', 'bread', 'honey', 'egg'] }
    },
    actions: [{ type: 'interact', entityId: 'forage_flower', then: { rejected: 'inventory_full', atCamp: false } }],
    expect: { inventory: ['gold', 'bread', 'honey', 'egg'], defeated: [], historyDepth: 0 }
  },
  {
    name: 'nothing selected on a trader = inspect: far away walks up (undo step), nearby is free',
    covers: 'isInspectOnly + shouldAllowFreeInspect (UNDERWATER_INSPECT_RADIUS)',
    fixture: { level: 'home_village', puzzle: 'frozen', start: { inventory: ['flower', 'fish'] } },
    actions: [
      { type: 'interact', entityId: 'troll', then: { historyDepth: 1, inventory: ['flower', 'fish'], atCamp: false } },
      { type: 'interact', entityId: 'troll', then: { historyDepth: 1, defeated: [] } }
    ],
    expect: { inventory: ['flower', 'fish'], unlockedZones: [1] }
  },
  {
    name: 'crate with rewardCount 2 gives two pickaxes',
    fixture: { level: 'deep_cave', puzzle: 'frozen' },
    actions: [{ type: 'interact', entityId: 'preset_pickaxe_8' }],
    expect: { inventory: ['compass', 'relic', 'pickaxe', 'pickaxe'], defeated: ['preset_pickaxe_8'] }
  },
  {
    name: 'a crate opened with a full backpack drops its loot on the cave floor; reopening is an undo step',
    covers: 'dropCrateRewardOnFloor / spawnAutoDroppedItems; defeated searchable container re-open',
    fixture: {
      level: 'deep_cave',
      puzzle: 'frozen',
      start: { inventory: ['compass', 'relic', 'bone', 'gold_nugget'] }
    },
    actions: [
      { type: 'interact', entityId: 'preset_rope_7', then: { worldItems: ['rope'], defeated: ['preset_rope_7'], historyDepth: 1 } },
      { type: 'interact', entityId: 'preset_rope_7', then: { rejected: 'already_done', historyDepth: 2 } },
      { type: 'interact', entityId: 'empty_crate_1', then: { defeated: ['preset_rope_7'], historyDepth: 3 } }
    ],
    expect: { inventory: ['compass', 'relic', 'bone', 'gold_nugget'], chest: [], worldItems: ['rope'] }
  },
  {
    name: 'offering an item the hero does not hold is refused',
    fixture: { level: 'home_village', puzzle: 'frozen', start: { inventory: [] } },
    actions: [{ type: 'interact', entityId: 'baker_dec_s3', offer: ['honey'], then: { rejected: 'not_in_inventory' } }],
    expect: { inventory: [], historyDepth: 0 }
  }
];
