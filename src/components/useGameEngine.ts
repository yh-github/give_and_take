/**
 * `useGameEngine()`: the View's handle on the headless engine (docs/HEADLESS_ENGINE_PLAN.md §2).
 *
 * Since Phase 2 the engine's `GameState` is the source of truth for the backpack, the camp chest and world
 * items, the defeated set and the open zones, and the undo stack is a stack of `GameState`s. The View turns
 * input into `Action`s, the engine decides (`step`), and an event player animates the result.
 *
 * Two states are kept:
 * - the **engine state**: the latest committed `GameState` (what the rules, saves and undo use);
 * - the **shown state**: what the View renders. While a step animates, the player reveals its events one by
 *   one (`present`) at the moments the animation shows them (a reward lands in the backpack when the flying
 *   item arrives); once every item/progress event is shown the shown state is the engine state again.
 *
 * Fields the View still owns until later phases (hero position and form, sea and ninja flags) are copied into
 * the engine state by `sync` before every step. Undo entries carry a snapshot of the View's own state
 * (`captureView`) next to the `GameState`.
 */
import { useCallback, useRef, useState } from 'react';
import { applyEngineEvent, changesItemsOrProgress, popUndo, pushUndo, step } from '../engine/index.ts';
import type { Action, EngineEvent, GameState, StepResult, UndoEntry } from '../engine/index.ts';
import type { LevelDefinition } from '../types/index.ts';

/** Plays a committed step: animations plus `present`ing its events. */
export type EventPlayer = (result: StepResult, action: Action) => void;

export interface CommitOptions<View> {
  /** Push an undo entry (default: the step's `undoable`). `false` when the View already took a `checkpoint`. */
  undo?: boolean;
  /** The View snapshot for the undo entry (default: `captureView()` now). */
  view?: View;
}

export interface GameEngineHandle<View> {
  /** The shown state (render from this). `null` until a puzzle is loaded. */
  state: GameState | null;
  /** The undo stack, oldest first. */
  history: ReadonlyArray<UndoEntry<View>>;
  /** The shown state right now (synchronous; for handlers that run between renders). */
  getShown(): GameState | null;
  /** The engine state with the View-owned fields synced in (for saves and rules). */
  getState(): GameState | null;
  /** Starts from `state` (a new puzzle, a loaded save, a restart) with the given undo stack. */
  load(state: GameState | null, history?: ReadonlyArray<UndoEntry<View>>): void;
  /**
   * Evaluates `action` against the current state without committing it, so the View can still abort
   * (for example when the walk to the entity has no path).
   */
  prepare(action: Action): StepResult | null;
  /**
   * Commits a prepared result: it becomes the engine state (pushing an undo entry when it is undoable). With a
   * `player`, the shown state follows as the player `present`s the events; without one it follows at once.
   */
  commit(result: StepResult, action: Action, player?: EventPlayer, options?: CommitOptions<View>): void;
  /** `prepare` + `commit`. */
  dispatch(action: Action, player?: EventPlayer, options?: CommitOptions<View>): StepResult | null;
  /** Shows the not-yet-shown events of the last commit that match `which` (all of them by default). */
  present(which?: (event: EngineEvent) => boolean): void;
  /** Pushes an undo entry for the current state (an action whose outcome the View settles later). */
  checkpoint(view?: View): void;
  /** Pops the last undo entry and returns to its state (`null` when there is nothing to undo). */
  undo(): UndoEntry<View> | null;
  /**
   * Shows `state` as the current state without a step or an undo entry. Only the solution demo uses this: it
   * plays the certified solution as a scripted show until Phase 6 replays it through `step`.
   */
  replace(state: GameState): void;
}

interface Pending {
  events: EngineEvent[];
  shown: boolean[];
}

const STABLE_FIELDS = ['inventory', 'campItems', 'defeated', 'unlockedZones'] as const;

const sameItems = (a: readonly unknown[], b: readonly unknown[]) => a.length === b.length && a.every((v, i) => v === b[i]);

/**
 * `next` with the backpack / world items / defeated set / zones arrays of `prev` wherever their contents did not
 * change (and `prev` itself when nothing did). Every engine step copies those arrays; reusing the unchanged ones
 * keeps the View's memos and effects that depend on them from re-running for nothing.
 */
function withStableArrays(prev: GameState | null, next: GameState | null): GameState | null {
  if (!prev || !next || prev === next) return next;
  const stable: GameState = { ...next };
  for (const key of STABLE_FIELDS) {
    if (sameItems(prev[key] as readonly unknown[], next[key] as readonly unknown[])) {
      (stable as unknown as Record<string, unknown>)[key] = prev[key];
    }
  }
  const keys = Object.keys(stable) as Array<keyof GameState>;
  return keys.length === Object.keys(prev).length && keys.every(k => stable[k] === prev[k]) ? prev : stable;
}

