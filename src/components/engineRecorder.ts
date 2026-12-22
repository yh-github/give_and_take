/**
 * A tap on everything the View does to the engine, in order. Playing the log back through the engine alone must end
 * in the same state: that is what the UI/engine parity test checks (`tests/ui_engine_parity.full.test.jsx`). Off
 * unless a test turns it on.
 */
import type { Action, GameState, HeroState } from '../engine/index.ts';

export type EngineLogEntry =
  /** A puzzle, a save or a restart was loaded. */
  | { kind: 'load'; state: GameState | null }
  /** An action was applied, decided from where `hero` stood. `after`: the state the game went on with. */
  | { kind: 'step'; action: Action; hero: HeroState; after: GameState }
  | { kind: 'tick'; dtMs: number; after: GameState }
  /** An undo entry was taken. */
  | { kind: 'checkpoint' }
  | { kind: 'undo'; after: GameState };

let recorder: ((entry: EngineLogEntry) => void) | null = null;

export function setEngineRecorder(next: ((entry: EngineLogEntry) => void) | null): void {
  recorder = next;
}

export function recordEngine(entry: EngineLogEntry): void {
  recorder?.(entry);
}
