import type { Scenario } from '../types.ts';
import { makeMinimalPuzzle } from '../../fixtures/puzzleFixtures.ts';

/** Gatekeepers, zone locks, segmented rocks and transformation/air-pocket gates. */
export const ZONE_SCENARIOS: Scenario[] = [
  {
    name: 'troll gatekeeper: zone 2 is locked until the AND trade unlocks it',
    covers: 'handleInteract zone check + computeUnlockedZones',
    fixture: { level: 'home_village', puzzle: 'frozen', start: { inventory: ['flower', 'fish', 'mushroom'] } },
    actions: [
      { type: 'interact', entityId: 'bear_na0', offer: ['mushroom'], then: { rejected: 'zone_locked', unlockedZones: [1] } },
      {
        type: 'interact',
        entityId: 'troll',
        offer: ['flower', 'fish'],
        then: { unlockedZones: [1, 2], defeated: ['troll'], inventory: ['mushroom'] }
      },
      { type: 'interact', entityId: 'bear_na0', offer: ['mushroom'] }
    ],
    expect: { inventory: ['axe'], defeated: ['troll', 'bear_na0'], unlockedZones: [1, 2], heroZone: 2, historyDepth: 2 }
  },
  {
    name: 'segmented rock: one broken segment is not a gap; two adjacent ones open the zone',
    covers: 'isSegmentedRockPassable / requiredAdjacent / #s tokens',
    fixture: { level: 'deep_cave', puzzle: 'frozen' },
    actions: [
      { type: 'interact', entityId: 'goblin_tr_4', offer: ['compass'], then: { rejected: 'zone_locked' } },
      { type: 'interact', entityId: 'preset_pickaxe_8' },
      {
        type: 'interact',
        entityId: 'rock_3',
        offer: ['pickaxe'],
        segment: 1,
        then: { defeated: ['preset_pickaxe_8', 'rock_3#s1'], unlockedZones: [1] }
      },
      {
        type: 'interact',
        entityId: 'rock_3',
        offer: ['pickaxe'],
        segment: 2,
        then: { defeated: ['preset_pickaxe_8', 'rock_3#s1', 'rock_3#s2', 'rock_3'], unlockedZones: [1, 2] }
      },
      { type: 'interact', entityId: 'goblin_tr_4', offer: ['compass'] }
    ],
    expect: { inventory: ['relic', 'gold_nugget'], unlockedZones: [1, 2], historyDepth: 4 }
  },
  {
    name: 'segmented rock without a segment index hits a default segment next to a broken one',
    covers: 'pickDefaultRockSegmentIndex',
    fixture: {
      level: 'deep_cave',
      puzzle: 'frozen',
      start: { inventory: ['pickaxe'], defeated: ['rock_3#s1'] }
    },
    actions: [{ type: 'interact', entityId: 'rock_3', offer: ['pickaxe'] }],
    expect: { defeated: ['rock_3#s1', 'rock_3#s0', 'rock_3'], unlockedZones: [1, 2], inventory: [] }
  },
  {
    name: 'chasm needs rope; guardian needs both items; then the cave treasure wins',
    fixture: {
      level: 'deep_cave',
      puzzle: 'frozen',
      start: { inventory: ['rope', 'gold_nugget', 'bone'] }
    },
    actions: [
      { type: 'interact', entityId: 'guard_enc_6', offer: ['gold_nugget', 'bone'], then: { rejected: 'zone_locked' } },
      { type: 'interact', entityId: 'chasm_enc_1', offer: ['rope'], then: { unlockedZones: [1, 3] } },
      { type: 'interact', entityId: 'guard_enc_6', offer: ['gold_nugget'], then: { rejected: 'requirements_unmet' } },
      { type: 'interact', entityId: 'guard_enc_6', offer: ['gold_nugget', 'bone'], then: { unlockedZones: [1, 3, 4] } },
      { type: 'interact', entityId: 'vault_treasure' }
    ],
    expect: { status: 'won', defeatedIncludes: ['chasm_enc_1', 'guard_enc_6', 'vault_treasure'], inventory: [] }
  },
  {
    name: 'Underground: the cave exit wins once its zone is open',
    fixture: { level: 'underground', puzzle: 'frozen', start: { unlockedZones: [1, 9] } },
    actions: [{ type: 'interact', entityId: 'deep_cave_exit' }],
    expect: { status: 'won', defeatedIncludes: ['deep_cave_exit'] }
  },
  {
    name: 'gatekeeper reachable from its far side (reverse access)',
    covers: 'isReverseAccess: a gatekeeper whose unlocked zone is already open can be used from that side',
    fixture: {
      level: 'home_village',
      puzzle: makeMinimalPuzzle({
        puzzleEntities: [
          {
            id: 'far_gate',
            name: 'Gate',
            emoji: '🪨',
            requires: ['pickaxe'],
            reqType: 'AND',
            reward: null,
            zone: 2,
            unlocksZones: [3],
            isGatekeeper: true,
            x: 50,
            y: 40
          },
          {
            id: 'minimal_goal',
            name: 'Treasure',
            emoji: '💎',
            requires: [],
            reqType: 'AND',
            reward: null,
            zone: 2,
            isGoal: true,
            x: 50,
            y: 70
          }
        ]
      }),
      start: { unlockedZones: [1, 3] }
    },
    actions: [
      { type: 'interact', entityId: 'far_gate', offer: ['pickaxe'], then: { unlockedZones: [1, 2, 3], defeated: ['far_gate'] } }
    ],
    expect: { inventory: [], unlockedZones: [1, 2, 3] }
  },
  {
    name: 'Ship Wreck: the captain\'s chest needs human form; zones are not enforced underwater',
    covers: 'requiresHuman / air-pocket block while transformed; sea levels skip the zone check',
    fixture: { level: 'shipwreck', puzzle: 'frozen', start: { inventory: ['anchor_key', 'sea_kelp'] } },
    actions: [
      { type: 'interact', entityId: 'captains_chest', offer: ['anchor_key'], then: { rejected: 'requires_human' } },
      { type: 'interact', entityId: 'crab_deck_1', offer: ['sea_kelp'], then: { inventory: ['anchor_key', 'pearl'] } }
    ],
    expect: { isTransformed: true, defeated: ['crab_deck_1'], status: 'playing' }
  }
];
