import React, { useEffect, useRef } from 'react';
import type { HomeVillageLayout } from '../../types/index.ts';

interface Point {
  x: number;
  y: number;
}

interface CubicSegment {
  p0: Point;
  p1: Point;
  p2: Point;
  p3: Point;
}

interface SampledPoint {
  x: number;
  y: number;
  tx: number; // unit tangent x (downstream)
  ty: number; // unit tangent y (downstream)
  nx: number; // unit normal x
  ny: number; // unit normal y
  t: number;  // normalized 0..1 along entire spline
}

interface RiverBoulder {
  t: number;
  offsetFrac: number; // -0.6..0.6 across half-width
  radius: number;
  seed: number;
}

const RIVER_BOULDERS: readonly RiverBoulder[] = [
  { t: 0.08, offsetFrac: -0.25, radius: 1.5, seed: 1.1 },
  { t: 0.16, offsetFrac: 0.32, radius: 1.3, seed: 2.4 },
  { t: 0.27, offsetFrac: -0.35, radius: 1.7, seed: 3.7 },
  { t: 0.36, offsetFrac: 0.22, radius: 1.2, seed: 4.5 },
  { t: 0.56, offsetFrac: -0.28, radius: 1.5, seed: 5.9 },
  { t: 0.65, offsetFrac: 0.30, radius: 1.6, seed: 6.3 },
  { t: 0.78, offsetFrac: -0.18, radius: 1.3, seed: 7.8 },
  { t: 0.89, offsetFrac: 0.26, radius: 1.4, seed: 8.2 }
];

function evalCubic(seg: CubicSegment, u: number): Point {
  const m = 1 - u;
  const m2 = m * m;
  const u2 = u * u;
  return {
    x: m2 * m * seg.p0.x + 3 * m2 * u * seg.p1.x + 3 * m * u2 * seg.p2.x + u2 * u * seg.p3.x,
    y: m2 * m * seg.p0.y + 3 * m2 * u * seg.p1.y + 3 * m * u2 * seg.p2.y + u2 * u * seg.p3.y
  };
}

function evalCubicTangent(seg: CubicSegment, u: number): Point {
  const m = 1 - u;
  const dx =
    3 * m * m * (seg.p1.x - seg.p0.x) +
    6 * m * u * (seg.p2.x - seg.p1.x) +
    3 * u * u * (seg.p3.x - seg.p2.x);
  const dy =
    3 * m * m * (seg.p1.y - seg.p0.y) +
    6 * m * u * (seg.p2.y - seg.p1.y) +
    3 * u * u * (seg.p3.y - seg.p2.y);
  const len = Math.hypot(dx, dy) || 1;
  return { x: dx / len, y: dy / len };
}

function buildRiverSpline(layout: HomeVillageLayout): CubicSegment[] {
  const vh = layout.screens * 100;
  const rY = layout.riverCenterS * 100;
  const rTopY = rY - 12;
  const marketTopY = layout.marketStartS * 100;
  const fieldsTopY = layout.fieldsStartS * 100;
  const nBendY = Math.max(38, layout.northScreens * 55);

  return [
    {
      p0: { x: 10, y: 22 },
      p1: { x: 9, y: nBendY * 0.6 },
      p2: { x: 12, y: nBendY },
      p3: { x: 18, y: rTopY - 8 }
    },
    {
      p0: { x: 18, y: rTopY - 8 },
      p1: { x: 26, y: rY + 2 },
      p2: { x: 40, y: rY },
      p3: { x: 50, y: rY }
    },
    {
      p0: { x: 50, y: rY },
      p1: { x: 64, y: rY },
      p2: { x: 78, y: rY - 4 },
      p3: { x: 88, y: rY + 10 }
    },
    {
      p0: { x: 88, y: rY + 10 },
      p1: { x: 92, y: marketTopY - 18 },
      p2: { x: 92, y: fieldsTopY - 12 },
      p3: { x: 93, y: vh }
    }
  ];
}

function sampleSpline(segments: CubicSegment[], samplesPerSeg = 26): SampledPoint[] {
  const total = segments.length * samplesPerSeg;
  const pts: SampledPoint[] = [];
  for (let sIdx = 0; sIdx < segments.length; sIdx++) {
    const seg = segments[sIdx];
    const startI = sIdx === 0 ? 0 : 1;
    for (let i = startI; i <= samplesPerSeg; i++) {
      const u = i / samplesPerSeg;
      const p = evalCubic(seg, u);
      const tan = evalCubicTangent(seg, u);
      const globalIdx = sIdx * samplesPerSeg + i;
      pts.push({
        x: p.x,
        y: p.y,
        tx: tan.x,
        ty: tan.y,
        nx: -tan.y,
        ny: tan.x,
        t: globalIdx / total
      });
    }
  }
  return pts;
}

function tracePolyline(ctx: CanvasRenderingContext2D, pts: Point[]) {
  if (pts.length === 0) return;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) {
    ctx.lineTo(pts[i].x, pts[i].y);
  }
}

export interface RiverGorgeCanvasProps {
  layout: HomeVillageLayout;
}

