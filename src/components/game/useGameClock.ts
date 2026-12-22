/**
 * The View's only game clock (docs/HEADLESS_ENGINE_PLAN.md §2.3): one timer that passes real time on to the
 * engine's `tick`. Boats, the dolphin, the garden's critters, storm, gong and eyes all move by it.
 *
 * Timers elsewhere in the View only time animations of steps the engine has already decided.
 */
import { useEffect, useRef } from 'react';
import type { StepResult } from '../../engine/index.ts';

/** How often the engine's clock is advanced. Things that glide on screen ask for a faster beat while they move. */
export const CLOCK_TICK_MS = 50;

export function useGameClock({
  running,
  periodMs = CLOCK_TICK_MS,
  tick,
  onTick
}: {
  running: boolean;
  periodMs?: number;
  tick: (dtMs: number) => StepResult | null;
  onTick: (result: StepResult) => void;
}): void {
  const onTickRef = useRef(onTick);
  onTickRef.current = onTick;
  const lastRef = useRef<number | null>(null);

  useEffect(() => {
    if (!running) {
      lastRef.current = null;
      return;
    }
    lastRef.current ??= Date.now();
    const id = setInterval(() => {
      const now = Date.now();
      const dtMs = now - (lastRef.current ?? now);
      lastRef.current = now;
      if (dtMs <= 0) return;
      const result = tick(dtMs);
      if (result) onTickRef.current(result);
    }, periodMs);
    return () => clearInterval(id);
  }, [running, periodMs, tick]);
}
