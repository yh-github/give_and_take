/**
 * Undo (docs/HEADLESS_ENGINE_PLAN.md §2.1): a stack of earlier `GameState`s. A step whose result is `undoable`
 * pushes the state it started from; undo pops it back. States are immutable and structurally shared, so an
 * entry costs only what changed.
 *
 * `extra` carries what the View still owns outside `GameState` until the later phases move it in (hero path,
 * air, cave exploration, ninja hiding spots…); the engine never looks at it.
 */
import type { GameState } from './types.ts';

export interface UndoEntry<Extra = undefined> {
  state: GameState;
  extra: Extra;
}

export type UndoStack<Extra = undefined> = ReadonlyArray<UndoEntry<Extra>>;

/** `stack` with `entry` on top (the input is not modified). */
export function pushUndo<Extra>(stack: UndoStack<Extra>, entry: UndoEntry<Extra>): UndoEntry<Extra>[] {
  return [...stack, entry];
}

/** The top entry and the stack without it, or `null` when there is nothing to undo. */
export function popUndo<Extra>(stack: UndoStack<Extra>): { entry: UndoEntry<Extra>; stack: UndoEntry<Extra>[] } | null {
  if (stack.length === 0) return null;
  return { entry: stack[stack.length - 1], stack: stack.slice(0, -1) };
}
