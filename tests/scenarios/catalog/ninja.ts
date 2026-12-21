import type { Scenario } from '../types.ts';

/** Ninja Garden: catching ninjas and the Moon Gate sockets (handleCatchGardenNinja / handlePortalSectionClick). */
export const NINJA_SCENARIOS: Scenario[] = [
  {
    name: 'a hidden ninja cannot be traded with until caught',
    fixture: { level: 'ninja_garden', puzzle: 'frozen', start: { inventory: ['gold_koban'] } },
    actions: [
      { type: 'interact', entityId: 'ninja_3', offer: ['gold_koban'], then: { rejected: 'hidden' } },
      { type: 'catchNinja', entityId: 'ninja_3', then: { ninjaFoundIds: ['ninja_3'], historyDepth: 1 } },
      { type: 'catchNinja', entityId: 'ninja_3', then: { rejected: 'already_done' } },
      { type: 'interact', entityId: 'ninja_3', offer: ['gold_koban'] }
    ],
    expect: { inventory: ['pyrite_cluster', 'pyrite_cluster'], defeated: ['ninja_3'], historyDepth: 2 }
  },
  {
    name: 'Moon Gate: a wrong stone sits in the socket until swapped; rotations complete it',
    covers: 'placePortalStone swap returns the old stone; rotation saves no undo step; #sec tokens',
    fixture: { level: 'ninja_garden', puzzle: 'frozen', start: { inventory: ['pond_lily', 'hagstone_jade', 'ammonite_fossil'] } },
    actions: [
      { type: 'interact', entityId: 'zen_cairn', then: { historyDepth: 0 } },
      {
        type: 'placePortalStone',
        entityId: 'zen_cairn',
        section: 0,
        itemId: 'pond_lily',
        then: { portalPlaced: { 0: 'pond_lily' }, inventory: ['hagstone_jade', 'ammonite_fossil'], defeated: [] }
      },
      {
        type: 'placePortalStone',
        entityId: 'zen_cairn',
        section: 0,
        itemId: 'hagstone_jade',
        then: { portalPlaced: { 0: 'hagstone_jade' }, inventory: ['ammonite_fossil', 'pond_lily'], defeated: [] }
      },
      { type: 'rotatePortalStone', entityId: 'zen_cairn', section: 0, then: { defeated: [] } },
      { type: 'rotatePortalStone', entityId: 'zen_cairn', section: 0, then: { defeated: ['zen_cairn#sec0'], historyDepth: 2 } },
      { type: 'rotatePortalStone', entityId: 'zen_cairn', section: 1, then: { rejected: 'requirements_unmet' } },
      { type: 'placePortalStone', entityId: 'zen_cairn', section: 1, itemId: 'ammonite_fossil' },
      { type: 'rotatePortalStone', entityId: 'zen_cairn', section: 1 }
    ],
    expect: {
      status: 'won',
      defeated: ['zen_cairn#sec0', 'zen_cairn#sec1', 'zen_cairn'],
      inventory: ['pond_lily'],
      historyDepth: 3
    }
  }
];
