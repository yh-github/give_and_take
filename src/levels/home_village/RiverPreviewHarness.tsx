import React, { useEffect, useRef, useState } from 'react';

interface Point {
  x: number;
  y: number;
}

interface CubicSeg {
  p0: Point;
  p1: Point;
  p2: Point;
  p3: Point;
}

interface Sample {
  x: number;
  y: number;
  tx: number;
  ty: number;
  nx: number;
  ny: number;
  t: number;
}

const WORLD_W = 1600;
const WORLD_H = 1200;

// River flows NW (Mountain Cascade) -> SE (under Troll Bridge) -> E/SE (past Raft Dock toward Eastern Rapids)
const RIVER_SPLINE: readonly CubicSeg[] = [
  { p0: { x: 250, y: 150 }, p1: { x: 310, y: 270 }, p2: { x: 430, y: 310 }, p3: { x: 560, y: 390 } },
  { p0: { x: 560, y: 390 }, p1: { x: 680, y: 465 }, p2: { x: 770, y: 515 }, p3: { x: 870, y: 575 } },
  { p0: { x: 870, y: 575 }, p1: { x: 1010, y: 655 }, p2: { x: 1180, y: 675 }, p3: { x: 1330, y: 720 } },
  { p0: { x: 1330, y: 720 }, p1: { x: 1450, y: 755 }, p2: { x: 1545, y: 805 }, p3: { x: 1640, y: 865 } }
];

const GORGE_BOULDERS = [
  { t: 0.14, offsetFrac: -0.28, r: 16, seed: 1.2 },
  { t: 0.24, offsetFrac: 0.34, r: 13, seed: 2.7 },
  { t: 0.35, offsetFrac: -0.22, r: 14, seed: 4.1 },
  { t: 0.56, offsetFrac: 0.26, r: 15, seed: 5.5 },
  { t: 0.72, offsetFrac: -0.30, r: 17, seed: 6.9 },
  { t: 0.87, offsetFrac: 0.22, r: 14, seed: 8.3 }
] as const;

function evalCubic(seg: CubicSeg, u: number): Point {
  const m = 1 - u;
  const m2 = m * m;
  const u2 = u * u;
  return {
    x: m2 * m * seg.p0.x + 3 * m2 * u * seg.p1.x + 3 * m * u2 * seg.p2.x + u2 * u * seg.p3.x,
    y: m2 * m * seg.p0.y + 3 * m2 * u * seg.p1.y + 3 * m * u2 * seg.p2.y + u2 * u * seg.p3.y
  };
}

