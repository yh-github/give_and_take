import { recordAttempt } from '../../logic/generationDiagnostics.ts';
import { createRNG, shuffle, type RNG, type SeedInput } from '../../logic/rng.ts';
import { solvePuzzle } from '../../logic/solver.ts';
import type { LevelDefinition, Point2D, PuzzleData, PuzzleEntity, SolutionStep } from '../../types/index.ts';
import {
  CAMP_POS, FISHERMAN, FORAGE, FORAGE_STOCK, HOLLOW, HOUND, MINER, RAFT, TIMBER, TOOLMAKER, TRADERS, TROLL, WORLD_HEIGHT, WORLD_WIDTH,
  spot, type ForageKind, type Islander
} from './data.ts';
import { normalizeHomeIslandSettings } from './presets.ts';

/*
 * How a puzzle is laid out. Everything starts from what grows wild:
 *
 *   toll    villagers -> what the troll asks for (or, instead, what the toolmaker wants for an axe)
 *   gift    villagers -> the second thing the troll asks for; without villagers, something wild
 *   light   people beyond the troll -> a lantern for the dwarf
 *   pay     villagers, then people beyond the troll -> the second thing the dwarf asks for
 *
 * Each trader has one trade and every good comes from one trader, so the way to the mine takes exactly
 * `targetSteps` trades. The raft needs nothing but the toll and what grows back, so it can always be had instead.
 */

const FORAGE_LOOK: Record<ForageKind, { name: string; emoji: string }> = {
  apple: { name: 'Apple Tree', emoji: '🍎' },
  flower: { name: 'Wildflowers', emoji: '🌸' },
  fish: { name: 'Fishing Spot', emoji: '🐟' },
  mushroom: { name: 'Mushrooms', emoji: '🍄' }
};
const LANTERN = 'lantern';
/** Loose traders who only tempt, on top of those with a part to play. */
const DECOYS = 4;
/** How many of them want a good that is needed elsewhere. */
const trapsFor = (steps: number) => (steps <= 8 ? 0 : steps <= 10 ? 2 : 3);

interface Person extends Islander {
  id: string;
}
interface Slot {
  zone: 1 | 2;
  /** First of its chain: wants something wild. */
  first: boolean;
  /** Last of its chain: gives one of these. */
  mustGive: readonly string[] | null;
}
interface Trade {
  person: Person;
  wants: string[];
  gives: string;
}

const range = (n: number) => Array.from({ length: Math.max(0, n) }, (_, i) => i);
const oneOf = (options: readonly (readonly number[])[], rng: RNG) => options[Math.floor(rng() * options.length)];

/** How many traders each part takes: `[toll, gift, pay before the troll, pay beyond the troll, light]`. */
const SPLITS: Record<number, readonly (readonly number[])[]> = {
  5: [[2, 0, 1, 1, 1], [3, 0, 0, 1, 1]],
  6: [[3, 0, 1, 1, 1], [2, 1, 1, 1, 1]],
  7: [[3, 0, 1, 1, 2], [2, 1, 1, 2, 1], [3, 1, 0, 2, 1]],
  8: [[3, 0, 2, 1, 2], [3, 1, 1, 2, 1], [2, 1, 2, 1, 2]],
  9: [[3, 1, 2, 1, 2], [3, 2, 1, 2, 1], [4, 0, 2, 1, 2]],
  10: [[3, 2, 2, 1, 2], [4, 1, 2, 2, 1], [3, 1, 2, 2, 2]],
  11: [[4, 1, 2, 2, 2], [3, 2, 2, 2, 2]],
  12: [[4, 2, 2, 2, 2], [3, 2, 3, 2, 2], [4, 1, 3, 2, 2]]
};

/** Gives every slot a person who wants what the one before gives. Each person and each good is used once. */
function cast(slots: readonly Slot[], people: readonly Person[], rng: RNG): Trade[] | null {
  const usedPeople = new Set<string>();
  const usedGoods = new Set<string>();
  const trades: Trade[] = [];
  const wildFirst: string[] = [];
  let tries = 0;

  const fill = (k: number): boolean => {
    if (k === slots.length) return true;
    if (++tries > 20000) return false;
    const { zone, first, mustGive } = slots[k];
    for (const person of shuffle(people.filter((p) => p.zone === zone && !usedPeople.has(p.id)), rng)) {
      let input = '';
      if (first) {
        // Different chains start with different wild things as long as there are any
        const wild = shuffle(['apple', 'flower', 'fish', ...(zone === 2 ? ['mushroom'] : [])].filter((w) => person.wants.includes(w)), rng);
        input = wild.find((w) => !wildFirst.includes(w)) ?? wild[0] ?? '';
      } else {
        const { gives } = trades[k - 1];
        if (person.wants.includes(gives)) input = gives;
      }
      if (!input) continue;
      const wares = shuffle(person.gives, rng).filter((g) => !usedGoods.has(g) && (mustGive ? mustGive.includes(g) : g !== LANTERN));
      for (const gives of wares) {
        usedPeople.add(person.id);
        usedGoods.add(gives);
        trades.push({ person, wants: [input], gives });
        if (first) wildFirst.push(input);
        if (fill(k + 1)) return true;
        if (first) wildFirst.pop();
        trades.pop();
        usedGoods.delete(gives);
        usedPeople.delete(person.id);
      }
    }
    return false;
  };
  return fill(0) ? trades : null;
}

