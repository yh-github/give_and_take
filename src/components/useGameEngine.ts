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
 * Nothing is ever written into the engine state from here. What only the View knows (where an animated walk has
 * brought the hero) is reported with ordinary actions (`observe`) before every step and tick, so a recording of the
 * actions is all it takes to replay a game. Undo entries carry a snapshot of the View's own state (`captureView`)
 * next to the `GameState`.
 *
 * There is one clock, the engine's `clockMs`: `useGameClock` advances it with `tick`, and everything that moves by
 * itself (boats, the dolphin, the garden's critters, storm and eyes) is read from the state.
 */
import { useCallback, useRef, useState } from 'react';
import { applyEngineEvent, changesItemsOrProgress, getLevelRules, popUndo, pushUndo, step, tick } from '../engine/index.ts';
import type { Action, EngineEvent, GameState, HeroPos, HeroState, LevelState, StepResult, UndoEntry } from '../engine/index.ts';
import type { LevelDefinition } from '../types/index.ts';
import { recordEngine } from './engineRecorder.ts';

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
  /** The engine state, with what the View observed reported to it (for saves and rules). */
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
   * When the engine state has moved on since `prepare` (the hero walked there), the action is evaluated again on
   * the current state from where the hero set out, so nothing that happened meanwhile is lost.
   */
  commit(result: StepResult, action: Action, player?: EventPlayer, options?: CommitOptions<View>): void;
  /** `prepare` + `commit`. */
  dispatch(action: Action, player?: EventPlayer, options?: CommitOptions<View> & PrepareOptions): StepResult | null;
  /** Advances the clock by `dtMs`. The View re-renders only when something it can show has changed. */
  tick(dtMs: number): StepResult | null;
  /** The engine's clock now. */
  getClockMs(): number;
  /** Shows the not-yet-shown events of the last commit that match `which` (all of them by default). */
  present(which?: (event: EngineEvent) => boolean): void;
  /** Pushes an undo entry for the current state (an action whose outcome the View settles later). */
  checkpoint(view?: View): void;
  /** Pops the last undo entry and returns to its state (`null` when there is nothing to undo). */
  undo(): UndoEntry<View> | null;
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
  /**
   * What the View knows and the engine cannot (where the walk it animated has brought the hero), as actions. Asked
   * before every step and tick; an action that tells the engine nothing new changes nothing.
   */
  observe: () => Action[];
  /** Snapshot of the View-owned state for an undo entry. */
  captureView: () => View;
}

export function useGameEngine<View>({ level, initial, observe, captureView }: GameEngineOptions<View>): GameEngineHandle<View> {
  const levelRef = useRef(level);
  levelRef.current = level;
  const observeRef = useRef(observe);
  observeRef.current = observe;
  const captureViewRef = useRef(captureView);
  captureViewRef.current = captureView;

  const [boot] = useState(() => {
    const start = initial?.() ?? { state: null, history: [] };
    recordEngine({ kind: 'load', state: start.state });
    return start;
  });
  const [shown, setShown] = useState<GameState | null>(boot.state);
  const [history, setHistory] = useState<ReadonlyArray<UndoEntry<View>>>(boot.history ?? []);
  const engineRef = useRef<GameState | null>(boot.state);
  const shownRef = useRef<GameState | null>(boot.state);
  const historyRef = useRef<ReadonlyArray<UndoEntry<View>>>(boot.history ?? []);
  const pendingRef = useRef<Pending | null>(null);
  /** The engine state each prepared result was decided on, and where the hero stood for it. */
  const basesRef = useRef(new WeakMap<StepResult, { engine: GameState; hero: HeroState }>());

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

  /** The engine state after the View's reports. */
  const getState = useCallback((): GameState | null => {
    if (!engineRef.current) return null;
    let state: GameState = engineRef.current;
    for (const action of observeRef.current()) {
      const next: GameState = step(state, action, levelRef.current).state;
      if (next === state) continue;
      recordEngine({ kind: 'step', action, hero: state.hero, after: next });
      state = next;
    }
    engineRef.current = state;
    return state;
  }, []);
  const getShown = useCallback(() => shownRef.current, []);

  const load = useCallback(
    (state: GameState | null, stack: ReadonlyArray<UndoEntry<View>> = []) => {
      engineRef.current = state;
      recordEngine({ kind: 'load', state });
      settle();
      show(state);
      setStack(stack);
    },
    [settle, show, setStack]
  );

  const getClockMs = useCallback(() => engineRef.current?.clockMs ?? 0, []);

  const prepare = useCallback((action: Action, options: PrepareOptions = {}): StepResult | null => {
    const engine = getState();
    if (!engine) return null;
    const { from } = options;
    const base = from ? { ...engine, hero: { ...engine.hero, x: from.x, y: from.y, zone: from.zone } } : engine;
    const result = step(base, action, levelRef.current);
    basesRef.current.set(result, { engine, hero: base.hero });
    return result;
  }, [getState]);

  const tickBy = useCallback(
    (dtMs: number): StepResult | null => {
      const base = getState();
      if (!base) return null;
      const result = tick(base, dtMs, levelRef.current);
      recordEngine({ kind: 'tick', dtMs, after: result.state });
      engineRef.current = result.state;
      const changed = changedLevelState(base.levelState, result.state.levelState);
      const events = result.events.filter(changesItemsOrProgress);
      if (shownRef.current && (Object.keys(changed).length > 0 || events.length > 0)) {
        // Only what the clock changed: a step that is still being played keeps its unshown part.
        const next = events.reduce(applyEngineEvent, shownRef.current);
        show({ ...next, levelState: { ...next.levelState, ...changed } });
      }
      return result;
    },
    [getState, show]
  );

  const checkpoint = useCallback(
    (view?: View) => {
      const state = getState();
      if (!state) return;
      recordEngine({ kind: 'checkpoint' });
      setStack(pushUndo(historyRef.current, { state, extra: view ?? captureViewRef.current() }));
    },
    [getState, setStack]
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
      const engine = getState();
      const result =
        base && engine && engine !== base.engine
          ? step({ ...engine, hero: { ...engine.hero, x: base.hero.x, y: base.hero.y, zone: base.hero.zone } }, action, levelRef.current)
          : prepared;
      if (options.undo ?? result.undoable) checkpoint(options.view);
      if (base) recordEngine({ kind: 'step', action, hero: base.hero, after: result.state });
      engineRef.current = result.state;
      const events = result.events.filter(changesItemsOrProgress);
      if (!player || events.length === 0) {
        settle();
      } else {
        pendingRef.current = { events, shown: events.map(() => false) };
      }
      player?.(result, action);
    },
    [settle, getState, checkpoint]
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
    const after = resume && engineRef.current ? resume(restored, engineRef.current) : restored;
    engineRef.current = after;
    recordEngine({ kind: 'undo', after });
    settle();
    setStack(popped.stack);
    return popped.entry;
  }, [settle, setStack]);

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
    present,
    checkpoint,
    undo
  };
}
