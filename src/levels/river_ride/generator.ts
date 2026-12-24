import { recordAttempt } from '../../logic/generationDiagnostics.ts';
import { createRNG, shuffle, type RNG, type SeedInput } from '../../logic/rng.ts';
import { solvePuzzle } from '../../logic/solver.ts';
import type { LevelDefinition, PuzzleData, PuzzleEntity } from '../../types/index.ts';
import { castChains, type Person, type Slot, type Trade } from '../home_island/chains.ts';
import { FORAGE_STOCK, spot, WORLD_HEIGHT, WORLD_WIDTH } from '../home_island/data.ts';
import { FORAGE_LOOK } from '../home_island/generator.ts';
import { BANKS, HOUND, KEPT, LANDINGS, RAFT_NEEDS, raftId, raftSpot, START } from './data.ts';
import { normalizeRiverRideSettings } from './presets.ts';

/*
 * How a puzzle is laid out. Each landing is a small puzzle of its own that starts from nothing but the axe, because a
 * crash takes all the rest: a chain of trades to a rope, and a log from a chain of trades or from a trunk on the bank.
 * There are four logs and four ropes on the whole river, one of each for every raft, so nothing can be saved by
 * walking to another landing and the way takes exactly `targetSteps` steps.
 */

const [WOOD, ROPE] = RAFT_NEEDS;
/** Steps at a landing with the shortest chains: log, rope, launch. */
const LEAST = 3;
/** Most trades to a rope and to a log at one landing. */
const [LONGEST_ROPE, LONGEST_WOOD] = [2, 2];
const decoysFor = (steps: number) => (steps < 16 ? 4 : steps < 18 ? 6 : 7);
const trapsFor = (steps: number) => (steps <= 12 ? 0 : steps <= 14 ? 2 : 3);

/** How long the chains are at each landing. A log chain of 0 is the trunk. */
function lengths(targetSteps: number, rng: RNG): { rope: number; wood: number }[] {
  const legs = LANDINGS.map(() => ({ rope: 1, wood: rng() < 0.5 ? 0 : 1 }));
  for (let extra = targetSteps - LEAST * LANDINGS.length; extra > 0; extra--) {
    const longer = legs.flatMap((leg) => [
      ...(leg.rope < LONGEST_ROPE ? [() => { leg.rope++; }] : []),
      ...(leg.wood < LONGEST_WOOD ? [() => { leg.wood = Math.max(1, leg.wood) + 1; }] : [])
    ]);
    longer[Math.floor(rng() * longer.length)]();
  }
  return legs;
}

