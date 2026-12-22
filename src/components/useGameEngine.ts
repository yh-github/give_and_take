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
 * Fields the View still owns (hero position and form, a few story flags) are copied into the engine state by
 * `sync` before every step and tick. Undo entries carry a snapshot of the View's own state (`captureView`) next to
 * the `GameState`.
 *
 * There is one clock, the engine's `clockMs`: `useGameClock` advances it with `tick`, and everything that moves by
 * itself (boats, the dolphin, the garden's critters, storm and eyes) is read from the state.
 */
import { useCallback, useRef, useState } from 'react';
import { applyEngineEvent, changesItemsOrProgress, getLevelRules, popUndo, pushUndo, step, tick } from '../engine/index.ts';
import type { Action, EngineEvent, GameState, HeroPos, LevelState, StepResult, UndoEntry } from '../engine/index.ts';
import type { LevelDefinition } from '../types/index.ts';

/** Plays a committed step: animations plus `present`ing its events. */
export type EventPlayer = (result: StepResult, action: Action) => void;

export interface CommitOptions<View> {
  /** Push an undo entry (default: the step's `undoable`). `false` when the View already took a `checkpoint`. */
  undo?: boolean;
  /** The View snapshot for the undo entry (default: `captureView()` now). */
  view?: View;
}

export interface PrepareOptions {
  /**
   * Where the hero set out from. An action dispatched when its walk ends is decided from there (the View has
   * already moved the hero to the end).
   */
  from?: HeroPos;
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
  prepare(action: Action, options?: PrepareOptions): StepResult | null;
  /**
   * Commits a prepared result: it becomes the engine state (pushing an undo entry when it is undoable). With a
   * `player`, the shown state follows as the player `present`s the events; without one it follows at once.
   * When the clock has moved on since `prepare` (the hero walked there), the action is evaluated again on the
   * current state from where the hero set out, so nothing that happened meanwhile is lost.
   */
  commit(result: StepResult, action: Action, player?: EventPlayer, options?: CommitOptions<View>): void;
  /** `prepare` + `commit`. */
  dispatch(action: Action, player?: EventPlayer, options?: CommitOptions<View> & PrepareOptions): StepResult | null;
  /** Advances the clock by `dtMs`. The View re-renders only when something it can show has changed. */
  tick(dtMs: number): StepResult | null;
  /** The engine's clock now. */
  getClockMs(): number;
  /** Sets module state for a cutscene or the solution demo, without a step (every lantern lit, eyes adapted). */
  patchLevelState(patch: LevelState): void;
  /** Shows the not-yet-shown events of the last commit that match `which` (all of them by default). */
  present(which?: (event: EngineEvent) => boolean): void;
  /** Pushes an undo entry for the current state (an action whose outcome the View settles later). */
  checkpoint(view?: View): void;
  /** Pops the last undo entry and returns to its state (`null` when there is nothing to undo). */
  undo(): UndoEntry<View> | null;
  /**
   * Shows the items and progress of `state` without a step or an undo entry (the clock and module state go on).
   * Only the solution demo uses this: it plays the certified solution as a scripted show.
   */
  replace(state: GameState): void;
}

interface Pending {
  events: EngineEvent[];
  shown: boolean[];
}

const STABLE_FIELDS = ['inventory', 'campItems', 'defeated', 'unlockedZones'] as const;

const sameItems = (a: readonly unknown[], b: readonly unknown[]) => a.length === b.length && a.every((v, i) => v === b[i]);

/** The entries of `next` that differ from `prev` (by identity: rules replace what they change). */
function changedLevelState(prev: LevelState, next: LevelState): LevelState {
  const changed: LevelState = {};
  for (const key of Object.keys(next)) if (next[key] !== prev[key]) changed[key] = next[key];
  return changed;
}

/**
 * `next` with the backpack / world items / defeated set / zones arrays (and the module state) of `prev` wherever
 * their contents did not change, and `prev` itself when nothing did. Every engine step copies those; reusing the
 * unchanged ones keeps the View's memos and effects that depend on them from re-running for nothing.
 */
function withStableArrays(prev: GameState | null, next: GameState | null): GameState | null {
  if (!prev || !next || prev === next) return next;
  const stable: GameState = { ...next };
  if (
    Object.keys(prev.levelState).length === Object.keys(next.levelState).length &&
    Object.keys(changedLevelState(prev.levelState, next.levelState)).length === 0
  ) {
    stable.levelState = prev.levelState;
  }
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
  /** The state each prepared result was decided on. */
  const basesRef = useRef(new WeakMap<StepResult, GameState>());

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

  const getClockMs = useCallback(() => engineRef.current?.clockMs ?? 0, []);

  const prepare = useCallback((action: Action, options: PrepareOptions = {}): StepResult | null => {
    if (!engineRef.current) return null;
    const synced = syncRef.current(engineRef.current);
    const { from } = options;
    const base = from ? { ...synced, hero: { ...synced.hero, x: from.x, y: from.y, zone: from.zone } } : synced;
    const result = step(base, action, levelRef.current);
    basesRef.current.set(result, base);
    return result;
  }, []);

  const tickBy = useCallback(
    (dtMs: number): StepResult | null => {
      if (!engineRef.current) return null;
      const base = syncRef.current(engineRef.current);
      const result = tick(base, dtMs, levelRef.current);
      engineRef.current = result.state;
      const changed = changedLevelState(base.levelState, result.state.levelState);
      if (shownRef.current && Object.keys(changed).length > 0) {
        // Only what the clock changed: a step that is still being played keeps its unshown part.
        show({ ...shownRef.current, levelState: { ...shownRef.current.levelState, ...changed } });
      }
      return result;
    },
    [show]
  );

  const patchLevelState = useCallback(
    (patch: LevelState) => {
      if (!engineRef.current) return;
      engineRef.current = { ...engineRef.current, levelState: { ...engineRef.current.levelState, ...patch } };
      if (shownRef.current) show({ ...shownRef.current, levelState: { ...shownRef.current.levelState, ...patch } });
    },
    [show]
  );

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
    (prepared: StepResult, action: Action, player?: EventPlayer, options: CommitOptions<View> = {}) => {
      settle();
      const base = basesRef.current.get(prepared);
      const result =
        base && engineRef.current && engineRef.current.clockMs !== base.clockMs
          ? step({ ...syncRef.current(engineRef.current), hero: base.hero }, action, levelRef.current)
          : prepared;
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
    (action: Action, player?: EventPlayer, options?: CommitOptions<View> & PrepareOptions): StepResult | null => {
      const result = prepare(action, options);
      if (result) commit(result, action, player, options);
      return result;
    },
    [prepare, commit]
  );

  const undo = useCallback((): UndoEntry<View> | null => {
    const popped = popUndo(historyRef.current);
    if (!popped) return null;
    const restored = popped.entry.state;
    const resume = getLevelRules(levelRef.current.id).resumeUndone;
    engineRef.current = resume && engineRef.current ? resume(restored, engineRef.current) : restored;
    settle();
    setStack(popped.stack);
    return popped.entry;
  }, [settle, setStack]);

  const replace = useCallback(
    (state: GameState) => {
      const { clockMs, rng, levelState } = engineRef.current ?? state;
      engineRef.current = { ...state, clockMs, rng, levelState };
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
    tick: tickBy,
    getClockMs,
    patchLevelState,
    present,
    checkpoint,
    undo,
    replace
  };
}
