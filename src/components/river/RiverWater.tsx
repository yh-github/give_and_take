import React, { useEffect, useRef, useState } from 'react';
import type { RiverCourse } from '../../logic/riverCourse.ts';
import { createNoiseTexture } from './noiseTexture.ts';
import { createRiverRenderer, type ClipTransform, type RiverRock } from './riverRenderer.ts';

export type { RiverRock } from './riverRenderer.ts';

export interface RiverWaterProps {
  course: RiverCourse;
  worldWidth: number;
  worldHeight: number;
  /** Rocks standing in the water. The river only parts around them; the caller draws the rocks. */
  rocks?: readonly RiverRock[];
  /** 1 = natural pace, 0 = frozen. */
  speed?: number;
  /** Screen pixels per world unit, so the water stays crisp when the world is zoomed. */
  resolution?: number;
}

const NO_ROCKS: readonly RiverRock[] = [];
const MAX_BUFFER = 4096;

/** Still water for browsers without WebGL2: the right shape and colours, no motion. */
const StillRiver: React.FC<RiverWaterProps> = ({ course, worldWidth, worldHeight }) => {
  const outline = (extra: number) =>
    [
      ...course.samples.map((p) => [p, -1] as const),
      ...[...course.samples].reverse().map((p) => [p, 1] as const)
    ]
      .map(([p, side]) => {
        const d = side * (p.halfWidth + extra);
        return `${(p.x + p.nx * d).toFixed(1)},${(p.y + p.ny * d).toFixed(1)}`;
      })
      .join(' ');
  return (
    <svg
      data-testid="river-water-still"
      viewBox={`0 0 ${worldWidth} ${worldHeight}`}
      className="absolute inset-0 w-full h-full pointer-events-none"
      aria-hidden="true"
    >
      <polygon points={outline(14)} fill="#44403c" />
      <polygon points={outline(0)} fill="#40a8b5" />
      <polygon points={outline(-14)} fill="#2482a1" />
    </svg>
  );
};

/** Animated river. Draws any {@link RiverCourse}: water, foam and rocky banks. */
export const RiverWater: React.FC<RiverWaterProps> = (props) => {
  const { course, worldWidth, worldHeight, rocks = NO_ROCKS, speed = 1, resolution = 1 } = props;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [unsupported, setUnsupported] = useState(false);
  /** Bumped when the browser hands back a lost GPU context, to rebuild everything on it. */
  const [contextGeneration, setContextGeneration] = useState(0);
  const speedRef = useRef(speed);
  const clockRef = useRef(0);

  useEffect(() => {
    speedRef.current = speed;
  }, [speed]);

  const scale = Math.min(resolution, MAX_BUFFER / worldWidth, MAX_BUFFER / worldHeight);
  const bufferWidth = Math.round(worldWidth * scale);
  const bufferHeight = Math.round(worldHeight * scale);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false });
    if (!gl) {
      setUnsupported(true);
      return;
    }

    let rafId = 0;
    const onLost = (e: Event) => {
      e.preventDefault(); // without this the browser never restores it
      window.cancelAnimationFrame(rafId);
    };
    const onRestored = () => setContextGeneration((n) => n + 1);
    canvas.addEventListener('webglcontextlost', onLost);
    canvas.addEventListener('webglcontextrestored', onRestored);
    const removeListeners = () => {
      canvas.removeEventListener('webglcontextlost', onLost);
      canvas.removeEventListener('webglcontextrestored', onRestored);
    };

    const noise = createNoiseTexture(gl);
    const river = createRiverRenderer(gl, course, noise, { rocks });
    if (!river) {
      noise.dispose();
      if (!gl.isContextLost()) setUnsupported(true);
      return removeListeners;
    }
    const wholeWorld: ClipTransform = [2 / worldWidth, -2 / worldHeight, -1, 1];
    gl.enable(gl.DEPTH_TEST);
    gl.viewport(0, 0, bufferWidth, bufferHeight);

    const draw = () => {
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      river.draw(wholeWorld, clockRef.current);
    };

    const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let last = 0;
    const tick = (now: number) => {
      // Capped so the river does not leap after the tab was in the background
      if (last) clockRef.current += Math.min(0.1, (now - last) / 1000) * speedRef.current;
      last = now;
      draw();
      rafId = window.requestAnimationFrame(tick);
    };
    draw();
    if (!calm) rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      removeListeners();
      river.dispose();
      noise.dispose();
    };
  }, [course, rocks, worldWidth, worldHeight, bufferWidth, bufferHeight, contextGeneration]);

  if (unsupported) return <StillRiver {...props} />;
  return (
    <canvas
      ref={canvasRef}
      width={bufferWidth}
      height={bufferHeight}
      data-testid="river-water"
      className="absolute inset-0 w-full h-full pointer-events-none"
      aria-hidden="true"
    />
  );
};