/** The solver knows one place of each kind. Sends the hero to the one least out of the way that still has some. */
function spreadForaging(path: readonly SolutionStep[], entities: readonly PuzzleEntity[]): SolutionStep[] {
  const byId = new Map(entities.map((e) => [e.id, e]));
  const picked = new Map<string, number>();
  let here: Point2D = CAMP_POS;
  let trollPaid = false;
  return path.map((step, i) => {
    const entity = byId.get(step.entityId ?? '')!;
    if (!entity.isPreset) {
      here = entity;
      trollPaid ||= entity.id === 'troll';
      return step;
    }
    const next = path.slice(i + 1).map((s) => byId.get(s.entityId ?? '')!).find((e) => !e.isPreset) ?? entity;
    const detour = (e: PuzzleEntity) => Math.hypot(e.x - here.x, e.y - here.y) + Math.hypot(e.x - next.x, e.y - next.y);
    const [place = entity] = entities
      .filter((e) => e.isPreset && e.reward === entity.reward && (e.zone === 1 || trollPaid) && (picked.get(e.id) ?? 0) < Number(e.stock))
      .sort((a, b) => detour(a) - detour(b));
    picked.set(place.id, (picked.get(place.id) ?? 0) + 1);
    here = place;
    return { ...step, entityId: place.id };
  });
}

