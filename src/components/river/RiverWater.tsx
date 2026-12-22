import React, { useEffect, useRef, useState } from 'react';
import type { RiverCourse } from '../../logic/riverCourse.ts';
import {
  BANK_REACH, MAX_ROCKS, RIBBON_COLUMNS, RIVER_FRAGMENT_SHADER, RIVER_VERTEX_SHADER
} from './riverShader.ts';

export interface RiverRock {
  x: number;
  y: number;
  r: number;
}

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

/** World units per second in a stretch of average width. */
const BASE_PACE = 78;
const NO_ROCKS: readonly RiverRock[] = [];
const MAX_BUFFER = 4096;
const FLOATS_PER_VERTEX = 16;
/** How far upstream and downstream a lip's ragged shape is felt. Must exceed the largest offset in lipShape. */
const LIP_REACH = 44;

/** Drops are never ruler-straight: the edge bows upstream in the middle and is a little broken. */
const lipShape = (d: number, halfWidth: number, lipS: number) => {
  const v = Math.min(1, Math.abs(d) / halfWidth);
  return (v * v - 0.6) * halfWidth * 0.26 + Math.sin(d * 0.17 + lipS) * 2.6 + Math.sin(d * 0.39 + lipS * 2) * 1.5;
};

function buildRibbon({ samples }: RiverCourse) {
  const vertices = new Float32Array(samples.length * RIBBON_COLUMNS * FLOATS_PER_VERTEX);
  const faces = samples.filter((p) => p.onFall && p.fallen === 0);
  let o = 0;
  for (const p of samples) {
    // Distances with the drops closed up, so lip and landing move together
    const flatS = p.s - p.descent;
    const lips = faces
      .map((f) => ({ s: f.s - f.descent, near: 1 - Math.abs(flatS - f.s + f.descent) / LIP_REACH }))
      .filter((l) => l.near > 0);
    for (let c = 0; c < RIBBON_COLUMNS; c++) {
      const d = ((c / (RIBBON_COLUMNS - 1)) * 2 - 1) * (p.halfWidth + BANK_REACH);
      const along = lips.reduce((sum, l) => sum + (l.near * lipShape(d, p.halfWidth, l.s)) / lips.length, 0);
      vertices.set([
        p.x + p.nx * d + p.tx * along, p.y + p.ny * d + p.ty * along,
        d, p.halfWidth, p.drift, p.s,
        p.tx, p.ty, p.bend, p.rapid,
        p.onFall ? 1 : 0, p.fallen, p.fallHeight, p.descent,
        p.lip, p.plunge
      ], o);
      o += FLOATS_PER_VERTEX;
    }
  }
  const indices: number[] = [];
  for (let i = 0; i < samples.length - 1; i++) {
    for (let c = 0; c < RIBBON_COLUMNS - 1; c++) {
      const a = i * RIBBON_COLUMNS + c;
      const b = a + RIBBON_COLUMNS;
      indices.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  return { vertices, indices: new Uint32Array(indices) };
}

function createProgram(gl: WebGL2RenderingContext): WebGLProgram | null {
  const program = gl.createProgram();
  const parts: [number, string][] = [
    [gl.VERTEX_SHADER, RIVER_VERTEX_SHADER],
    [gl.FRAGMENT_SHADER, RIVER_FRAGMENT_SHADER]
  ];
  for (const [type, source] of parts) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) {
      console.error('River shader failed to compile:', gl.getShaderInfoLog(shader));
    }
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (gl.getProgramParameter(program, gl.LINK_STATUS)) return program;
  gl.deleteProgram(program);
  return null;
}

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

    const program = createProgram(gl);
    if (!program) {
      if (!gl.isContextLost()) setUnsupported(true);
      return removeListeners;
    }

    const { vertices, indices } = buildRibbon(course);
    const vao = gl.createVertexArray();
    const vertexBuffer = gl.createBuffer();
    const indexBuffer = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vertexBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
    let offset = 0;
    for (const [name, size] of [['aPos', 2], ['aFlow', 4], ['aShape', 4], ['aFall', 4], ['aNear', 2]] as const) {
      const location = gl.getAttribLocation(program, name);
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location, size, gl.FLOAT, false, FLOATS_PER_VERTEX * 4, offset * 4);
      offset += size;
    }

    gl.useProgram(program);
    const uniform = (name: string) => gl.getUniformLocation(program, name);
    const shownRocks = rocks.slice(0, MAX_ROCKS);
    gl.uniform2f(uniform('uWorld'), worldWidth, worldHeight);
    gl.uniform1f(uniform('uPace'), BASE_PACE);
    gl.uniform1f(uniform('uMeanHalf'), course.meanHalfWidth);
    gl.uniform1i(uniform('uRockCount'), shownRocks.length);
    if (shownRocks.length > 0) {
      gl.uniform3fv(uniform('uRocks'), shownRocks.flatMap((k) => [k.x, k.y, k.r]));
    }
    const uTime = uniform('uTime');
    gl.enable(gl.DEPTH_TEST);
    gl.viewport(0, 0, bufferWidth, bufferHeight);

    const draw = () => {
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniform1f(uTime, clockRef.current);
      gl.drawElements(gl.TRIANGLES, indices.length, gl.UNSIGNED_INT, 0);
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
      gl.deleteBuffer(vertexBuffer);
      gl.deleteBuffer(indexBuffer);
      gl.deleteVertexArray(vao);
      gl.deleteProgram(program);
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
