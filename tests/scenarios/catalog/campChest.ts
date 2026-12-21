import type { Scenario } from '../types.ts';

/** Ported from tests/camp_chest.full.test.jsx and tests/gameplay_regression.full.test.jsx (UI flows) as rules. */
export const CAMP_CHEST_SCENARIOS: Scenario[] = [
  {
    name: 'tent chest: store all apples, store bread, take one apple back',
    covers: 'camp_chest.full.test.jsx "tent chest store, take, bag-full check" / storeItemInCampChest / takeItemFromCampChest',
    fixture: {
      level: 'home_village',
      puzzle: 'frozen',
      start: { inventory: ['apple', 'apple', 'bread', 'gold', 'sword'] }
    },
    actions: [
      { type: 'chestStore', itemId: 'apple', all: true, then: { chest: ['apple', 'apple'], inventory: ['bread', 'gold', 'sword'] } },
      { type: 'chestStore', itemId: 'bread', then: { chest: ['apple', 'apple', 'bread'] } },
      { type: 'chestTake', itemId: 'apple', then: { chest: ['apple', 'bread'] } }
    ],
    expect: { inventory: ['gold', 'sword', 'apple'], chest: ['apple', 'bread'], historyDepth: 3, worldItems: [] }
  },
  {
    name: 'chest take is refused when the backpack already holds 4 distinct items',
    covers: 'camp_chest.test.js "enforces 4-unique-slot capacity"',
    fixture: {
      level: 'home_village',
      puzzle: 'frozen',
      start: {
        inventory: ['bread', 'sword', 'shield', 'key'],
        campItems: [{ uid: 'c1', id: 'apple', x: 22, y: 67.69, inChest: true }]
      }
    },
    actions: [
      { type: 'chestTake', itemId: 'apple', then: { rejected: 'inventory_full' } },
      { type: 'chestStore', itemId: 'key' },
      { type: 'chestTake', itemId: 'apple' }
    ],
    expect: { inventory: ['bread', 'sword', 'shield', 'apple'], chest: ['key'], historyDepth: 2 }
  },
  {
    name: 'chest take of an item that is not in the chest is refused',
    fixture: { level: 'home_village', puzzle: 'frozen', start: { inventory: ['apple'] } },
    actions: [{ type: 'chestTake', itemId: 'apple', then: { rejected: 'chest_empty' } }],
    expect: { inventory: ['apple'], chest: [], historyDepth: 0 }
  },
  {
    name: 'chest store/take only work at camp',
    covers: 'the chest modal only opens at camp (isHeroAtCamp); Undo away from camp closes it',
    fixture: {
      level: 'home_village',
      puzzle: 'frozen',
      start: { inventory: ['apple'], defeated: ['troll'], unlockedZones: [1, 2], hero: { x: 25, y: 38, zone: 2 } }
    },
    actions: [
      { type: 'chestStore', itemId: 'apple', then: { rejected: 'not_at_camp', atCamp: false } },
      { type: 'goToCamp', openChest: true, then: { atCamp: true, historyDepth: 1 } },
      { type: 'chestStore', itemId: 'apple', then: { chest: ['apple'], inventory: [] } }
    ],
    expect: { atCamp: true, chest: ['apple'], historyDepth: 2 }
  },
  {
    name: 'walking back to camp to open the chest is one undo step back to the field',
    covers: 'camp_chest.full.test.jsx "walks hero back to camp before opening chest ... closes modal on Undo"',
    fixture: {
      level: 'home_village',
      puzzle: 'frozen',
      start: { inventory: ['apple'], defeated: ['troll'], unlockedZones: [1, 2], hero: { x: 25, y: 38, zone: 2 } }
    },
    actions: [{ type: 'goToCamp', openChest: true, then: { atCamp: true } }, { type: 'undo' }],
    expect: { atCamp: false, heroZone: 2, historyDepth: 0, inventory: ['apple'] }
  },
  {
    name: 'opening the chest while already at camp is not an undo step',
    fixture: { level: 'home_village', puzzle: 'frozen', start: { inventory: ['apple'] } },
    actions: [{ type: 'goToCamp', openChest: true }],
    expect: { atCamp: true, historyDepth: 0 }
  },
  {
    name: 'clicking camp with a selected item stashes it in the chest; undo takes it back',
    covers: 'gameplay_regression.full.test.jsx "storing a selected item in the camp chest" + "restores previous game state when clicking Undo"',
    fixture: { level: 'underground', puzzle: 'frozen' },
    actions: [
      { type: 'goToCamp', offer: ['apple'], then: { chest: ['apple'], inventory: ['flower', 'bread'], worldItems: [], historyDepth: 1 } },
      { type: 'chestTake', itemId: 'apple', then: { chest: [], inventorySorted: ['apple', 'flower', 'bread'] } },
      { type: 'undo', then: { chest: ['apple'] } },
      { type: 'undo' }
    ],
    expect: { inventory: ['apple', 'flower', 'bread'], chest: [], historyDepth: 0 }
  },
  {
    name: 'stashing from the field walks to camp first (cave levels)',
    fixture: {
      level: 'deep_cave',
      puzzle: 'frozen',
      start: { hero: { x: 83, y: 47, zone: 1 } }
    },
    actions: [{ type: 'goToCamp', offer: ['relic'] }],
    expect: { atCamp: true, chest: ['relic'], inventory: ['compass'], historyDepth: 1 }
  },
  {
    name: 'Under the Sea: dropping an item at the surface puts it in the raft chest',
    covers: 'handleDropItemInWater (y <= 20 → inChest)',
    fixture: { level: 'underwater', puzzle: 'frozen', start: { inventory: ['boot', 'comb'] } },
    actions: [{ type: 'dropItem', itemId: 'boot' }],
    expect: { chest: ['boot'], worldItems: [], inventory: ['comb'], historyDepth: 1 }
  },
  {
    name: 'Under the Sea: dropping underwater discards fish, floats songs, sinks everything else',
    covers: 'handleDropItemInWater / isFloatingUnderwaterItem / computeSeabedSinkPos',
    fixture: {
      level: 'underwater',
      puzzle: 'frozen',
      start: { inventory: ['fish', 'mermaid_voice', 'comb'], hero: { x: 50, y: 50, zone: 2 } }
    },
    actions: [
      { type: 'dropItem', itemId: 'fish', then: { worldItems: [], chest: [] } },
      { type: 'dropItem', itemId: 'mermaid_voice' },
      { type: 'dropItem', itemId: 'comb' },
      { type: 'dropItem', itemId: 'comb', then: { rejected: 'not_in_inventory' } }
    ],
    expect: { inventory: [], worldItems: ['mermaid_voice', 'comb'], chest: [], historyDepth: 3 }
  }
];
