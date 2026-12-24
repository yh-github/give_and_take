/**
 * A level may bring its own map (`LevelDefinition.WorldStageComponent`): a large world with its own drawing, camera and
 * ground to walk on. The game puts its usual people, items and hero on it and asks it for every walk. All positions
 * are in puzzle coordinates.
 */
import type { ReactNode, RefObject } from 'react';
import type { Action, GameState } from '../../engine/index.ts';
import type { Point2D } from '../../types/index.ts';

export interface WorldStageHandle {
  /** Where the hero ends up walking towards `target` (beside it, to talk), or `null` when there is no way. */
  routeTo(target: Point2D, isInteract: boolean): Point2D | null;
  /** Walks there. False when the walk was broken off. */
  walkTo(target: Point2D): Promise<boolean>;
  /** Breaks off the walk, if there is one. */
  stop(): void;
  /** Puts the hero there at once. */
  placeAt(target: Point2D): void;
  /** Plays how the level ends with this outcome (`LevelRules.victoryOutcome`), on the map itself. */
  playEnding(outcome: string | undefined): Promise<void>;
  /** Where the hero stands now, also on the way. */
  position(): Point2D;
}

export interface WorldStageProps {
  stageRef: RefObject<WorldStageHandle | null>;
  /** The element with the people and items, as large as the world. The stage sizes and moves it. */
  innerMapRef: RefObject<HTMLDivElement | null>;
  /** Where the game has the hero (while walking: where the walk began). */
  heroPos: Point2D;
  /** The way to zone 2 is open. */
  isGateOpen: boolean;
  /** The hero is walking or a trade is playing: the game takes no clicks. */
  isBusy: boolean;
  isDemonstrating: boolean;
  /** The shown engine state and the way to act on it, for what a level plays on the map itself. */
  engineState: GameState | null;
  dispatchAction: (action: Action) => unknown;
  worldWidth: number;
  worldHeight: number;
  children: ReactNode;
}
