import React, { useEffect, useRef, useState } from 'react';
import type { TranslationDictionary } from '../../types/index.ts';
import { SpriteIcon } from '../../components/sprites/SpriteIcon.tsx';

export interface RapidsResult {
  caughtBonusItems: string[];
  bumpCount: number;
}

export interface WaterfallRapidsMiniGameProps {
  dict: TranslationDictionary;
  isHardMode?: boolean;
  initialItems?: readonly string[];
  onComplete: (result: RapidsResult) => void;
}

interface RapidsObject {
  id: number;
  kind: 'driftwood' | 'rope' | 'shell';
  lane: 0 | 1 | 2;
  yAtStart: number; // Progress Y (0..100 downriver distance)
}

interface WaterfallDrop {
  id: string;
  yAtStart: number;
  safeLane: 0 | 1 | 2;
}

interface BankPocket {
  id: string;
  side: 'left' | 'right';
  yMin: number;
  yMax: number;
  exitY: number;
  rewardItem: 'berry' | 'fish';
  rewardEmoji: string;
}

interface SweptDrifter {
  uid: string;
  itemId: string;
  x: number;
  y: number;
  speed: number;
}

const RAPIDS_DURATION_MS = 8500;
const PLUNGE_DURATION_MS = 1100;
const LANE_X = [122, 180, 238] as const;

const WATERFALL_DROPS: readonly WaterfallDrop[] = [
  { id: 'drop_1', yAtStart: 38, safeLane: 2 },
  { id: 'drop_2', yAtStart: 74, safeLane: 0 }
];

const COURSE_OBJECTS: readonly RapidsObject[] = [
  { id: 1, kind: 'driftwood', lane: 0, yAtStart: 20 },
  { id: 2, kind: 'shell', lane: 1, yAtStart: 50 },
  { id: 3, kind: 'rope', lane: 2, yAtStart: 60 },
  { id: 4, kind: 'driftwood', lane: 1, yAtStart: 88 }
];

const BANK_POCKETS: readonly BankPocket[] = [
  { id: 'pocket_left', side: 'left', yMin: 16, yMax: 32, exitY: 26, rewardItem: 'berry', rewardEmoji: '🫐' },
  { id: 'pocket_right', side: 'right', yMin: 50, yMax: 66, exitY: 60, rewardItem: 'fish', rewardEmoji: '🐟' }
];

const ITEM_EMOJIS: Record<string, string> = {
  axe: '🪓',
  wood: '🪵',
  driftwood: '🪵',
  rope: '🪢',
  berry: '🫐',
  shell: '🐚',
  fish: '🐟'
};

/**
 * Wordless top-to-bottom Act 1 Waterfall Rapids:
 * - River occupies central channel flanked by scenic pine banks & calm dock pockets.
 * - 2 smaller waterfall ledges with one calm chute each: miss the chute -> crash onto the bank,
 *   loose items drift downstream (snatchable!), chop bankside pine with your kept Axe (and trade
 *   for Rope on 3+ stars) to patch the raft and resume toward the Big Waterfall plunge.
 */