function evalTangent(seg: CubicSeg, u: number): Point {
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

function sampleSpline(): Sample[] {
  const perSeg = 32;
  const total = RIVER_SPLINE.length * perSeg;
  const out: Sample[] = [];
  RIVER_SPLINE.forEach((seg, sIdx) => {
    const start = sIdx === 0 ? 0 : 1;
    for (let i = start; i <= perSeg; i++) {
      const u = i / perSeg;
      const p = evalCubic(seg, u);
      const tan = evalTangent(seg, u);
      out.push({
        x: p.x,
        y: p.y,
        tx: tan.x,
        ty: tan.y,
        nx: -tan.y,
        ny: tan.x,
        t: (sIdx * perSeg + i) / total
      });
    }
  });
  return out;
}

function tracePts(ctx: CanvasRenderingContext2D, pts: Point[]) {
  if (pts.length === 0) return;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
}

const RiverIslandCanvas: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || typeof window === 'undefined') return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const samples = sampleSpline();
    const bridgeIdx = samples.reduce(
      (best, p, idx) => (Math.hypot(p.x - 865, p.y - 570) < Math.hypot(samples[best].x - 865, samples[best].y - 570) ? idx : best),
      0
    );

    const halfWidthAt = (p: Sample) => {
      // Narrow steep gorge under bridge (t ~ 0.5), slightly wider at upper plunge & dock eddy (t ~ 0.68)
      const bridgePinch = Math.exp(-Math.pow((p.t - 0.5) / 0.14, 2)) * 12;
      const dockEddy = Math.exp(-Math.pow((p.t - 0.72) / 0.1, 2)) * 14;
      const canyonNarrow = p.t > 0.8 ? (p.t - 0.8) * 35 : 0;
      return 52 - bridgePinch + dockEddy - canyonNarrow + Math.sin(p.t * 24) * 3;
    };

    let rafId = 0;
    let lastMs = 0;

    const draw = (nowMs: number) => {
      const tSec = nowMs * 0.001;
      ctx.clearRect(0, 0, WORLD_W, WORLD_H);

      // 1. SW Trading Harbor Cove Water (Bottom-Left)
      ctx.save();
      const harborGrad = ctx.createRadialGradient(130, 1100, 30, 180, 1080, 360);
      harborGrad.addColorStop(0, '#0c4a6e');
      harborGrad.addColorStop(0.55, '#0369a1');
      harborGrad.addColorStop(0.85, '#0ea5e9');
      harborGrad.addColorStop(1, '#fde68a');
      ctx.fillStyle = harborGrad;
      ctx.beginPath();
      ctx.moveTo(0, 820);
      ctx.quadraticCurveTo(180, 860, 290, 960);
      ctx.quadraticCurveTo(360, 1050, 420, 1200);
      ctx.lineTo(0, 1200);
      ctx.closePath();
      ctx.fill();

      // Harbor surf foam rings around outer reef sea-stacks
      const reefRocks = [
        { x: 65, y: 1125, r: 22 },
        { x: 145, y: 1150, r: 18 },
        { x: 245, y: 1165, r: 20 }
      ];
      const surfPulse = 0.5 + 0.5 * Math.sin(tSec * 2.4);
      for (const rk of reefRocks) {
        ctx.strokeStyle = `rgba(224, 242, 254, ${0.4 + surfPulse * 0.3})`;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(rk.x, rk.y, rk.r + 6 + surfPulse * 6, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = '#44403c';
        ctx.strokeStyle = '#1c1917';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(rk.x, rk.y, rk.r, rk.r * 0.72, 0.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();

      // 2. Steep-Banked NW -> SE River Gorge
      const centerPts = samples.map((p) => ({ x: p.x, y: p.y }));
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Outer cliff rim shadow & dark stone walls
      tracePts(ctx, centerPts);
      ctx.strokeStyle = '#1c1917';
      ctx.lineWidth = 148;
      ctx.stroke();

      tracePts(ctx, centerPts);
      ctx.strokeStyle = '#44403c';
      ctx.lineWidth = 132;
      ctx.stroke();

      tracePts(ctx, centerPts);
      ctx.strokeStyle = '#57534e';
      ctx.lineWidth = 114;
      ctx.stroke();

      // Wet dark-slate waterline shadow
      tracePts(ctx, centerPts);
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 96;
      ctx.stroke();

      // Water channel
      const waterGrad = ctx.createLinearGradient(250, 150, 1600, 865);
      waterGrad.addColorStop(0, '#38bdf8');
      waterGrad.addColorStop(0.32, '#0284c7');
      waterGrad.addColorStop(0.68, '#0369a1');
      waterGrad.addColorStop(1, '#0284c7');
      tracePts(ctx, centerPts);
      ctx.strokeStyle = waterGrad;
      ctx.lineWidth = 86;
      ctx.stroke();

      // Deep central trough
      tracePts(ctx, centerPts);
      ctx.strokeStyle = 'rgba(12, 74, 110, 0.56)';
      ctx.lineWidth = 44;
      ctx.stroke();

      // Animated current streamlines
      const lanes = [-0.55, -0.22, 0.12, 0.48];
      lanes.forEach((frac, lIdx) => {
        const pts = samples.map((p) => {
          const hw = halfWidthAt(p);
          const wobble = Math.sin(p.t * 20 - tSec * 3.6 + lIdx * 1.6) * 4;
          const off = frac * hw + wobble;
          return { x: p.x + p.nx * off, y: p.y + p.ny * off };
        });
        tracePts(ctx, pts);
        ctx.save();
        ctx.strokeStyle = lIdx % 2 === 0 ? 'rgba(186, 230, 253, 0.55)' : 'rgba(224, 242, 254, 0.36)';
        ctx.lineWidth = lIdx % 2 === 0 ? 4.5 : 3;
        ctx.setLineDash([42, 68]);
        ctx.lineDashOffset = -tSec * (115 + lIdx * 24);
        ctx.stroke();
        ctx.restore();
      });

      // Bridge arch shadow & downstream churn
      const bp = samples[bridgeIdx];
      if (bp) {
        ctx.save();
        ctx.translate(bp.x, bp.y);
        ctx.rotate(Math.atan2(bp.ty, bp.tx));
        ctx.fillStyle = 'rgba(2, 6, 23, 0.45)';
        ctx.beginPath();
        ctx.ellipse(0, 0, 56, 38, 0, 0, Math.PI * 2);
        ctx.fill();

        const churn = 0.5 + 0.5 * Math.sin(tSec * 4.5);
        ctx.strokeStyle = `rgba(224, 242, 254, ${0.45 + churn * 0.25})`;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(46, 0, 18 + churn * 6, -0.8, 0.8);
        ctx.stroke();
        ctx.restore();
      }

      // River boulders + foam collars & V-wakes
      for (const b of GORGE_BOULDERS) {
        const idx = Math.min(samples.length - 1, Math.max(0, Math.round(b.t * (samples.length - 1))));
        const sp = samples[idx];
        const hw = halfWidthAt(sp);
        const rx = sp.x + sp.nx * (b.offsetFrac * hw);
        const ry = sp.y + sp.ny * (b.offsetFrac * hw);
        const pulse = 0.5 + 0.5 * Math.sin(tSec * 4.4 + b.seed);

        // V-wake
        ctx.strokeStyle = `rgba(224, 242, 254, ${0.4 + pulse * 0.22})`;
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(rx + sp.nx * b.r * 0.7, ry + sp.ny * b.r * 0.7);
        ctx.lineTo(rx + sp.tx * b.r * 3.4 + sp.nx * b.r * 1.4, ry + sp.ty * b.r * 3.4 + sp.ny * b.r * 1.4);
        ctx.moveTo(rx - sp.nx * b.r * 0.7, ry - sp.ny * b.r * 0.7);
        ctx.lineTo(rx + sp.tx * b.r * 3.4 - sp.nx * b.r * 1.4, ry + sp.ty * b.r * 3.4 - sp.ny * b.r * 1.4);
        ctx.stroke();

        // Foam collar
        ctx.strokeStyle = 'rgba(240, 249, 255, 0.82)';
        ctx.lineWidth = 3.8;
        ctx.beginPath();
        ctx.arc(rx - sp.tx * 2, ry - sp.ty * 2, b.r * (1.14 + pulse * 0.14), 0, Math.PI * 2);
        ctx.stroke();

        // Boulder
        ctx.fillStyle = '#57534e';
        ctx.strokeStyle = '#1c1917';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.ellipse(rx, ry, b.r, b.r * 0.78, b.seed, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#a8a29e';
        ctx.beginPath();
        ctx.ellipse(rx - b.r * 0.24, ry - b.r * 0.2, b.r * 0.42, b.r * 0.25, b.seed, 0, Math.PI * 2);
        ctx.fill();
      }

      // NW Highland Cascade (Small Waterfall #1) plunge mist & streaks
      const mist = 0.5 + 0.5 * Math.sin(tSec * 3.4);
      const cascX = 248;
      const cascY = 148;
      const mistGrad = ctx.createRadialGradient(cascX, cascY, 8, cascX, cascY, 68 + mist * 14);
      mistGrad.addColorStop(0, 'rgba(240, 249, 255, 0.92)');
      mistGrad.addColorStop(0.5, 'rgba(186, 230, 253, 0.48)');
      mistGrad.addColorStop(1, 'rgba(186, 230, 253, 0)');
      ctx.fillStyle = mistGrad;
      ctx.beginPath();
      ctx.arc(cascX, cascY, 78 + mist * 14, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    };

    draw(performance.now());
    const tick = (nowMs: number) => {
      if (nowMs - lastMs >= 32) {
        lastMs = nowMs;
        draw(nowMs);
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  return <canvas ref={canvasRef} width={WORLD_W} height={WORLD_H} className="absolute inset-0 w-full h-full pointer-events-none" />;
};

export const RiverPreviewHarness: React.FC = () => {
  const [zoom, setZoom] = useState(0.68);
  const [pan, setPan] = useState<Point>({ x: 0, y: 0 });
  const [showLabels, setShowLabels] = useState(true);
  const [trimmedMode, setTrimmedMode] = useState(false);
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);

  const focusPreset = (targetZoom: number, worldX: number, worldY: number) => {
    setZoom(targetZoom);
    setPan({
      x: (WORLD_W / 2 - worldX) * targetZoom,
      y: (WORLD_H / 2 - worldY) * targetZoom
    });
  };

  return (
    <div
      data-testid="river-preview-harness"
      className="relative w-screen h-[100dvh] overflow-hidden bg-slate-950 select-none text-stone-100 font-sans"
      onPointerDown={(e) => {
        if ((e.target as HTMLElement).closest('button')) return;
        dragRef.current = { startX: e.clientX, startY: e.clientY, origX: pan.x, origY: pan.y };
      }}
      onPointerMove={(e) => {
        if (!dragRef.current) return;
        setPan({
          x: dragRef.current.origX + (e.clientX - dragRef.current.startX),
          y: dragRef.current.origY + (e.clientY - dragRef.current.startY)
        });
      }}
      onPointerUp={() => {
        dragRef.current = null;
      }}
      onWheel={(e) => {
        e.preventDefault();
        setZoom((z) => Math.max(0.35, Math.min(1.6, Number((z - e.deltaY * 0.0008).toFixed(2)))));
      }}
    >
      {/* Interactive 2D World Stage */}
      <div className="w-full h-full flex items-center justify-center cursor-grab active:cursor-grabbing">
        <div
          className="relative shadow-2xl border-2 border-stone-700/80 overflow-hidden rounded-xl"
          style={{
            width: `${WORLD_W}px`,
            height: `${WORLD_H}px`,
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            transformOrigin: 'center center'
          }}
        >
          {/* Base Island Terrain & Terraced Elevation SVG */}
          <svg viewBox={`0 0 ${WORLD_W} ${WORLD_H}`} className="absolute inset-0 w-full h-full pointer-events-none">
            <defs>
              <linearGradient id="pv-north-woods" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#1e3a2a" />
                <stop offset="100%" stopColor="#2f5222" />
              </linearGradient>
              <linearGradient id="pv-village-hill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#4d7c0f" />
                <stop offset="55%" stopColor="#65a30d" />
                <stop offset="100%" stopColor="#84cc16" />
              </linearGradient>
              <linearGradient id="pv-cliff" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#475569" />
                <stop offset="100%" stopColor="#1e293b" />
              </linearGradient>
            </defs>

            {/* South Village Hills & Terraces */}
            <rect width={WORLD_W} height={WORLD_H} fill="url(#pv-village-hill)" />

            {/* North Woods Plateau (NE of NW->SE Gorge) */}
            <path d="M 220 0 L 1600 0 L 1600 840 Q 1240 680 870 575 Q 520 370 250 150 Z" fill="url(#pv-north-woods)" />

            {/* SW Sandy Harbor Shore */}
            <path d="M 0 790 Q 210 830 330 945 Q 410 1050 470 1200 L 0 1200 Z" fill="#fde68a" opacity="0.88" />

            {/* NW Mountain Crags & Cascade Cliff */}
            <polygon points="-20,260 180,10 380,220" fill="url(#pv-cliff)" stroke="#0f172a" strokeWidth="4" />
            <polygon points="110,98 180,10 250,98 205,112 180,92 150,112" fill="#f1f5f9" />
            <polygon points="240,210 420,25 600,190" fill="#334155" stroke="#0f172a" strokeWidth="4" />
            <polygon points="370,86 420,25 470,86 440,96 420,80 398,96" fill="#e2e8f0" />
            {/* Small Waterfall #1 chute */}
            <path d="M 220 95 L 258 148 L 235 154 L 198 102 Z" fill="#7dd3fc" opacity="0.85" />

            {/* Market Plaza Cobblestone Terrace (First Hill) */}
            <ellipse cx="700" cy="840" rx="235" ry="135" fill="#d6d3d1" opacity="0.58" />
            <ellipse cx="700" cy="840" rx="185" ry="102" fill="#e7e5e4" opacity="0.45" />

            {/* Uphill Switchback Trail (Market -> Troll Bridge) & Harbor/Orchard Trails */}
            <g fill="none" stroke="#b45309" strokeWidth="22" strokeLinecap="round" opacity="0.42">
              <path d="M 330 955 Q 470 920 620 875" />
              <path d="M 730 820 Q 940 865 1120 955" />
              <path d="M 710 770 Q 650 690 775 635 Q 830 605 865 570" />
              <path d="M 865 570 Q 945 480 1050 420 Q 1240 430 1320 670" />
            </g>

            {/* Wooden Fishing Pier on South Bank near Bridge */}
            <rect x="655" y="505" width="44" height="24" rx="4" fill="#78350f" stroke="#451a03" strokeWidth="3" />

            {/* Raft Dock Slipway on NE Bank downstream of Bridge */}
            <rect x="1150" y="615" width="66" height="44" rx="5" fill="#78350f" stroke="#451a03" strokeWidth="3" />

            {/* SW Cargo Jetty */}
            <rect x="130" y="965" width="120" height="32" rx="4" transform="rotate(28 190 980)" fill="#78350f" stroke="#451a03" strokeWidth="3" />
          </svg>

          {/* Animated Canvas River & Harbor Water */}
          <RiverIslandCanvas />

          {/* 2.5D Hand-Painted Sprites */}
          <img
            src="./sprites/unused/bridge_troll_guarding.png"
            alt="Troll Bridge"
            className="absolute w-[180px] h-[180px] object-contain pointer-events-none drop-shadow-2xl"
            style={{ left: '775px', top: '475px' }}
            draggable={false}
          />
          <img
            src="./sprites/market_stall_red.png"
            alt="Market Stall"
            className="absolute w-[110px] h-[110px] object-contain pointer-events-none drop-shadow-lg"
            style={{ left: '615px', top: '755px' }}
            draggable={false}
          />
          <img
            src="./sprites/market_cart_blue.png"
            alt="Market Cart"
            className="absolute w-[105px] h-[105px] object-contain pointer-events-none drop-shadow-lg"
            style={{ left: '755px', top: '775px' }}
            draggable={false}
          />
          <img
            src="./sprites/hero_cottage.png"
            alt="Village Cottage"
            className="absolute w-[120px] h-[120px] object-contain pointer-events-none drop-shadow-xl"
            style={{ left: '515px', top: '815px' }}
            draggable={false}
          />
          <img
            src="./sprites/apple_tree.png"
            alt="Orchard Tree"
            className="absolute w-[105px] h-[105px] object-contain pointer-events-none drop-shadow-lg"
            style={{ left: '1080px', top: '910px' }}
            draggable={false}
          />
          <img
            src="./sprites/apple_tree.png"
            alt="Orchard Tree 2"
            className="absolute w-[95px] h-[95px] object-contain pointer-events-none drop-shadow-lg"
            style={{ left: '1210px', top: '955px' }}
            draggable={false}
          />

          {/* Hero's Trusty Tent on Town Outskirts */}
          <div
            className="absolute flex flex-col items-center pointer-events-none"
            style={{ left: '420px', top: '885px' }}
          >
            <div className="text-5xl drop-shadow-lg">⛺</div>
          </div>

          {/* 1-2 Star Trimmed Mode Blockers */}
          {trimmedMode && (
            <>
              <div
                className="absolute px-3 py-1.5 rounded-xl bg-amber-950/90 border-2 border-amber-500 text-amber-100 text-sm font-bold shadow-lg"
                style={{ left: '370px', top: '925px' }}
              >
                🪨 Rockslide (1–2★ Harbor Spur Blocked)
              </div>
              <div
                className="absolute px-3 py-1.5 rounded-xl bg-amber-950/90 border-2 border-amber-500 text-amber-100 text-sm font-bold shadow-lg"
                style={{ left: '1120px', top: '260px' }}
              >
                🌲 Fallen Pine (1–2★ Outer Woods Blocked)
              </div>
            </>
          )}

          {/* World Bible Topography Labels */}
          {showLabels && (
            <div className="absolute inset-0 pointer-events-none text-xs font-bold">
              <div className="absolute left-[110px] top-[195px] px-2.5 py-1 rounded-lg bg-slate-900/85 border border-sky-400/60">
                🏔️ Small Waterfall #1 (NW Cascade)
              </div>
              <div className="absolute left-[960px] top-[230px] px-2.5 py-1 rounded-lg bg-emerald-950/85 border border-emerald-400/60">
                🌲 North Woods Plateau (Zone 2 · ~200m)
              </div>
              <div className="absolute left-[610px] top-[450px] px-2.5 py-1 rounded-lg bg-stone-900/85 border border-amber-400/60">
                🎣 Fishing Ledge · Gorge (~170m)
              </div>
              <div className="absolute left-[1125px] top-[565px] px-2.5 py-1 rounded-lg bg-amber-950/85 border border-amber-400/60">
                🪵 Raft Dock → Rapids & Big Falls
              </div>
              <div className="absolute left-[645px] top-[905px] px-2.5 py-1 rounded-lg bg-stone-900/85 border border-stone-400/60">
                🏘️ Market Terrace (~90m)
              </div>
              <div className="absolute left-[385px] top-[955px] px-2.5 py-1 rounded-lg bg-emerald-950/85 border border-emerald-400/60">
                ⛺ Trusty Tent
              </div>
              <div className="absolute left-[95px] top-[920px] px-2.5 py-1 rounded-lg bg-cyan-950/85 border border-cyan-400/60">
                ⚓ SW Trading Harbor (0m · Outer Reefs)
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Floating HUD Controls */}
      <div className="absolute top-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        <div className="pointer-events-auto flex items-center gap-2 px-3 py-2 rounded-xl bg-stone-900/90 border border-stone-700 shadow-lg">
          <span className="font-bold text-amber-300 text-sm">River Island 2D Preview</span>
          <a
            href="?"
            className="px-2.5 py-1 rounded-lg bg-stone-800 hover:bg-stone-700 text-xs font-semibold text-stone-200 border border-stone-600"
          >
            ← Back to Game
          </a>
        </div>

        <div className="pointer-events-auto flex flex-wrap items-center gap-1.5 px-3 py-2 rounded-xl bg-stone-900/90 border border-stone-700 shadow-lg text-xs">
          <button
            type="button"
            onClick={() => focusPreset(0.68, WORLD_W / 2, WORLD_H / 2)}
            className="px-2.5 py-1 rounded bg-stone-800 hover:bg-stone-700 cursor-pointer"
          >
            Fit Island
          </button>
          <button
            type="button"
            onClick={() => focusPreset(1.15, 865, 560)}
            className="px-2.5 py-1 rounded bg-sky-900 hover:bg-sky-800 cursor-pointer"
          >
            Focus Bridge
          </button>
          <button
            type="button"
            onClick={() => focusPreset(1.05, 650, 860)}
            className="px-2.5 py-1 rounded bg-amber-900 hover:bg-amber-800 cursor-pointer"
          >
            Focus Market
          </button>
          <button
            type="button"
            onClick={() => focusPreset(1.05, 220, 990)}
            className="px-2.5 py-1 rounded bg-cyan-900 hover:bg-cyan-800 cursor-pointer"
          >
            Focus Harbor
          </button>
          <button
            type="button"
            onClick={() => setShowLabels((s) => !s)}
            className={`px-2.5 py-1 rounded cursor-pointer ${showLabels ? 'bg-emerald-800' : 'bg-stone-800'}`}
          >
            {showLabels ? 'Labels: On' : 'Labels: Off'}
          </button>
          <button
            type="button"
            onClick={() => setTrimmedMode((s) => !s)}
            className={`px-2.5 py-1 rounded cursor-pointer ${trimmedMode ? 'bg-amber-700' : 'bg-stone-800'}`}
          >
            {trimmedMode ? '1–2★ Trimmed' : '3–4★ Full 2D'}
          </button>
          <span className="px-1.5 text-stone-400">{Math.round(zoom * 100)}%</span>
        </div>
      </div>
    </div>
  );
};