export interface GameEngineOptions<View> {
  level: LevelDefinition;
  /** The state to start from (a saved game or a known puzzle), if any. */
  initial?: () => { state: GameState | null; history?: ReadonlyArray<UndoEntry<View>> };
  /** Copies the fields the View still owns into an engine state. */
  sync: (state: GameState) => GameState;
  /** Snapshot of the View-owned state for an undo entry. */
  captureView: () => View;
}

export function useGameEngine<View>({ level, initial, sync, captureView }: GameEngineOptions<View>): GameEngineHandle<View> {
  const levelRef = useRef(level);
  levelRef.current = level;
  const syncRef = useRef(sync);
  syncRef.current = sync;
  const captureViewRef = useRef(captureView);
  captureViewRef.current = captureView;

  const [boot] = useState(() => initial?.() ?? { state: null, history: [] });
  const [shown, setShown] = useState<GameState | null>(boot.state);
  const [history, setHistory] = useState<ReadonlyArray<UndoEntry<View>>>(boot.history ?? []);
  const engineRef = useRef<GameState | null>(boot.state);
  const shownRef = useRef<GameState | null>(boot.state);
  const historyRef = useRef<ReadonlyArray<UndoEntry<View>>>(boot.history ?? []);
  const pendingRef = useRef<Pending | null>(null);

  const show = useCallback((state: GameState | null) => {
    const next = withStableArrays(shownRef.current, state);
    shownRef.current = next;
    setShown(next);
  }, []);
  const setStack = useCallback((stack: ReadonlyArray<UndoEntry<View>>) => {
    historyRef.current = stack;
    setHistory(stack);
  }, []);
  /** Shows the engine state (ends any partly shown step). */
  const settle = useCallback(() => {
    pendingRef.current = null;
    if (shownRef.current !== engineRef.current) show(engineRef.current);
  }, [show]);

  const getState = useCallback(() => (engineRef.current ? syncRef.current(engineRef.current) : null), []);
  const getShown = useCallback(() => shownRef.current, []);

  const load = useCallback(
    (state: GameState | null, stack: ReadonlyArray<UndoEntry<View>> = []) => {
      engineRef.current = state;
      settle();
      show(state);
      setStack(stack);
    },
    [settle, show, setStack]
  );

  const prepare = useCallback((action: Action): StepResult | null => {
    const state = engineRef.current;
    return state ? step(syncRef.current(state), action, levelRef.current) : null;
  }, []);

  const checkpoint = useCallback(
    (view?: View) => {
      const state = engineRef.current;
      if (!state) return;
      setStack(pushUndo(historyRef.current, { state: syncRef.current(state), extra: view ?? captureViewRef.current() }));
    },
    [setStack]
  );

  const present = useCallback(
    (which?: (event: EngineEvent) => boolean) => {
      const pending = pendingRef.current;
      if (!pending) return;
      let next = shownRef.current;
      pending.events.forEach((event, idx) => {
        if (pending.shown[idx] || (which && !which(event)) || !next) return;
        next = applyEngineEvent(next, event);
        pending.shown[idx] = true;
      });
      if (pending.shown.every(Boolean)) settle();
      else if (next !== shownRef.current) show(next);
    },
    [settle, show]
  );

  const commit = useCallback(
    (result: StepResult, action: Action, player?: EventPlayer, options: CommitOptions<View> = {}) => {
      settle();
      if (options.undo ?? result.undoable) checkpoint(options.view);
      engineRef.current = result.state;
      const events = result.events.filter(changesItemsOrProgress);
      if (!player || events.length === 0) {
        settle();
      } else {
        pendingRef.current = { events, shown: events.map(() => false) };
      }
      player?.(result, action);
    },
    [settle, checkpoint]
  );

  const dispatch = useCallback(
    (action: Action, player?: EventPlayer, options?: CommitOptions<View>): StepResult | null => {
      const result = prepare(action);
      if (result) commit(result, action, player, options);
      return result;
    },
    [prepare, commit]
  );

  const undo = useCallback((): UndoEntry<View> | null => {
    const popped = popUndo(historyRef.current);
    if (!popped) return null;
    engineRef.current = popped.entry.state;
    settle();
    setStack(popped.stack);
    return popped.entry;
  }, [settle, setStack]);

  const replace = useCallback(
    (state: GameState) => {
      engineRef.current = state;
      settle();
    },
    [settle]
  );

  return {
    state: shown,
    history,
    getShown,
    getState,
    load,
    prepare,
    commit,
    dispatch,
    present,
    checkpoint,
    undo,
    replace
  };
}
