/**
 * `useGameEngine()`: the View's handle on the headless engine (docs/HEADLESS_ENGINE_PLAN.md §2, Phase 1).
 *
 * The View turns input into engine `Action`s, the engine decides what happens (`step`), and an
 * `EventPlayer` turns the resulting `EngineEvent`s into animations and state updates.
 *
 * Phase 1 bridge: `GameInstance`'s `useState` values are still the source of truth. `readState` snapshots
 * them into a `GameState` for every action, and the player applies the engine's events to those setters in
 * step with the animations. The hook keeps the last committed `GameState`. Phase 2 makes that state the
 * source of truth (undo stack, save/load) and the setters go away.
 */
import { useCallback, useRef } from 'react';
import { step } from '../engine/index.ts';
import type { Action, GameState, StepResult } from '../engine/index.ts';
import type { LevelDefinition } from '../types/index.ts';

/** Plays a committed step: animations plus applying its events to the View's state. */
export type EventPlayer = (result: StepResult, action: Action) => void;

export interface GameEngineHandle {
  /**
   * Evaluates `action` against the current state without committing it, so the View can still abort
   * (for example when the walk to the entity has no path).
   */
  prepare(action: Action): StepResult | null;
  /** Commits a prepared result (it becomes the engine's current state) and hands it to `player`, if any. */
  commit(result: StepResult, action: Action, player?: EventPlayer): void;
  /** `prepare` + `commit`. */
  dispatch(action: Action, player?: EventPlayer): StepResult | null;
  /** The state after the last committed step (`null` before the first one). */
  getCommittedState(): GameState | null;
}

export function useGameEngine(level: LevelDefinition, readState: () => GameState | null): GameEngineHandle {
  const levelRef = useRef(level);
  levelRef.current = level;
  const readStateRef = useRef(readState);
  readStateRef.current = readState;
  const committedRef = useRef<GameState | null>(null);

  const prepare = useCallback((action: Action): StepResult | null => {
    const state = readStateRef.current();
    return state ? step(state, action, levelRef.current) : null;
  }, []);

  const commit = useCallback((result: StepResult, action: Action, player?: EventPlayer) => {
    committedRef.current = result.state;
    player?.(result, action);
  }, []);

  const dispatch = useCallback(
    (action: Action, player?: EventPlayer): StepResult | null => {
      const result = prepare(action);
      if (result) commit(result, action, player);
      return result;
    },
    [prepare, commit]
  );

  const getCommittedState = useCallback(() => committedRef.current, []);

  const handleRef = useRef<GameEngineHandle | null>(null);
  if (!handleRef.current) handleRef.current = { prepare, commit, dispatch, getCommittedState };
  return handleRef.current;
}
