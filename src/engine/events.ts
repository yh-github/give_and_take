/**
 * Selectors over a step's events (used by the View's event player and by tests).
 */
import type { EngineEvent, EngineEventType, StepResult } from './types.ts';

export type EngineEventOf<T extends EngineEventType> = Extract<EngineEvent, { type: T }>;

/** The first event of `type` (optionally matching `where`) in `result`. */
export function findEngineEvent<T extends EngineEventType>(
  result: Pick<StepResult, 'events'>,
  type: T,
  where?: (event: EngineEventOf<T>) => boolean
): EngineEventOf<T> | undefined {
  for (const event of result.events) {
    if (event.type === type && (!where || where(event as EngineEventOf<T>))) return event as EngineEventOf<T>;
  }
  return undefined;
}

export function hasEngineEvent<T extends EngineEventType>(
  result: Pick<StepResult, 'events'>,
  type: T,
  where?: (event: EngineEventOf<T>) => boolean
): boolean {
  return findEngineEvent(result, type, where) !== undefined;
}
