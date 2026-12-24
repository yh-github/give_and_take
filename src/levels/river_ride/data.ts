/**
 * Down the river: from the pool under the great falls to the sea, on Home Island's map. Four times one is washed
 * ashore, and mends the raft with what the people there have.
 */
import type { EntityTemplate, MapNode } from '../../types/index.ts';
import { spot, type ForageKind } from '../home_island/data.ts';
import type { Person } from '../home_island/chains.ts';
import { CAMPS, type CampId, type SketchPoint } from '../home_island/island/plan.ts';

export { items } from '../home_island/data.ts';

/** Where the river washes one ashore, in its order. */
export const LANDINGS = ['pool', 'village', 'bend', 'delta'] as const satisfies readonly CampId[];

export const RAFT_NEEDS = ['wood', 'rope'];
/** All that is not lost in the water: it hangs on the belt. */
export const KEPT = 'axe';

const someone = (id: string, name: string, emoji: string, at: SketchPoint, wants: string[], gives: string[]) =>
  ({ id, name, emoji, at, wants, gives });

/** At each landing: some who trade, a hound's place, what grows wild, and a trunk the river left on the bank. */
export const BANKS: readonly {
  people: readonly Omit<Person, 'zone'>[];
  hound: SketchPoint | null;
  wild: readonly { kind: ForageKind; at: SketchPoint }[];
  trunk: SketchPoint;
}[] = [
  {
    people: [
      someone('farmer', 'Farmer', '👩‍🌾', [958, 1342], ['flower', 'apple', 'wool', 'hat', 'gold', 'bread'], ['egg', 'milk', 'cheese', 'rope']),
      someone('goat', 'Goat', '🐐', [868, 1390], ['apple', 'flower', 'hat', 'pie', 'bread'], ['milk', 'wool', 'cheese', 'wood']),
      someone('milkmaid', 'Milkmaid', '👱‍♀️', [855, 1357], ['flower', 'apple', 'cheese', 'egg', 'flute', 'wool'], ['milk', 'bread', 'rope', 'wood']),
      someone('wizard', 'Hermit Wizard', '🧙‍♂️', [834, 1389], ['flower', 'milk', 'egg', 'cheese', 'wool', 'apple'], ['gold', 'flute', 'rope', 'wood'])
    ],
    hound: [840, 1373],
    wild: [{ kind: 'flower', at: [928, 1396] }, { kind: 'apple', at: [973, 1384] }],
    trunk: [939, 1346]
  },
  {
    people: [
      someone('woodcutter', 'Woodcutter', '🧔', [697, 1548], ['apple', 'bread', 'pie', 'honey', 'meat', 'hat'], ['wood', 'honey', 'bone']),
      someone('baker', 'Baker', '👨‍🍳', [746, 1499], ['apple', 'flower', 'honey', 'gold', 'egg'], ['bread', 'pie', 'rope']),
      someone('granny', 'Granny', '👵', [762, 1509], ['flower', 'apple', 'honey', 'bread', 'pie', 'bone'], ['hat', 'wool', 'pie', 'rope']),
      someone('nomad', 'Nomad', '👳‍♂️', [719, 1484], ['flower', 'hat', 'pie', 'wool', 'bone', 'bread'], ['rope', 'gold', 'meat', 'wood'])
    ],
    hound: [748, 1483],
    wild: [{ kind: 'flower', at: [708, 1514] }, { kind: 'apple', at: [747, 1542] }],
    trunk: [692, 1562]
  },
  {
    people: [
      someone('fairy', 'Tree Fey', '🧚‍♀️', [714, 1591], ['flower', 'flute', 'honey', 'hat', 'egg'], ['wood', 'honey', 'flute']),
      someone('duck', 'Duck', '🦆', [697, 1596], ['flower', 'bread', 'pie', 'flute', 'hat'], ['egg', 'gold', 'rope']),
      someone('minstrel', 'Minstrel', '🧑‍🎤', [712, 1577], ['flower', 'egg', 'honey', 'gold', 'bone'], ['flute', 'hat', 'rope', 'wood']),
      someone('hare', 'Hare', '🐇', [704, 1609], ['flower', 'flute', 'hat', 'gold', 'egg'], ['bone', 'hat', 'rope', 'wood'])
    ],
    hound: null,
    wild: [{ kind: 'flower', at: [750, 1588] }],
    trunk: [694, 1578]
  },
  {
    people: [
      someone('fisherman', 'Fisherman', '🎣', [964, 1763], ['apple', 'flower', 'bread', 'pie', 'meat', 'cheese', 'bone'], ['rope', 'meat', 'bone']),
      someone('captain', 'Captain', '👨‍✈️', [999, 1756], ['flower', 'meat', 'hat', 'bone', 'cheese', 'gold'], ['gold', 'hat', 'rope', 'wood']),
      someone('cook', 'Cook', '👩‍🍳', [935, 1665], ['apple', 'meat', 'gold', 'flower', 'bone'], ['pie', 'bread', 'cheese', 'rope']),
      someone('sailor', 'Sailor', '👨‍🔧', [929, 1737], ['apple', 'pie', 'meat', 'bread', 'gold', 'hat'], ['wood', 'rope', 'bone', 'cheese'])
    ],
    hound: [1008, 1678],
    wild: [{ kind: 'flower', at: [978, 1657] }, { kind: 'apple', at: [1011, 1725] }],
    trunk: [911, 1747]
  }
];
export const HOUND = { name: 'Hound', emoji: '🐕', wants: ['bone', 'meat', 'bread', 'egg', 'pie', 'cheese', 'milk'], gives: ['bone', 'wool', 'hat', 'gold'] };