export function WaterfallRapidsMiniGame({
  dict,
  isHardMode = false,
  initialItems = [],
  onComplete
}: WaterfallRapidsMiniGameProps) {
  const startingBag = Array.from(new Set(['axe', ...initialItems]));
  const [lane, setLane] = useState<0 | 1 | 2>(1);
  const [progress, setProgress] = useState(0); // 0..100
  const [mode, setMode] = useState<'sailing' | 'docked' | 'crashed' | 'plunge'>('sailing');
  const [bumpCount, setBumpCount] = useState(0);
  const [bagItems, setBagItems] = useState<string[]>(startingBag);
  const [collectedIds, setCollectedIds] = useState<Set<number>>(() => new Set());
  const [passedDrops, setPassedDrops] = useState<Set<string>>(() => new Set());
  const [activePocket, setActivePocket] = useState<BankPocket | null>(null);
  const [collectedPockets, setCollectedPockets] = useState<Set<string>>(() => new Set());

  // Crash recovery state
  const [crashSide, setCrashSide] = useState<'left' | 'right'>('left');
  const [sweptDrifters, setSweptDrifters] = useState<SweptDrifter[]>([]);
  const [bankTreeChopped, setBankTreeChopped] = useState(false);
  const [bankForagePicked, setBankForagePicked] = useState(false);
  const [bankBeaverTraded, setBankBeaverTraded] = useState(false);
  const [shakeTick, setShakeTick] = useState(0);

  const laneRef = useRef<0 | 1 | 2>(1);
  const progressRef = useRef(0);
  const modeRef = useRef<'sailing' | 'docked' | 'crashed' | 'plunge'>('sailing');
  const collectedRef = useRef<Set<number>>(new Set());
  const passedDropsRef = useRef<Set<string>>(new Set());
  const bagRef = useRef<string[]>(startingBag);
  const bumpRef = useRef(0);
  const completedRef = useRef(false);

  laneRef.current = lane;
  modeRef.current = mode;
  bagRef.current = bagItems;

  const steer = (dir: -1 | 1) => {
    if (modeRef.current !== 'sailing') return;
    setLane((prev) => {
      const next = Math.max(0, Math.min(2, prev + dir)) as 0 | 1 | 2;
      laneRef.current = next;
      return next;
    });
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        steer(-1);
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        steer(1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Main downstream sailing tick
  useEffect(() => {
    const tickMs = 60;
    const step = (tickMs / RAPIDS_DURATION_MS) * 100;
    let plungeTimer: ReturnType<typeof setTimeout> | null = null;

    const timer = setInterval(() => {
      if (modeRef.current !== 'sailing') return;

      const next = Math.min(100, progressRef.current + step);
      progressRef.current = next;
      setProgress(next);

      // Collect floating flotsam
      for (const obj of COURSE_OBJECTS) {
        if (collectedRef.current.has(obj.id)) continue;
        if (Math.abs(next - obj.yAtStart) <= 4.5 && obj.lane === laneRef.current) {
          collectedRef.current.add(obj.id);
          setCollectedIds(new Set(collectedRef.current));
          const rewardId = obj.kind === 'driftwood' ? 'driftwood' : obj.kind;
          if (!bagRef.current.includes(rewardId)) {
            const nextBag = [...bagRef.current, rewardId];
            bagRef.current = nextBag;
            setBagItems(nextBag);
          }
        }
      }

      // Check small waterfall drops
      for (const drop of WATERFALL_DROPS) {
        if (passedDropsRef.current.has(drop.id)) continue;
        if (next >= drop.yAtStart - 1.5) {
          passedDropsRef.current.add(drop.id);
          setPassedDrops(new Set(passedDropsRef.current));

          if (laneRef.current !== drop.safeLane) {
            // Crash! Wash raft to nearest bank & sweep non-axe items into current
            const side = laneRef.current === 0 ? 'left' : laneRef.current === 2 ? 'right' : (drop.safeLane === 0 ? 'right' : 'left');
            setCrashSide(side);
            bumpRef.current += 1;
            setBumpCount(bumpRef.current);
            setShakeTick((t) => t + 1);

            const swept = bagRef.current.filter((id) => id !== 'axe');
            bagRef.current = ['axe'];
            setBagItems(['axe']);

            const dropY = 34 + (drop.yAtStart / 100) * 316;
            setSweptDrifters(
              swept.map((itemId, idx) => ({
                uid: `swept-${drop.id}-${idx}-${Date.now()}`,
                itemId,
                x: LANE_X[(idx + 1) % 3],
                y: Math.min(340, dropY + 18 + idx * 18),
                speed: 2.2 + (idx % 2) * 0.7
              }))
            );
            setBankTreeChopped(false);
            setBankForagePicked(false);
            setBankBeaverTraded(false);
            modeRef.current = 'crashed';
            setMode('crashed');
            return;
          }
        }
      }

      if (next >= 100) {
        modeRef.current = 'plunge';
        setMode('plunge');
        plungeTimer = setTimeout(() => {
          if (!completedRef.current) {
            completedRef.current = true;
            onComplete({
              caughtBonusItems: bagRef.current.filter((id) => id !== 'axe'),
              bumpCount: bumpRef.current
            });
          }
        }, PLUNGE_DURATION_MS);
      }
    }, tickMs);

    return () => {
      clearInterval(timer);
      if (plungeTimer) clearTimeout(plungeTimer);
    };
  }, [onComplete]);

  // Animate swept items drifting downstream while crashed so quick players can grab 1-2 back
  useEffect(() => {
    if (mode !== 'crashed' || sweptDrifters.length === 0) return;
    const timer = setInterval(() => {
      setSweptDrifters((prev) =>
        prev
          .map((d) => ({ ...d, y: d.y + d.speed }))
          .filter((d) => d.y <= 368)
      );
    }, 60);
    return () => clearInterval(timer);
  }, [mode, sweptDrifters.length]);

  const handleCatchSwept = (uid: string, itemId: string) => {
    setSweptDrifters((prev) => prev.filter((d) => d.uid !== uid));
    setBagItems((prev) => (prev.includes(itemId) ? prev : [...prev, itemId]));
  };

  const handleDockPocket = (pocket: BankPocket) => {
    if (mode !== 'sailing') return;
    setActivePocket(pocket);
    modeRef.current = 'docked';
    setMode('docked');
  };

  const handleCollectPocketItem = (pocket: BankPocket) => {
    if (mode !== 'docked' || collectedPockets.has(pocket.id)) return;
    setCollectedPockets((prev) => new Set([...prev, pocket.id]));
    setBagItems((prev) => (prev.includes(pocket.rewardItem) ? prev : [...prev, pocket.rewardItem]));
  };

  const handleUndock = () => {
    if (mode !== 'docked') return;
    if (activePocket && progressRef.current < activePocket.exitY) {
      progressRef.current = activePocket.exitY;
      setProgress(activePocket.exitY);
    }
    setActivePocket(null);
    modeRef.current = 'sailing';
    setMode('sailing');
  };

  const handleChopBankTree = () => {
    if (mode !== 'crashed' || bankTreeChopped || !bagRef.current.includes('axe')) return;
    setBankTreeChopped(true);
    setBagItems((prev) => (prev.includes('driftwood') ? prev : [...prev, 'driftwood']));
  };

  const handlePickBankForage = () => {
    if (mode !== 'crashed' || bankForagePicked) return;
    setBankForagePicked(true);
    setBagItems((prev) => (prev.includes('berry') ? prev : [...prev, 'berry']));
  };

  const handleTradeBankBeaver = () => {
    if (mode !== 'crashed' || bankBeaverTraded) return;
    if (!bagRef.current.includes('berry')) {
      setShakeTick((t) => t + 1);
      return;
    }
    setBankBeaverTraded(true);
    setBagItems((prev) => {
      const idx = prev.indexOf('berry');
      const next = idx >= 0 ? [...prev.slice(0, idx), ...prev.slice(idx + 1)] : [...prev];
      return next.includes('rope') ? next : [...next, 'rope'];
    });
  };

  const hasRepairWood = bagItems.includes('driftwood') || bagItems.includes('wood');
  const hasRepairRope = !isHardMode || bagItems.includes('rope');
  const canRepairRaft = hasRepairWood && hasRepairRope;

  const handleRepairAndLaunch = () => {
    if (mode !== 'crashed') return;
    if (!canRepairRaft) {
      setShakeTick((t) => t + 1);
      return;
    }
    // Consume repair wood (and rope on 3+ stars), keep Axe & remaining items, resume sailing past the drop
    setBagItems((prev) => {
      let next = [...prev];
      const woodIdx = next.findIndex((id) => id === 'driftwood' || id === 'wood');
      if (woodIdx >= 0) next.splice(woodIdx, 1);
      if (isHardMode) {
        const ropeIdx = next.indexOf('rope');
        if (ropeIdx >= 0) next.splice(ropeIdx, 1);
      }
      return next;
    });
    setSweptDrifters([]);
    const safeDrop = WATERFALL_DROPS.find((d) => passedDropsRef.current.has(d.id) && Math.abs(progressRef.current - d.yAtStart) < 12);
    if (safeDrop) {
      setLane(safeDrop.safeLane);
      laneRef.current = safeDrop.safeLane;
      const resumeY = Math.min(92, safeDrop.yAtStart + 5);
      progressRef.current = resumeY;
      setProgress(resumeY);
    }
    modeRef.current = 'sailing';
    setMode('sailing');
  };

  const handleResetRapids = () => {
    const resetBag = Array.from(new Set(['axe', ...initialItems]));
    progressRef.current = 0;
    laneRef.current = 1;
    collectedRef.current = new Set();
    passedDropsRef.current = new Set();
    bagRef.current = resetBag;
    bumpRef.current = 0;
    modeRef.current = 'sailing';

    setProgress(0);
    setLane(1);
    setCollectedIds(new Set());
    setPassedDrops(new Set());
    setBagItems(resetBag);
    setBumpCount(0);
    setActivePocket(null);
    setCollectedPockets(new Set());
    setSweptDrifters([]);
    setBankTreeChopped(false);
    setBankForagePicked(false);
    setBankBeaverTraded(false);
    setMode('sailing');
  };

  const handleSkip = () => {
    if (completedRef.current) return;
    completedRef.current = true;
    onComplete({
      caughtBonusItems: bagRef.current.filter((id) => id !== 'axe'),
      bumpCount: bumpRef.current
    });
  };

  const progressToScreenY = (p: number) => 34 + (p / 100) * 316;
  const heroScreenY =
    mode === 'plunge'
      ? 378
      : progressToScreenY(progress);
  const heroScreenX =
    mode === 'crashed'
      ? (crashSide === 'left' ? 52 : 308)
      : mode === 'docked' && activePocket
        ? (activePocket.side === 'left' ? 58 : 302)
        : LANE_X[lane];

  const crashBankX = crashSide === 'left' ? 42 : 318;
  const crashBankY = Math.max(85, Math.min(290, heroScreenY));

  return (
    <div
      data-testid="waterfall-rapids-minigame"
      className="absolute inset-0 z-[210] bg-slate-950/90 flex flex-col items-center justify-center p-2.5 sm:p-4 select-none"
    >
      <div className="w-full max-w-md bg-stone-900/95 border-2 border-cyan-500/70 rounded-3xl shadow-2xl p-3 flex flex-col gap-2">
        {/* Top Wordless Toolbar: Carried Bag Icons + Restart + Skip */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 bg-stone-950/80 border border-stone-700 rounded-xl px-2.5 py-1 min-h-[30px]" data-testid="rapids-bag-bar">
            {bagItems.map((itemId, idx) => (
              <span key={`${itemId}-${idx}`} className="inline-flex items-center justify-center w-5 h-5 text-base">
                <SpriteIcon id={itemId} emoji={ITEM_EMOJIS[itemId] || '✨'} />
              </span>
            ))}
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              data-testid="rapids-restart-btn"
              aria-label={dict.restart || 'Restart'}
              onClick={handleResetRapids}
              className="px-2.5 py-1 rounded-xl bg-stone-800 hover:bg-stone-700 border border-stone-600 text-sm font-bold text-cyan-200 cursor-pointer"
            >
              🔄
            </button>
            <button
              type="button"
              data-testid="rapids-skip-btn"
              aria-label={dict.waterfallSkipToCove || 'Skip'}
              onClick={handleSkip}
              className="px-2.5 py-1 rounded-xl bg-stone-800 hover:bg-stone-700 border border-stone-600 text-sm font-bold text-amber-200 cursor-pointer"
            >
              ⏩
            </button>
          </div>
        </div>

        {/* Live Rushing River Viewport (Top -> Bottom Downstream with Scenic Banks) */}
        <div
          className={`relative w-full aspect-[360/400] rounded-2xl overflow-hidden border-2 border-cyan-700/80 bg-[#14532d] ${
            shakeTick > 0 ? 'animate-troll-mad' : ''
          }`}
          key={shakeTick}
        >
          <svg viewBox="0 0 360 400" className="w-full h-full">
            <defs>
              <linearGradient id="rapids-bank-left" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#14532d" />
                <stop offset="75%" stopColor="#365314" />
                <stop offset="100%" stopColor="#4d7c0f" />
              </linearGradient>
              <linearGradient id="rapids-bank-right" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#4d7c0f" />
                <stop offset="25%" stopColor="#365314" />
                <stop offset="100%" stopColor="#14532d" />
              </linearGradient>
              <linearGradient id="rapids-water-chute" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#0e7490" />
                <stop offset="50%" stopColor="#0284c7" />
                <stop offset="100%" stopColor="#38bdf8" />
              </linearGradient>
              <linearGradient id="rapids-falls-ledge" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#bae6fd" stopOpacity="0.92" />
                <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.7" />
              </linearGradient>
            </defs>

            {/* Left & Right Lush Pine Riverbanks (River occupies central channel) */}
            <rect x="0" y="0" width="90" height="400" fill="url(#rapids-bank-left)" />
            <rect x="270" y="0" width="90" height="400" fill="url(#rapids-bank-right)" />

            {/* Riverbank Rock Shorelines */}
            <path d="M 84 0 Q 74 90 86 180 T 80 350 L 94 350 L 94 0 Z" fill="#78716c" opacity="0.72" />
            <path d="M 276 0 Q 286 100 274 200 T 280 350 L 266 350 L 266 0 Z" fill="#78716c" opacity="0.72" />

            {/* Central Flowing River Channel */}
            <path
              d="M 88 0 Q 80 90 90 180 T 86 356 L 274 356 Q 280 240 270 160 T 272 0 Z"
              fill="url(#rapids-water-chute)"
            />

            {/* Animated Bank Foam Edges & Current Ribbons (Top -> Bottom) */}
            {[104, 152, 208, 256].map((fx, i) => (
              <line
                key={fx}
                x1={fx}
                y1="0"
                x2={fx}
                y2="356"
                stroke="#bae6fd"
                strokeWidth="2.6"
                strokeDasharray="16 26"
                opacity="0.45"
                className="animate-waterfall-streak"
                style={{ animationDelay: `${i * -0.22}s` }}
              />
            ))}

            {/* Bankside Decorative Pines & Boulders */}
            {[
              { x: 24, y: 42 },
              { x: 332, y: 58 },
              { x: 26, y: 242 },
              { x: 334, y: 300 }
            ].map((tree, idx) => (
              <g key={idx} transform={`translate(${tree.x}, ${tree.y})`}>
                <polygon points="0,-16 -12,4 12,4" fill="#15803d" stroke="#052e16" strokeWidth="1.5" />
                <polygon points="0,-24 -9,-8 9,-8" fill="#22c55e" stroke="#052e16" strokeWidth="1.5" />
              </g>
            ))}

            {/* Calm Bank Pull-Out Dock Pockets (Optional safe stops to grab bank items) */}
            {BANK_POCKETS.map((pocket) => {
              const py = progressToScreenY((pocket.yMin + pocket.yMax) / 2);
              const px = pocket.side === 'left' ? 76 : 284;
              const isInRange = mode === 'sailing' && progress >= pocket.yMin && progress <= pocket.yMax;
              const isDockedHere = mode === 'docked' && activePocket?.id === pocket.id;
              const isPicked = collectedPockets.has(pocket.id);
              return (
                <g key={pocket.id}>
                  {/* Wooden dock pier */}
                  <rect
                    x={pocket.side === 'left' ? 54 : 272}
                    y={py - 12}
                    width="34"
                    height="24"
                    rx="3"
                    fill="#78350f"
                    stroke={isInRange || isDockedHere ? '#fde047' : '#451a03'}
                    strokeWidth={isInRange || isDockedHere ? '2.5' : '1.5'}
                    className={isInRange ? 'cursor-pointer' : undefined}
                    onClick={() => isInRange && handleDockPocket(pocket)}
                  />
                  {/* Dock pocket item */}
                  {!isPicked && (
                    <g
                      transform={`translate(${pocket.side === 'left' ? 38 : 322}, ${py})`}
                      className={isDockedHere ? 'cursor-pointer' : undefined}
                      onClick={() => isDockedHere && handleCollectPocketItem(pocket)}
                    >
                      <circle r="15" fill="#0f172a" fillOpacity="0.6" stroke={isDockedHere ? '#fde047' : '#94a3b8'} strokeWidth="1.8" />
                      <text x="0" y="6" textAnchor="middle" fontSize="18">
                        {pocket.rewardEmoji}
                      </text>
                    </g>
                  )}
                  {isInRange && (
                    <circle
                      cx={px}
                      cy={py}
                      r="10"
                      fill="#fde047"
                      fillOpacity="0.35"
                      className="cursor-pointer animate-ping"
                      onClick={() => handleDockPocket(pocket)}
                    />
                  )}
                </g>
              );
            })}

            {/* 2 Smaller Waterfall Ledges with Calm Chute vs Jagged Rocks */}
            {WATERFALL_DROPS.map((drop) => {
              const dy = progressToScreenY(drop.yAtStart);
              return (
                <g key={drop.id} data-testid={`rapids-${drop.id}`}>
                  {/* Whitewater drop band across river */}
                  <rect x="88" y={dy - 10} width="184" height="22" rx="4" fill="url(#rapids-falls-ledge)" opacity="0.88" />
                  {[0, 1, 2].map((laneIdx) => {
                    const lx = LANE_X[laneIdx];
                    if (laneIdx === drop.safeLane) {
                      return (
                        <g key={laneIdx} transform={`translate(${lx}, ${dy})`}>
                          {/* Calm smooth chute opening */}
                          <rect x="-24" y="-12" width="48" height="26" rx="6" fill="#0284c7" stroke="#bae6fd" strokeWidth="2" />
                          <text x="0" y="6" textAnchor="middle" fontSize="18">⬇️</text>
                        </g>
                      );
                    }
                    return (
                      <g key={laneIdx} transform={`translate(${lx}, ${dy})`}>
                        {/* Churning waterfall boulders (crash hazard!) */}
                        <ellipse cx="0" cy="8" rx="24" ry="8" fill="#f8fafc" opacity="0.72" />
                        <polygon points="-20,8 -10,-12 6,-13 20,7 4,13" fill="#475569" stroke="#1e293b" strokeWidth="2.2" />
                      </g>
                    );
                  })}
                </g>
              );
            })}

            {/* Downstream Floating Flotsam */}
            {COURSE_OBJECTS.map((obj) => {
              if (collectedIds.has(obj.id)) return null;
              const screenY = progressToScreenY(obj.yAtStart);
              const cx = LANE_X[obj.lane];
              return (
                <g key={obj.id} transform={`translate(${cx}, ${screenY})`}>
                  <circle r="17" fill="#fbbf24" opacity="0.22" />
                  <text x="0" y="7" textAnchor="middle" fontSize="22">
                    {obj.kind === 'driftwood' ? '🪵' : obj.kind === 'rope' ? '🪢' : '🐚'}
                  </text>
                </g>
              );
            })}

            {/* Drifting Swept Items after a Crash (click fast to snatch back!) */}
            {mode === 'crashed' && sweptDrifters.map((d) => (
              <g
                key={d.uid}
                data-testid={`swept-item-${d.itemId}`}
                transform={`translate(${d.x}, ${d.y})`}
                className="cursor-pointer"
                onClick={() => handleCatchSwept(d.uid, d.itemId)}
              >
                <circle r="19" fill="#fde047" fillOpacity="0.35" stroke="#fef08a" strokeWidth="2" />
                <text x="0" y="7" textAnchor="middle" fontSize="22">
                  {ITEM_EMOJIS[d.itemId] || '✨'}
                </text>
              </g>
            ))}

            {/* Bankside Crash Repair Clearing (Tree to chop + Beaver on 3+ stars + Damaged Raft) */}
            {mode === 'crashed' && (
              <g data-testid="rapids-crash-bank">
                {/* Bankside standing pine tree (chop with Axe -> Timber) */}
                <g
                  data-testid="rapids-bank-tree"
                  transform={`translate(${crashBankX}, ${Math.max(46, crashBankY - 52)})`}
                  className={!bankTreeChopped ? 'cursor-pointer' : 'opacity-60'}
                  onClick={handleChopBankTree}
                >
                  <circle r="22" fill="#052e16" fillOpacity="0.45" stroke={!bankTreeChopped ? '#fde047' : '#64748b'} strokeWidth="2" />
                  <text x="0" y="8" textAnchor="middle" fontSize="26">
                    {bankTreeChopped ? '🪵' : '🌲'}
                  </text>
                  {!bankTreeChopped && (
                    <g transform="translate(18, -16)">
                      <rect x="-12" y="-10" width="24" height="18" rx="6" fill="#ffffff" stroke="#1e293b" strokeWidth="1.5" />
                      <text x="0" y="3" textAnchor="middle" fontSize="13">🪓</text>
                    </g>
                  )}
                </g>

                {/* On 3+ stars: Bank Berry Bush & Cliff Beaver trading Berry -> Rope */}
                {isHardMode && (
                  <>
                    {!bankForagePicked && (
                      <g
                        data-testid="rapids-bank-berry"
                        transform={`translate(${crashBankX}, ${Math.min(340, crashBankY + 54)})`}
                        className="cursor-pointer"
                        onClick={handlePickBankForage}
                      >
                        <circle r="18" fill="#1e293b" fillOpacity="0.6" stroke="#fde047" strokeWidth="1.8" />
                        <text x="0" y="7" textAnchor="middle" fontSize="21">🫐</text>
                      </g>
                    )}
                    <g
                      data-testid="rapids-bank-beaver"
                      transform={`translate(${crashBankX}, ${Math.min(358, crashBankY + 98)})`}
                      className={!bankBeaverTraded ? 'cursor-pointer' : 'opacity-55'}
                      onClick={handleTradeBankBeaver}
                    >
                      <circle r="20" fill="#451a03" fillOpacity="0.65" stroke={!bankBeaverTraded ? '#fde047' : '#64748b'} strokeWidth="1.8" />
                      <text x="0" y="8" textAnchor="middle" fontSize="23">🦫</text>
                      {!bankBeaverTraded && (
                        <g transform="translate(0, -24)">
                          <rect x="-24" y="-11" width="48" height="20" rx="7" fill="#ffffff" stroke="#1e293b" strokeWidth="1.5" />
                          <text x="0" y="3" textAnchor="middle" fontSize="12">🫐➔🪢</text>
                        </g>
                      )}
                    </g>
                  </>
                )}
              </g>
            )}

            {/* Big Waterfall Horizon Rim at Bottom */}
            <g>
              <rect x="84" y="352" width="192" height="48" fill="#e0f2fe" opacity="0.82" />
              <line x1="84" y1="352" x2="276" y2="352" stroke="#f8fafc" strokeWidth="7" strokeDasharray="16 10" />
              {[116, 156, 204, 244].map((wx, idx) => (
                <line
                  key={wx}
                  x1={wx}
                  y1="354"
                  x2={wx}
                  y2="400"
                  stroke="#38bdf8"
                  strokeWidth="4"
                  strokeDasharray="10 10"
                  className="animate-waterfall-streak"
                  style={{ animationDelay: `${idx * -0.15}s` }}
                />
              ))}
            </g>

            {/* Hero on Raft (Top -> Bottom, or pulled onto Bank when Docked/Crashed) */}
            <g
              data-testid="rapids-hero-raft"
              transform={`translate(${heroScreenX}, ${heroScreenY})`}
              className={mode === 'docked' || mode === 'crashed' ? 'cursor-pointer' : undefined}
              style={{ transition: 'transform 140ms ease-out' }}
              onClick={() => {
                if (mode === 'docked') handleUndock();
                else if (mode === 'crashed') handleRepairAndLaunch();
              }}
            >
              <ellipse cx="0" cy="-12" rx="22" ry="7" fill="#bae6fd" opacity="0.5" />
              <rect
                x="-22"
                y="-11"
                width="44"
                height="30"
                rx="6"
                fill="#92400e"
                stroke={mode === 'crashed' ? (canRepairRaft ? '#4ade80' : '#f87171') : '#451a03'}
                strokeWidth="2.5"
                strokeDasharray={mode === 'crashed' ? '6 3' : undefined}
              />
              <line x1="-11" y1="-11" x2="-11" y2="19" stroke="#fcd34d" strokeWidth="2.2" />
              <line x1="11" y1="-11" x2="11" y2="19" stroke="#fcd34d" strokeWidth="2.2" />
              <text x="0" y="9" textAnchor="middle" fontSize="22">🤠</text>

              {/* Repair / Push-Off Bubble above Raft when Docked or Crashed */}
              {mode === 'crashed' && (
                <g transform="translate(0, -28)" data-testid="rapids-repair-bubble">
                  <rect
                    x={isHardMode ? -28 : -16}
                    y="-12"
                    width={isHardMode ? 56 : 32}
                    height="22"
                    rx="8"
                    fill="#ffffff"
                    stroke={canRepairRaft ? '#16a34a' : '#1e293b'}
                    strokeWidth="2"
                  />
                  <text x="0" y="3" textAnchor="middle" fontSize="13">
                    {isHardMode ? '🪵&🪢' : '🪵'}
                  </text>
                </g>
              )}
              {mode === 'docked' && (
                <g transform="translate(0, -28)" data-testid="rapids-undock-bubble">
                  <rect x="-18" y="-12" width="36" height="22" rx="8" fill="#ffffff" stroke="#0284c7" strokeWidth="2" />
                  <text x="0" y="3" textAnchor="middle" fontSize="13">⛵⬇️</text>
                </g>
              )}
            </g>
          </svg>

          {/* Transparent left/right tap steer halves (only active while sailing in the current!) */}
          {mode === 'sailing' && (
            <div className="absolute inset-0 grid grid-cols-2 pointer-events-none">
              <button
                type="button"
                data-testid="rapids-steer-left"
                aria-label="Steer Left"
                onClick={() => steer(-1)}
                className="w-full h-full bg-transparent hover:bg-cyan-300/10 active:bg-cyan-300/20 cursor-pointer flex items-end justify-start p-3 pointer-events-auto"
              >
                <span className="px-2.5 py-1 rounded-full bg-slate-950/75 border border-cyan-400/60 text-cyan-100 text-xs font-bold">
                  ◀
                </span>
              </button>
              <button
                type="button"
                data-testid="rapids-steer-right"
                aria-label="Steer Right"
                onClick={() => steer(1)}
                className="w-full h-full bg-transparent hover:bg-cyan-300/10 active:bg-cyan-300/20 cursor-pointer flex items-end justify-end p-3 pointer-events-auto"
              >
                <span className="px-2.5 py-1 rounded-full bg-slate-950/75 border border-cyan-400/60 text-cyan-100 text-xs font-bold">
                  ▶
                </span>
              </button>
            </div>
          )}

          {mode === 'plunge' && (
            <div
              data-testid="rapids-plunge-phase"
              className="absolute inset-0 bg-cyan-950/75 backdrop-blur-[2px] flex flex-col items-center justify-center text-center p-4"
            >
              <div className="text-6xl animate-bounce">💦</div>
            </div>
          )}
        </div>

        {/* Bottom Icon-Only Progress Bar */}
        <div className="flex items-center justify-between gap-2 text-sm">
          <div className="flex items-center gap-1 text-amber-200 font-bold">
            <span>⛵</span>
            {bumpCount > 0 && <span>{Array.from({ length: Math.min(3, bumpCount) }, () => '💥').join('')}</span>}
          </div>
          <div className="flex-1 h-2 rounded-full bg-stone-800 overflow-hidden border border-stone-700">
            <div
              className="h-full bg-gradient-to-r from-cyan-400 to-sky-300 transition-all duration-100"
              style={{ width: `${Math.round(progress)}%` }}
            />
          </div>
          <span aria-hidden="true">🌊</span>
        </div>
      </div>
    </div>
  );
}

export default WaterfallRapidsMiniGame;
