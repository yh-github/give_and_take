import type { Scenario } from '../types.ts';

/** handleUndo / saveHistory: which actions are undoable and what an undo restores. */
export const UNDO_SCENARIOS: Scenario[] = [
  {
    name: 'nothing to undo at the start',
    fixture: { level: 'home_village', puzzle: 'frozen' },
    actions: [{ type: 'undo', then: { rejected: 'nothing_to_undo' } }],
    expect: { historyDepth: 0 }
  },
  {
    name: 'undo walks back a gatekeeper trade: items, defeated, zones and position',
    fixture: { level: 'home_village', puzzle: 'frozen', start: { inventory: ['flower', 'fish'] } },
    actions: [
      { type: 'interact', entityId: 'troll', offer: ['flower', 'fish'], then: { unlockedZones: [1, 2], atCamp: false } },
      { type: 'undo' }
    ],
    expect: { inventory: ['flower', 'fish'], defeated: [], unlockedZones: [1], atCamp: true, historyDepth: 0 }
  },
  {
    name: 'undo steps back one action at a time to the start',
    fixture: { level: 'home_village', puzzle: 'frozen', start: { inventory: [] } },
    actions: [
      { type: 'interact', entityId: 'forage_apple' },
      { type: 'catchFish', fishType: 'fish' },
      { type: 'interact', entityId: 'forage_flower', then: { inventory: ['apple', 'fish', 'flower'], historyDepth: 3 } },
      { type: 'undo', then: { inventory: ['apple', 'fish'], defeated: [] } },
      { type: 'undo', then: { inventory: ['apple'] } },
      { type: 'undo' },
      { type: 'undo', then: { rejected: 'nothing_to_undo' } }
    ],
    expect: { inventory: [], defeated: [], historyDepth: 0, atCamp: true }
  },
  {
    name: 'undo after victory resumes play',
    fixture: {
      level: 'home_village',
      puzzle: 'frozen',
      start: { inventory: ['wood', 'wood', 'wood', 'wood', 'rope'], defeated: ['troll'], unlockedZones: [1, 2] }
    },
    actions: [
      { type: 'interact', entityId: 'raft_dock', offer: ['wood', 'rope'], then: { status: 'won' } },
      { type: 'undo' }
    ],
    expect: { status: 'playing', inventory: ['wood', 'wood', 'wood', 'wood', 'rope'], defeated: ['troll'] }
  },
  {
    name: 'undo restores air and human form (Under the Sea)',
    fixture: {
      level: 'underwater',
      puzzle: 'frozen',
      start: { inventory: ['mermaid_voice', 'mermaid_voice', 'mermaid_voice', 'fish'] }
    },
    actions: [
      { type: 'interact', entityId: 'sea_witch', offer: ['mermaid_voice'] },
      { type: 'interact', entityId: 'crab_z3_0', offer: ['fish'] },
      { type: 'undo', then: { isTransformed: true, inventory: ['fish'], air: 18 } },
      { type: 'undo' }
    ],
    expect: {
      isTransformed: false,
      hasUnlockedMerman: false,
      air: 20,
      inventory: ['mermaid_voice', 'mermaid_voice', 'mermaid_voice', 'fish'],
      atCamp: true
    }
  },
  {
    name: 'undo of a camp-chest store puts the item back in the backpack',
    fixture: { level: 'ninja_garden', puzzle: 'frozen', start: { inventory: ['gold_koban'] } },
    actions: [
      { type: 'chestStore', itemId: 'gold_koban', then: { chest: ['gold_koban'], inventory: [] } },
      { type: 'undo' }
    ],
    expect: { chest: [], inventory: ['gold_koban'], historyDepth: 0 }
  },
  {
    name: 'refused actions add no undo step',
    fixture: { level: 'home_village', puzzle: 'frozen', start: { inventory: ['flower'] } },
    actions: [
      { type: 'interact', entityId: 'troll', offer: ['flower'], then: { rejected: 'requirements_unmet' } },
      { type: 'interact', entityId: 'bear_na0', offer: ['flower'], then: { rejected: 'zone_locked' } },
      // The refused troll trade still walked the hero away from camp.
      { type: 'chestTake', itemId: 'apple', then: { rejected: 'not_at_camp' } }
    ],
    expect: { historyDepth: 0, inventory: ['flower'], atCamp: false }
  }
];
