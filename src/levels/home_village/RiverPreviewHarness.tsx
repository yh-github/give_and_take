import React, { useEffect, useRef, useState } from 'react';
import { RiverWater, type RiverRock } from '../../components/river/RiverWater.tsx';
import { buildRiverCourse, riverPointAt, type RiverPoint } from '../../logic/riverCourse.ts';

interface Point {
  x: number;
  y: number;
}

const WORLD_W = 1600;
const WORLD_H = 1200;

// Test course: a mountain waterfall, a ledge, a squeeze under the Troll Bridge, a pool at the Raft Dock, then
// rapids stepping down over a ledge and a second fall. Stands in for the real island map; swap the points and
// everything below follows.
const RIVER_POINTS: readonly RiverPoint[] = [
  { x: 222, y: 62, width: 40 },
  { x: 238, y: 104, width: 50, drop: 84 },
  { x: 285, y: 250, width: 104 },
  { x: 400, y: 285, width: 116 },
  { x: 495, y: 335, width: 108 },
  { x: 542, y: 388, width: 100, drop: 15 },
  { x: 600, y: 442, width: 100 },
  { x: 690, y: 460, width: 104 },
  { x: 785, y: 512, width: 84 },
  { x: 868, y: 580, width: 66 },
  { x: 950, y: 668, width: 86 },
  { x: 1070, y: 728, width: 130 },
  { x: 1195, y: 728, width: 142 },
  { x: 1300, y: 672, width: 100 },
  { x: 1385, y: 678, width: 84 },
  { x: 1430, y: 735, width: 84, drop: 18 },
  { x: 1480, y: 822, width: 88, drop: 52 },
  { x: 1535, y: 945, width: 116 },
  { x: 1680, y: 1010, width: 100 }
];

const RIVER = buildRiverCourse(RIVER_POINTS, {
  rapids: [
    { s: 1000, reach: 60, strength: 0.6 },
    { s: 1590, reach: 80, strength: 0.6 }
  ]
});

const ROCKS: readonly RiverRock[] = [
  { s: 290, across: 0.35, r: 15 },
  { s: 405, across: -0.35, r: 18 },
  { s: 590, across: 0.1, r: 12 },
  { s: 720, across: 0.3, r: 14 },
  { s: 1085, across: -0.3, r: 15 },
  { s: 1230, across: 0.45, r: 20 },
  { s: 1510, across: 0.3, r: 13 },
  { s: 1845, across: 0.35, r: 14 }
].map(({ s, across, r }) => ({ ...riverPointAt(RIVER, s, across), r }));

