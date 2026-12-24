// Home Island's puzzles: as long as asked for, two ways to win, and nobody standing on somebody else.
import { describe, expect, it } from 'vitest';
import { createGameState, step } from '../src/engine/index.ts';
import LEVEL_REGISTRY from '../src/levels/logicRegistry.ts';
import { TRADERS, mapNodes } from '../src/levels/home_island/data.ts';
import { HOME_ISLAND_KNOBS } from '../src/levels/home_island/presets.ts';
import { generateLevelPuzzle } from '../src/logic/generator.ts';
import { solvePuzzle } from '../src/logic/solver.ts';
import { expectFirstTry, expectNoSillyPairs, FIRST_TRY, firstSeeds, generate, presetsOf } from './helpers/generationChecks.js';

const level = LEVEL_REGISTRY.home_island;
const find = (puzzle, id) => puzzle.puzzleEntities.find((e) => e.id === id);
/** Only the villagers' side: what is left to somebody who never pays the troll. */
const withoutTroll = ({ puzzleEntities }) => puzzleEntities.filter((e) => e.zone === 1 && e.id !== 'troll');

describe('Home Island puzzles', () => {
  it.each(presetsOf('home_island'))('%s: the first try is right, and free things do not lie at the feet of those who want them', (presetId) => {
    expectFirstTry('home_island', presetId, firstSeeds(3));
    expectNoSillyPairs('home_island', presetId, firstSeeds(3));
  });

  it('honours every setting, down to the hounds', () => {
    const { min, max } = HOME_ISLAND_KNOBS.targetSteps;
    for (let steps = min; steps <= max; steps++) {
      for (const hounds of [0, 3]) {
        const puzzle = generateLevelPuzzle(level, steps, hounds, `knob-${steps}-${hounds}`, null);
        expect(puzzle.steps, `setting ${steps}`).toBe(steps);
        expect(puzzle.puzzleEntities.filter((e) => e.isDigger)).toHaveLength(hounds);
        expect(puzzle.diagnostics.generation).toMatchObject(FIRST_TRY);
      }
    }
  });

  it.each(presetsOf('home_island'))('%s: the raft gets one away without the troll', (presetId) => {
    for (const k of firstSeeds(3)) {
      const puzzle = generate('home_island', presetId, k);
      const raft = solvePuzzle([], withoutTroll(puzzle), 'raft_dock', level);
      expect(raft, `seed ${k}`).not.toBeNull();
      const used = raft.path.map((s) => s.entityId);
      expect(used).toEqual(expect.arrayContaining(['carpenter', 'fisherman', 'raft_dock']));
      expect(used.filter((id) => id.startsWith('timber_tree'))).toHaveLength(4);
    }
  });

  it('the same good pays the troll or the toolmaker', () => {
    const puzzle = generate('home_island', 'normal', 0);
    expect(find(puzzle, 'troll').requires).toContain(find(puzzle, 'carpenter').requires[0]);
  });

  it('says which way out was taken', () => {
    const puzzle = generate('home_island', 'easy', 0);
    const end = (id, inventory) => step(
      createGameState(level, puzzle, { inventory, unlockedZones: [1, 2] }), { type: 'interact', entityId: id, offer: [...new Set(inventory)] }
    );
    const raft = end('raft_dock', ['wood', 'wood', 'wood', 'wood', 'rope']);
    expect(raft.state.status).toBe('won');
    expect(raft.events.find((e) => e.type === 'Victory').outcome).toBe('sea');
    expect(end('hollow', ['lantern']).events.find((e) => e.type === 'Victory').outcome).toBe('deep');
    const mine = end('miner', [...find(puzzle, 'miner').requires]);
    expect(mine.events.find((e) => e.type === 'Victory').outcome).toBe('cave');
  });

  it('keeps every spot apart, and only asks for goods somebody has', () => {
    mapNodes.forEach((a, i) => mapNodes.slice(i + 1).forEach((b) => {
      expect(Math.hypot(a.x - b.x, a.y - b.y), `${a.id} and ${b.id}`).toBeGreaterThan(14);
    }));
    const known = new Set(level.items.map((i) => i.id));
    for (const { wants, gives } of Object.values(TRADERS)) [...wants, ...gives].forEach((id) => expect(known.has(id), id).toBe(true));
  });
});