export const raftId = (landing: number) => `raft_${LANDINGS[landing]}`;
export const raftSpot = (landing: number) => spot(CAMPS[LANDINGS[landing]].raft);
/** Where one climbs out of the water: near the raft, and not on top of anybody. */
const SHORES: readonly SketchPoint[] = [[927, 1360], [682, 1524], [684, 1592], [945, 1706]];
export const shoreSpot = (landing: number) => spot(SHORES[landing]);
export const START = shoreSpot(0);

export const entities: EntityTemplate[] = [
  ...BANKS.flatMap(({ people }) => people.map(({ id, name, emoji, wants }) => ({ id, name, emoji, allowedReqs: [...wants] }))),
  { id: 'dog', name: HOUND.name, emoji: HOUND.emoji, allowedReqs: [...HOUND.wants] },
  { id: 'trunk', name: 'Driftwood', emoji: '🪵', allowedReqs: [KEPT] },
  { id: 'raft', name: 'Broken Raft', emoji: '🪵', allowedReqs: [...RAFT_NEEDS] }
];

const nodesByLanding: readonly MapNode[][] = BANKS.map(({ people, hound, wild, trunk }, i) => [
  ...people.map(({ id, at }) => ({ id, zone: 1, ...spot(at) })),
  ...(hound ? [{ id: `dog_${i}`, zone: 1, ...spot(hound) }] : []),
  ...wild.map(({ kind, at }) => ({ id: `forage_${kind}_${i}`, zone: 1, ...spot(at), isPreset: true })),
  { id: `trunk_${i}`, zone: 1, ...spot(trunk) },
  { id: raftId(i), zone: 1, ...raftSpot(i), ...(i === LANDINGS.length - 1 ? { isGoal: true } : {}) }
]);
export const mapNodes: MapNode[] = nodesByLanding.flat();

const landingById = new Map(nodesByLanding.flatMap((nodes, i) => nodes.map(({ id }) => [id, i] as const)));
/** At which landing somebody or something is. */
export const landingOfEntity = (id: string): number => landingById.get(id) ?? -1;