function buildAttempt(level: LevelDefinition, targetSteps: number, numDiggers: number, rng: RNG): PuzzleData | null {
  const hounds = shuffle(HOUND.at, rng).slice(0, numDiggers).map((at, i): Person => ({ ...HOUND, id: `dog_${i}`, zone: 1, at }));
  const people: Person[] = [...Object.entries(TRADERS).map(([id, p]): Person => ({ id, ...p })), ...hounds];

  const [toll, gift, payHere, payBeyond, light] = oneOf(SPLITS[targetSteps - 2], rng);
  const chain = (zones: readonly (1 | 2)[], mustGive: readonly string[]): Slot[] =>
    zones.map((zone, i) => ({ zone, first: i === 0, mustGive: i === zones.length - 1 ? mustGive : null }));
  const near = (n: number) => range(n).map((): 1 => 1);
  const far = (n: number) => range(n).map((): 2 => 2);
  // The hardest to fill first
  const slots = [
    ...chain(far(light), [LANTERN]),
    ...chain([...near(payHere), ...far(payBeyond)], MINER.wants),
    ...chain(near(toll), TROLL.wants),
    ...chain(near(gift), TROLL.wants)
  ];
  const trades = cast(slots, people, rng);
  if (!trades) return null;
  const endOf = (length: number) => trades[length - 1].gives;
  const lightEnd = light;
  const payEnd = lightEnd + payHere + payBeyond;
  const tollEnd = payEnd + toll;
  const wildGift = shuffle(['fish', 'apple'], rng)[0];
  const tollGood = endOf(tollEnd);
  const troll = [tollGood, gift > 0 ? endOf(tollEnd + gift) : wildGift];
  const miner = [LANTERN, endOf(payEnd)];

  // A second, wild thing for some of the first traders, so that a trade is not always one for one
  for (const { person, wants } of trades) {
    if (!['apple', 'flower', 'fish'].includes(wants[0]) || rng() < 0.6) continue;
    const extra = ['apple', 'flower', 'fish'].find((w) => w !== wants[0] && person.wants.includes(w));
    if (extra) wants.push(extra);
  }

  // Everybody else tempts. What they give is no use to anyone; some want a good that is needed elsewhere.
  const needed = new Set(trades.map((t) => t.gives));
  const taken = new Set(trades.map((t) => t.person.id));
  const spare = shuffle(people.filter((p) => !taken.has(p.id)), rng)
    // The hounds one asked for always come
    .sort((a, b) => Number(b.id.startsWith('dog_')) - Number(a.id.startsWith('dog_')))
    .slice(0, Math.max(DECOYS, hounds.length));
  const useless = new Set(spare.flatMap((p) => p.gives).filter((g) => !needed.has(g) && g !== LANTERN));
  let traps = trapsFor(targetSteps);
  const decoys = spare.flatMap((person): Trade[] => {
    const gives = shuffle(person.gives.filter((g) => useless.has(g)), rng)[0] ?? shuffle(['apple', 'flower'], rng)[0];
    // Beyond the troll only the goods that get there can be wasted
    const bait = trades.slice(0, person.zone === 2 ? payEnd : tollEnd + gift)
      .filter((t) => t.person.zone <= person.zone && t.gives !== LANTERN)
      .map((t) => t.gives)
      .filter((g) => person.wants.includes(g) && g !== gives);
    const harmless = person.wants.filter((w) => !needed.has(w) && w !== gives);
    if (traps > 0 && bait.length > 0) {
      traps--;
      return [{ person, wants: [shuffle(bait, rng)[0]], gives }];
    }
    return harmless.length > 0 ? [{ person, wants: [shuffle(harmless, rng)[0]], gives }] : [];
  });

  const at = (p: Pick<Islander, 'name' | 'emoji' | 'at' | 'zone'>) => ({ name: p.name, emoji: p.emoji, ...spot(p.at), zone: p.zone });
  const plain = { isGatekeeper: false, isGoal: false } as const;
  const traders = [...trades, ...decoys].map(({ person, wants, gives }): PuzzleEntity => ({
    id: person.id, ...at(person), requires: wants, reqType: 'AND', reward: gives, ...plain,
    ...(person.id.startsWith('dog_') ? { isDigger: true } : {})
  }));
  const parts: PuzzleEntity[] = [
    { id: 'troll', ...at(TROLL), requires: troll, reqType: 'AND', reward: null, isGatekeeper: true, isGoal: false, unlocksZones: [2] },
    { id: 'miner', ...at(MINER), requires: miner, reqType: 'AND', reward: null, isGatekeeper: false, isGoal: true }
  ];
  const raft: PuzzleEntity[] = [
    { id: 'carpenter', ...at(TOOLMAKER), requires: [tollGood], reqType: 'AND', reward: TOOLMAKER.gives, ...plain },
    { id: 'fisherman', ...at(FISHERMAN), requires: ['apple', 'flower'], reqType: 'AND', reward: FISHERMAN.gives, ...plain },
    ...TIMBER.map((place, i): PuzzleEntity => ({
      id: `timber_tree_${i}`, name: 'Timber Pine', emoji: '🌲', ...spot(place), zone: 1,
      requires: ['axe'], keepRequires: ['axe'], reqType: 'AND', reward: 'wood', ...plain
    })),
    {
      id: 'raft_dock', name: 'Unfinished Raft', emoji: '🪵', ...spot(RAFT.at), zone: 1,
      requires: [...RAFT.needs], reqType: 'AND', reward: null, isGatekeeper: false, isGoal: false
    }
  ];
  const hollow: PuzzleEntity = {
    id: 'hollow', name: 'Behind the Falls', emoji: '', ...spot(HOLLOW.at), zone: 2, requires: [...HOLLOW.needs], reqType: 'AND', reward: null, ...plain
  };
  const forage = FORAGE.map(({ kind, zone, at: place }, i): PuzzleEntity => ({
    id: `forage_${kind}_${i}`, ...FORAGE_LOOK[kind], ...spot(place), zone, requires: [], reqType: 'AND', reward: kind,
    isPreset: true, isRepeatable: true, ...plain, ...FORAGE_STOCK[kind]
  }));

  // One spot of each kind is as good as all of them, and the other ways out are not the one asked for
  const firstOfKind = forage.filter((f, i) => forage.findIndex((g) => g.reward === f.reward) === i);
  const solved = solvePuzzle([], [...firstOfKind, ...traders, ...parts], 'miner', level);
  if (!solved) return null;
  return {
    startItems: [],
    puzzleEntities: [...forage, ...traders, ...parts, ...raft, hollow],
    goalEntityId: 'miner',
    solution: spreadForaging(solved.path, [...forage, ...traders, ...parts]),
    steps: solved.steps,
    levelId: level.id,
    geometry: { worldWidth: WORLD_WIDTH, worldHeight: WORLD_HEIGHT, campPos: { ...CAMP_POS } }
  };
}

export function generateHomeIslandPuzzle(
  level: LevelDefinition,
  targetSteps?: unknown,
  numDiggers?: unknown,
  seed: SeedInput = null
): PuzzleData | null {
  const settings = normalizeHomeIslandSettings({ targetSteps, numDiggers });
  const resolvedSeed = seed ?? `home_island_${Math.floor(createRNG(null)() * 1e9)}`;
  const rng = createRNG(resolvedSeed);
  for (let attempt = 0; attempt < 12; attempt++) {
    recordAttempt();
    const puzzle = buildAttempt(level, settings.targetSteps, settings.numDiggers, rng);
    if (puzzle) return { ...puzzle, seed: resolvedSeed };
  }
  return null;
}