/**
 * Animated `<canvas>` rushing river gorge renderer:
 * - Steep dark-slate gorge walls & wet waterline bank shading
 * - Multi-depth cobalt/turquoise water channel with animated flow streamlines
 * - Warm-inked river boulders with whitewater foam collars & wake trails
 * - Bridge arch shadow + downstream whitewater eddies & NW cascade mist
 */
export const RiverGorgeCanvas: React.FC<RiverGorgeCanvasProps> = ({ layout }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || typeof window === 'undefined') return;
    let ctx: CanvasRenderingContext2D | null = null;
    try {
      ctx = canvas.getContext('2d');
    } catch {
      return;
    }
    if (!ctx) return;

    const vh = layout.screens * 100;
    const spline = buildRiverSpline(layout);
    const samples = sampleSpline(spline, 28);
    const bridgeSampleIdx = samples.reduce(
      (best, p, idx) => (Math.abs(p.x - 50) < Math.abs(samples[best].x - 50) ? idx : best),
      0
    );

    const prefersReducedMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let lastDrawMs = 0;

    const syncSize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.max(320, Math.round((rect.width || 640) * dpr));
      const targetH = Math.max(480, Math.round((rect.height || 1600) * dpr));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
    };

    syncSize();
    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => syncSize())
        : null;
    resizeObserver?.observe(canvas);

    const drawFrame = (nowMs: number) => {
      if (!ctx) return;
      const w = canvas.width;
      const h = canvas.height;
      if (w === 0 || h === 0) return;

      const timeSec = nowMs * 0.001;
      const sx = w / 100;
      const sy = h / vh;
      const avgScale = (sx + sy) * 0.5;

      ctx.clearRect(0, 0, w, h);

      // Compute river half-width at each sample (narrower steep gorge near bridge, slightly wider pool/estuary)
      const toScreen = (p: SampledPoint): Point => ({ x: p.x * sx, y: p.y * sy });
      const centerPts = samples.map(toScreen);

      const halfWidthAt = (p: SampledPoint): number => {
        const gorgePinch = Math.exp(-Math.pow((p.x - 50) / 18, 2)) * 0.85;
        const base = 5.4 - gorgePinch + p.t * 1.4;
        const ripple = Math.sin(p.t * 28) * 0.25;
        return (base + ripple) * sx;
      };

      // 1. Steep Rocky Gorge Outer Rim & Wet Dark-Stone Banks
      tracePolyline(ctx, centerPts);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = '#1c1917';
      ctx.lineWidth = 17.5 * sx;
      ctx.stroke();

      tracePolyline(ctx, centerPts);
      ctx.strokeStyle = '#44403c';
      ctx.lineWidth = 15.6 * sx;
      ctx.stroke();

      // Mossy upper cliff lip
      tracePolyline(ctx, centerPts);
      ctx.strokeStyle = '#57534e';
      ctx.lineWidth = 13.6 * sx;
      ctx.stroke();

      // Wet dark-slate waterline shadow just above the water surface
      tracePolyline(ctx, centerPts);
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 11.8 * sx;
      ctx.stroke();

      // 2. Water Body (Shallower Turquoise Edges -> Deep Emerald-Cobalt Trough)
      const waterGrad = ctx.createLinearGradient(0, 18 * sy, w, vh * sy);
      waterGrad.addColorStop(0, '#38bdf8');
      waterGrad.addColorStop(0.28, '#0284c7');
      waterGrad.addColorStop(0.62, '#0369a1');
      waterGrad.addColorStop(1, '#0e7490');

      tracePolyline(ctx, centerPts);
      ctx.strokeStyle = waterGrad;
      ctx.lineWidth = 10.6 * sx;
      ctx.stroke();

      // Deep central current trough
      tracePolyline(ctx, centerPts);
      ctx.strokeStyle = 'rgba(12, 74, 110, 0.52)';
      ctx.lineWidth = 5.4 * sx;
      ctx.stroke();

      // 3. Animated Downstream Current Streamlines (Multi-Lane Ribbons)
      const laneOffsets = [-0.55, -0.22, 0.14, 0.48];
      for (let l = 0; l < laneOffsets.length; l++) {
        const laneFrac = laneOffsets[l];
        const lanePts: Point[] = samples.map((p) => {
          const hw = halfWidthAt(p);
          const wobble = Math.sin(p.t * 22 - timeSec * 3.4 + l * 1.7) * 0.45 * sx;
          const off = laneFrac * hw + wobble;
          return {
            x: p.x * sx + p.nx * off,
            y: p.y * sy + p.ny * off
          };
        });

        tracePolyline(ctx, lanePts);
        ctx.save();
        ctx.strokeStyle = l % 2 === 0 ? 'rgba(186, 230, 253, 0.48)' : 'rgba(224, 242, 254, 0.34)';
        ctx.lineWidth = (l % 2 === 0 ? 0.55 : 0.38) * sx;
        ctx.setLineDash([7 * avgScale, 11 * avgScale]);
        ctx.lineDashOffset = -timeSec * (18 + l * 4) * avgScale;
        ctx.stroke();
        ctx.restore();
      }

      // 4. Bridge Arch Shadow & Downstream Whitewater Churn
      const bp = samples[bridgeSampleIdx];
      if (bp) {
        const bx = bp.x * sx;
        const by = bp.y * sy;
        ctx.save();
        ctx.translate(bx, by);
        ctx.fillStyle = 'rgba(2, 6, 23, 0.42)';
        ctx.beginPath();
        ctx.ellipse(0, 0.6 * sy, 7.2 * sx, 4.4 * sy, 0, 0, Math.PI * 2);
        ctx.fill();

        // Frothy downstream eddies emerging from the bridge arch
        const pulse = 0.5 + 0.5 * Math.sin(timeSec * 4.2);
        ctx.strokeStyle = `rgba(224, 242, 254, ${0.42 + pulse * 0.25})`;
        ctx.lineWidth = 0.65 * sx;
        ctx.beginPath();
        ctx.arc(5.4 * sx, 1.4 * sy, (2.2 + pulse * 0.8) * sx, -0.7, 1.1);
        ctx.stroke();
        ctx.restore();
      }

      // 5. Protruding River Boulders + Whitewater Foam Collars & Wake Trails
      for (const b of RIVER_BOULDERS) {
        const idx = Math.min(samples.length - 1, Math.max(0, Math.round(b.t * (samples.length - 1))));
        const sp = samples[idx];
        const hw = halfWidthAt(sp);
        const rx = sp.x * sx + sp.nx * (b.offsetFrac * hw);
        const ry = sp.y * sy + sp.ny * (b.offsetFrac * hw);
        const rad = b.radius * sx;
        const foamPulse = 0.5 + 0.5 * Math.sin(timeSec * 4.5 + b.seed);

        // Downstream V-wake
        ctx.save();
        ctx.strokeStyle = `rgba(224, 242, 254, ${0.38 + foamPulse * 0.22})`;
        ctx.lineWidth = 0.45 * sx;
        ctx.beginPath();
        ctx.moveTo(rx + sp.nx * rad * 0.7, ry + sp.ny * rad * 0.7);
        ctx.lineTo(
          rx + sp.tx * rad * 3.8 + sp.nx * rad * 1.4,
          ry + sp.ty * rad * 3.8 + sp.ny * rad * 1.4
        );
        ctx.moveTo(rx - sp.nx * rad * 0.7, ry - sp.ny * rad * 0.7);
        ctx.lineTo(
          rx + sp.tx * rad * 3.8 - sp.nx * rad * 1.4,
          ry + sp.ty * rad * 3.8 - sp.ny * rad * 1.4
        );
        ctx.stroke();

        // Upstream foam collar
        ctx.strokeStyle = 'rgba(240, 249, 255, 0.78)';
        ctx.lineWidth = 0.55 * sx;
        ctx.beginPath();
        ctx.arc(rx - sp.tx * rad * 0.2, ry - sp.ty * rad * 0.2, rad * (1.12 + foamPulse * 0.14), 0, Math.PI * 2);
        ctx.stroke();

        // Inked boulder body
        ctx.fillStyle = '#57534e';
        ctx.strokeStyle = '#1c1917';
        ctx.lineWidth = 0.45 * sx;
        ctx.beginPath();
        ctx.ellipse(rx, ry, rad, rad * 0.78, b.seed, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Top highlight on boulder
        ctx.fillStyle = '#a8a29e';
        ctx.beginPath();
        ctx.ellipse(rx - rad * 0.22, ry - rad * 0.2, rad * 0.42, rad * 0.26, b.seed, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 6. NW Mountain Cascade Plunge Mist & Foam
      const mistPulse = 0.5 + 0.5 * Math.sin(timeSec * 3.2);
      const nwX = 10 * sx;
      const nwY = 23.5 * sy;
      const mistGrad = ctx.createRadialGradient(nwX, nwY, 0.5 * sx, nwX, nwY, (6.5 + mistPulse * 1.5) * sx);
      mistGrad.addColorStop(0, 'rgba(240, 249, 255, 0.85)');
      mistGrad.addColorStop(0.55, 'rgba(186, 230, 253, 0.45)');
      mistGrad.addColorStop(1, 'rgba(186, 230, 253, 0)');
      ctx.fillStyle = mistGrad;
      ctx.beginPath();
      ctx.arc(nwX, nwY, (7.5 + mistPulse * 1.5) * sx, 0, Math.PI * 2);
      ctx.fill();
    };

    drawFrame(performance.now());
    if (prefersReducedMotion) {
      return () => {
        resizeObserver?.disconnect();
      };
    }

    const tick = (nowMs: number) => {
      if (nowMs - lastDrawMs >= 32) {
        lastDrawMs = nowMs;
        drawFrame(nowMs);
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      resizeObserver?.disconnect();
    };
  }, [layout]);

  return (
    <canvas
      ref={canvasRef}
      data-testid="river-gorge-canvas"
      className="absolute inset-0 w-full h-full pointer-events-none z-0"
      aria-hidden="true"
    />
  );
};