function buildAttempt(level: LevelDefinition, targetSteps: number, numDiggers: number, rng: RNG): PuzzleData | null {
  const kennels = shuffle(BANKS.flatMap(({ hound }, zone) => (hound ? [{ at: hound, zone }] : [])), rng).slice(0, numDiggers);
  const people: Person[] = [
    ...BANKS.flatMap((bank, zone) => bank.people.map((p) => ({ ...p, zone }))),
    ...kennels.map(({ at, zone }) => ({ ...HOUND, id: `dog_${zone}`, at, zone }))
  ];
  const legs = lengths(targetSteps, rng);
  const slots = legs.flatMap(({ rope, wood }, zone): Slot[] => {
    const wild = BANKS[zone].wild.map((w) => w.kind);
    return [[rope, ROPE], [wood, WOOD]].flatMap(([length, end]) => Array.from({ length: Number(length) }, (_, i): Slot => (
      { zone, wild, first: i === 0, mustGive: i === Number(length) - 1 ? [String(end)] : null }
    )));
  });
  const trades = castChains(slots, people, RAFT_NEEDS, rng);
  if (!trades) return null;

  // Everybody else tempts: what they give is no use for a raft, and some want a good that is
  const needed = new Set(trades.map((t) => t.gives));
  const taken = new Set(trades.map((t) => t.person.id));
  const idle = people.filter((p) => !taken.has(p.id));
  const spare = [...idle.filter((p) => p.id.startsWith('dog_')), ...shuffle(idle.filter((p) => !p.id.startsWith('dog_')), rng)];
  let traps = trapsFor(targetSteps);
  const decoys = spare.slice(0, Math.max(decoysFor(targetSteps), numDiggers)).flatMap((person): Trade[] => {
    const useless = person.gives.filter((g) => !needed.has(g) && !RAFT_NEEDS.includes(g));
    const gives = shuffle(useless, rng)[0] ?? 'apple';
    // Only what can be had at this landing; a log or a rope is always tempting to part with
    const here = trades.filter((t) => t.person.zone === person.zone).map((t) => t.gives);
    const bait = [...here.filter((g) => person.wants.includes(g)), ...(traps > 0 ? [ROPE, WOOD] : [])].filter((g) => g !== gives);
    if (traps > 0 && bait.length > 0) {
      traps--;
      return [{ person, wants: [bait[0]], gives }];
    }
    const harmless = person.wants.filter((w) => !needed.has(w) && w !== gives);
    return harmless.length > 0 ? [{ person, wants: [shuffle(harmless, rng)[0]], gives }] : [];
  });

  const plain = { zone: 1, isGatekeeper: false, isGoal: false } as const;
  const traders = [...trades, ...decoys].map(({ person, wants, gives }): PuzzleEntity => ({
    id: person.id, name: person.name, emoji: person.emoji, ...spot(person.at), requires: wants, reqType: 'AND', reward: gives, ...plain,
    ...(person.id.startsWith('dog_') ? { isDigger: true } : {})
  }));
  const banks = BANKS.flatMap(({ wild, trunk }, i): PuzzleEntity[] => [
    ...wild.map(({ kind, at }): PuzzleEntity => ({
      id: `forage_${kind}_${i}`, ...FORAGE_LOOK[kind], ...spot(at), requires: [], reqType: 'AND', reward: kind,
      ...plain, isPreset: true, isRepeatable: true, ...FORAGE_STOCK[kind]
    })),
    ...(legs[i].wood === 0 ? [{
      id: `trunk_${i}`, name: 'Driftwood', emoji: '🪵', ...spot(trunk), requires: [KEPT], keepRequires: [KEPT], reqType: 'AND' as const, reward: WOOD, ...plain
    }] : []),
    {
      id: raftId(i), name: 'Broken Raft', emoji: '🪵', ...raftSpot(i), requires: [...RAFT_NEEDS], reqType: 'AND', reward: null,
      ...plain, isGatekeeper: i < LANDINGS.length - 1, isGoal: i === LANDINGS.length - 1
    }
  ]);
  const goalEntityId = raftId(LANDINGS.length - 1);
  const puzzleEntities = [...banks, ...traders];
  const solved = solvePuzzle([KEPT], puzzleEntities, goalEntityId, level);
  if (!solved || solved.steps !== targetSteps) return null;
  return {
    startItems: [KEPT],
    puzzleEntities,
    goalEntityId,
    solution: solved.path,
    steps: solved.steps,
    levelId: level.id,
    geometry: { worldWidth: WORLD_WIDTH, worldHeight: WORLD_HEIGHT, campPos: { ...START } }
  };
}

export function generateRiverRidePuzzle(
  level: LevelDefinition,
  targetSteps?: unknown,
  numDiggers?: unknown,
  seed: SeedInput = null
): PuzzleData | null {
  const settings = normalizeRiverRideSettings({ targetSteps, numDiggers });
  const resolvedSeed = seed ?? `river_ride_${Math.floor(createRNG(null)() * 1e9)}`;
  const rng = createRNG(resolvedSeed);
  for (let attempt = 0; attempt < 20; attempt++) {
    recordAttempt();
    const puzzle = buildAttempt(level, settings.targetSteps, settings.numDiggers, rng);
    if (puzzle) return { ...puzzle, seed: resolvedSeed };
  }
  return null;
}
