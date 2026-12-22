// @vitest-environment happy-dom
// One clock (docs/HEADLESS_ENGINE_PLAN.md §2.3): the View's bridge to the engine while time passes (`useGameEngine`
// ticking during a walk, quiet ticks, undo), the timer that drives it (`useGameClock`), and saves from before the
// engine ran the dolphin, the lanterns and the air gauge.
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useGameEngine } from '../src/components/useGameEngine.ts';
import { useGameClock } from '../src/components/game/useGameClock.ts';
import { restoreSavedGame } from '../src/components/game/useGamePersistence.ts';
import { createGameState, getLevelDefinition, serializeGameState } from '../src/engine/index.ts';
import { airOf } from '../src/levels/sea_shared/rules.ts';
import { BOAT_FIRST_SPAWN_MS, boatsOf, dolphinOf } from '../src/levels/sea_shared/time.ts';
import { adaptationMovesOf } from '../src/levels/ninja_garden/time.ts';
import { loadFrozenPuzzle } from './fixtures/puzzleFixtures.ts';

const underwater = getLevelDefinition('underwater');
const uwPuzzle = loadFrozenPuzzle('underwater');

const mountEngine = init => {
  let renders = 0;
  const hook = renderHook(() => {
    renders += 1;
    return useGameEngine({
      level: underwater,
      initial: () => ({ state: createGameState(underwater, uwPuzzle, init) }),
      observe: () => [],
      captureView: () => ({})
    });
  });
  return { engine: () => hook.result.current, renders: () => renders };
};

describe('useGameEngine on the clock', () => {
  it('re-renders only when a tick changes something that can be shown', () => {
    const { engine, renders } = mountEngine();
    act(() => { engine().tick(50); }); // the fish come in
    const before = renders();
    act(() => { for (let i = 0; i < 6; i++) engine().tick(50); });
    expect(renders()).toBe(before);
    expect(engine().getClockMs()).toBe(350);
    act(() => { engine().tick(50); });
    expect(renders()).toBeGreaterThan(before);
    expect(boatsOf(engine().state).active).toHaveLength(1);
  });

  it('keeps what happened during the walk when a prepared step is committed on arrival', () => {
    const { engine } = mountEngine({ inventory: ['boot'], levelState: { air: 9 } });
    const action = { type: 'interact', entityId: 'mermaid_2', offer: ['boot'] };
    const prepared = engine().prepare(action);
    act(() => { engine().tick(BOAT_FIRST_SPAWN_MS); });
    act(() => { engine().commit(prepared, action); });
    const state = engine().getState();
    expect(state.defeated).toContain('mermaid_2');
    expect(state.clockMs).toBe(BOAT_FIRST_SPAWN_MS);
    expect(boatsOf(state).active).toHaveLength(1);
    expect(airOf(state, underwater)).toBe(20);
  });

  it('undo takes the step back but not the time', () => {
    const { engine } = mountEngine({ inventory: ['boot'], levelState: { air: 9 } });
    act(() => { engine().dispatch({ type: 'moveTo', x: 30, y: 60 }); });
    expect(airOf(engine().getState(), underwater)).toBe(8);
    act(() => { engine().tick(BOAT_FIRST_SPAWN_MS); });
    act(() => { engine().undo(); });
    expect(airOf(engine().getState(), underwater)).toBe(9);
    expect(engine().getClockMs()).toBe(BOAT_FIRST_SPAWN_MS);
    expect(boatsOf(engine().state).active).toHaveLength(1);
  });
});

describe('useGameClock', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('passes on all the time that went by, also when the beat changes, and none while it is stopped', () => {
    let total = 0;
    const tick = dtMs => { total += dtMs; return null; };
    const { rerender, unmount } = renderHook(props => useGameClock({ tick, onTick: () => {}, ...props }), {
      initialProps: { running: true, periodMs: 50 }
    });
    vi.advanceTimersByTime(120);
    rerender({ running: true, periodMs: 40 });
    vi.advanceTimersByTime(80);
    expect(total).toBe(200);
    rerender({ running: false, periodMs: 40 });
    vi.advanceTimersByTime(1000);
    expect(total).toBe(200);
    rerender({ running: true, periodMs: 40 });
    vi.advanceTimersByTime(40);
    expect(total).toBe(240);
    unmount();
    vi.advanceTimersByTime(1000);
    expect(total).toBe(240);
  });
});

describe('saves whose flat fields hold the truth', () => {
  const save = (level, puzzle, flat, entries = []) => {
    const game = serializeGameState(createGameState(level, puzzle));
    return {
      version: 3, levelId: level.id, puzzle, game,
      history: entries.map(view => ({ game, view: { pathHistory: [], ...view } })),
      ...flat
    };
  };

  it('Under the Sea: air and the dolphin, for the game and for each undo step', () => {
    const { state, history } = restoreSavedGame(
      underwater,
      uwPuzzle,
      save(underwater, uwPuzzle, { air: 7, dolphinState: 'idle_deep', dolphinYPos: 58 }, [{ air: 12, dolphinState: 'idle_surface' }])
    );
    expect(airOf(state, underwater)).toBe(7);
    expect(dolphinOf(state).phase).toBe('deep');
    expect(airOf(history[0].state, underwater)).toBe(12);
    expect(dolphinOf(history[0].state).phase).toBe('surface');
  });

  it('Ninja Garden: lanterns and eyes; levels without them are not given any', () => {
    const level = getLevelDefinition('ninja_garden');
    const puzzle = loadFrozenPuzzle('ninja_garden');
    const flat = { air: 7, litBraziers: ['toro_gate_east'], ninjaAdaptationMoves: 2 };
    const { state } = restoreSavedGame(level, puzzle, save(level, puzzle, flat));
    expect(state.levelState.litBraziers).toEqual(['toro_gate_east']);
    expect(adaptationMovesOf(state)).toBe(2);
    expect(state.levelState).not.toHaveProperty('air');
  });
});
