import { describe, it, expect } from 'vitest';
import { createGameState, getLevelDefinition, step, tick } from '../src/engine/index.ts';
import { stockLeft, homeIslandRules } from '../src/levels/home_island/rules.ts';
import { FORAGE_STOCK } from '../src/levels/home_island/data.ts';
import { loadFrozenPuzzle } from './fixtures/puzzleFixtures.ts';

const start = () => createGameState(getLevelDefinition('home_island'), loadFrozenPuzzle('home_island'));
const TREE = 'forage_apple_0';
const { stock, regrowMs } = FORAGE_STOCK.apple;
const left = (state, id = TREE) => stockLeft(state, state.puzzle.puzzleEntities.find((e) => e.id === id));
const pick = (state, id = TREE) => step(state, { type: 'interact', entityId: id });
const pickAll = (state) => {
  for (let i = 0; i < stock; i++) state = pick(tick(state, 100).state).state;
  return state;
};

describe('Home Island foraging', () => {
  it('has a few apples on a tree, and then none', () => {
    const picked = pickAll(start());
    expect(picked.inventory).toEqual(Array(stock).fill('apple'));
    expect(left(picked)).toBe(0);
    const again = pick(picked);
    expect(again.rejected).toEqual({ reason: 'on_cooldown', entityId: TREE });
    expect(again.state).toBe(picked);
  });

  it('leaves the other trees alone', () => {
    const picked = pickAll(start());
    expect(left(picked, 'forage_apple_1')).toBe(stock);
    expect(pick(picked, 'forage_apple_1').rejected).toBeUndefined();
  });

  it('grows them back one by one, in the order they were picked', () => {
    const picked = pickAll(start());
    const soon = tick(picked, regrowMs - 100 * stock).state;
    expect(left(soon)).toBe(0);
    expect(left(tick(soon, 100).state)).toBe(1);
    const later = tick(soon, 100 * stock).state;
    expect(left(later)).toBe(stock);
    expect(later.levelState.regrowing).toEqual({});
  });

  it('keeps the count when nothing could be picked', () => {
    const full = createGameState(getLevelDefinition('home_island'), loadFrozenPuzzle('home_island'), {
      inventory: ['egg', 'bread', 'cheese', 'gold']
    });
    const tried = pick(full);
    expect(tried.rejected?.reason).toBe('inventory_full');
    expect(left(tried.state)).toBe(stock);
  });

  it('hangs an undone apple back, without turning back the clock', () => {
    const before = start();
    const after = tick(pick(before).state, 5000).state;
    const undone = homeIslandRules.resumeUndone(before, after);
    expect(left(undone)).toBe(stock);
    expect(undone.clockMs).toBe(after.clockMs);
  });
});