/** Everything on the left-hand (north-east) side of the river is woodland. */
const NORTH_WOODS_PATH = `M 220 0 L ${WORLD_W} 0 L ${WORLD_W} 900 ${[...RIVER.samples]
  .reverse()
  .map((p) => `L ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
  .join(' ')} Z`;

const RiverRocks: React.FC = () => (
  <svg viewBox={`0 0 ${WORLD_W} ${WORLD_H}`} className="absolute inset-0 w-full h-full pointer-events-none">
    {ROCKS.map(({ x, y, r }, i) => (
      <g key={i} transform={`translate(${x} ${y}) scale(${(i % 2 ? -r : r) / 10} ${r / 10})`} strokeLinejoin="round">
        <path d="M -10 3 L -9 -4 L -4 -10 L 4 -11 L 9 -5 L 10 3 L 5 7 L -5 7 Z" fill="#5c6058" stroke="#1c1f1c" strokeWidth="1.5" />
        <path d="M -9 -4 L -4 -10 L 4 -11 L 9 -5 L 3 -2 L -4 -1 Z" fill="#8f9384" />
        <path d="M -4 -1 L 3 -2 L 4 6.4 L -4.5 6.4 Z" fill="#70746a" />
        <path d="M -8 -5 L -4 -10 L 1 -10.6 L -1 -7 L -5 -5 Z" fill="#6d8a37" />
      </g>
    ))}
  </svg>
);

const Jetty: React.FC<{ x: number; y: number; w: number; h: number }> = ({ x, y, w, h }) => (
  <g stroke="#451a03">
    <rect x={x} y={y} width={w} height={h} rx="3" fill="#92400e" strokeWidth="3" />
    {Array.from({ length: Math.floor(h / 9) - 1 }, (_, i) => (
      <line key={i} x1={x} x2={x + w} y1={y + (i + 1) * 9} y2={y + (i + 1) * 9} strokeWidth="1.5" />
    ))}
  </g>
);

const HarborCanvas: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || typeof window === 'undefined') return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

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
  const [flowSpeed, setFlowSpeed] = useState(1);
  // Stepped, so zooming does not rebuild the water on every wheel tick
  const waterResolution = Math.max(1, Math.ceil(zoom * (window.devicePixelRatio || 1) * 2) / 2);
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
          className="relative shrink-0 shadow-2xl ring-2 ring-stone-700/80 overflow-hidden rounded-xl"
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
            <path d={NORTH_WOODS_PATH} fill="url(#pv-north-woods)" />

            {/* SW Sandy Harbor Shore */}
            <path d="M 0 790 Q 210 830 330 945 Q 410 1050 470 1200 L 0 1200 Z" fill="#fde68a" opacity="0.88" />

            {/* NW Mountain Crags & Cascade Cliff */}
            <polygon points="-20,260 180,10 380,220" fill="url(#pv-cliff)" stroke="#0f172a" strokeWidth="4" />
            <polygon points="110,98 180,10 250,98 205,112 180,92 150,112" fill="#f1f5f9" />
            <polygon points="240,210 420,25 600,190" fill="#334155" stroke="#0f172a" strokeWidth="4" />
            <polygon points="370,86 420,25 470,86 440,96 420,80 398,96" fill="#e2e8f0" />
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

            {/* SW Cargo Jetty */}
            <rect x="130" y="965" width="120" height="32" rx="4" transform="rotate(28 190 980)" fill="#78350f" stroke="#451a03" strokeWidth="3" />
          </svg>

          <HarborCanvas />
          <RiverWater
            course={RIVER}
            worldWidth={WORLD_W}
            worldHeight={WORLD_H}
            rocks={ROCKS}
            speed={flowSpeed}
            resolution={waterResolution}
          />
          <RiverRocks />
          <svg viewBox={`0 0 ${WORLD_W} ${WORLD_H}`} className="absolute inset-0 w-full h-full pointer-events-none">
            <Jetty x={655} y={476} w={42} h={54} />
            <Jetty x={1150} y={622} w={62} h={74} />
          </svg>
          <div
            className="absolute pointer-events-none rounded-full"
            style={{
              left: '165px', top: '135px', width: '160px', height: '105px',
              background: 'radial-gradient(closest-side, rgba(240,249,255,0.6), rgba(224,242,254,0.3) 55%, transparent)'
            }}
          />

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
            onClick={() => focusPreset(1.5, 400, 280)}
            className="px-2.5 py-1 rounded bg-sky-900 hover:bg-sky-800 cursor-pointer"
          >
            Focus Falls
          </button>
          <button
            type="button"
            onClick={() => focusPreset(1.5, 1400, 830)}
            className="px-2.5 py-1 rounded bg-sky-900 hover:bg-sky-800 cursor-pointer"
          >
            Focus Rapids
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
          <label className="flex items-center gap-1.5 px-1.5">
            Flow
            <input
              type="range"
              min="0"
              max="2"
              step="0.1"
              value={flowSpeed}
              onChange={(e) => setFlowSpeed(Number(e.target.value))}
              onPointerDown={(e) => e.stopPropagation()}
              className="w-24 cursor-pointer"
            />
          </label>
          <span className="px-1.5 text-stone-400">{Math.round(zoom * 100)}%</span>
        </div>
      </div>
    </div>
  );
};
