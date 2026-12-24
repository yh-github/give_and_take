import type { ReactNode } from 'react';
import { SpriteIcon } from '../../components/sprites/SpriteIcon.tsx';
import type { EntitySpriteRenderContext } from '../sea_shared/renderEntityShared.tsx';

/** The land is on the stage's canvas. */
export const NoBackground = () => null;

/** The tent is painted on the map; this is where one clicks it. The size follows the land (`--zoom`, IslandStage). */
export const CampIcon = () => (
  <div data-island-tent style={{ width: 'calc(130px * var(--zoom, 0.5))', height: 'calc(130px * var(--zoom, 0.5))' }} />
);

const INK = '#23221c';
const PUFFS = [[30, 44, 19], [50, 30, 23], [72, 44, 19], [38, 62, 18], [64, 62, 18], [50, 50, 24]] as const;
/** Where the low apples hang, in the tree's 100 x 110 box. */
const APPLES = [[27, 62], [70, 66], [49, 74], [80, 48]] as const;

/** What can be picked is drawn on it: the tree is bare once it is empty. */
const Tree = ({ left }: { left: number }) => (
  <Patch width="24cqw" ratio="100 / 110">
    <svg viewBox="0 0 100 110" className="absolute inset-0 w-full h-full" aria-hidden="true">
      <ellipse cx="52" cy="102" rx="28" ry="6" fill="rgba(20,28,16,0.34)" />
      <path d="M43 72 L57 72 L56 90 L62 103 L38 103 L44 90 Z" fill="#6b4a2d" stroke={INK} strokeWidth="2" />
      {PUFFS.map(([x, y, r]) => <circle key={`${x}-${y}`} cx={x} cy={y} r={r + 1.6} fill={INK} />)}
      {PUFFS.map(([x, y, r]) => <circle key={`${x}-${y}`} cx={x} cy={y} r={r} fill="#4f7a2e" />)}
      {PUFFS.map(([x, y, r]) => <circle key={`${x}-${y}`} cx={x - 2} cy={y - 4} r={r * 0.76} fill="#6b9a3c" />)}
      {PUFFS.slice(0, 3).map(([x, y, r]) => <ellipse key={`${x}-${y}`} cx={x - 5} cy={y - 7} rx={r * 0.44} ry={r * 0.34} fill="#8db955" />)}
    </svg>
    <Goods id="apple" emoji="🍎" at={APPLES} left={left} box={[100, 110]} size="5cqw" />
  </Patch>
);

const Patch = ({ width, ratio, className = '', children }: { width: string; ratio: string; className?: string; children: ReactNode }) => (
  <div className={`relative ${className}`} style={{ width, aspectRatio: ratio }}>{children}</div>
);

const Goods = ({ id, emoji, at, left, box, size }: {
  id: string; emoji: string; at: readonly (readonly [number, number])[]; left: number; box: readonly [number, number]; size: string;
}) => at.slice(0, left).map(([x, y], i) => (
  <span
    key={i}
    data-testid="forage-item"
    className="absolute -translate-x-1/2 -translate-y-1/2 leading-none"
    style={{ left: `${(x / box[0]) * 100}%`, top: `${(y / box[1]) * 100}%`, fontSize: size }}
  >
    <SpriteIcon id={id} emoji={emoji} />
  </span>
));

const Meadow = ({ left }: { left: number }) => (
  <Patch width="16cqw" ratio="80 / 50">
    <svg viewBox="0 0 80 50" className="absolute inset-0 w-full h-full" aria-hidden="true">
      <ellipse cx="40" cy="38" rx="36" ry="10" fill="rgba(58,92,34,0.55)" />
      {[14, 30, 46, 62].map((x) => (
        <path key={x} d={`M${x} 42 q-5 -10 -7 -13 M${x} 42 q0 -12 1 -18 M${x} 42 q5 -9 8 -12`} stroke="#3f6b26" strokeWidth="2.4" fill="none" strokeLinecap="round" />
      ))}
    </svg>
    <Goods id="flower" emoji="🌸" at={[[20, 22], [42, 15], [62, 24]]} left={left} box={[80, 50]} size="5.5cqw" />
  </Patch>
);

const FishingSpot = ({ left }: { left: number }) => (
  // It lies on the water instead of standing on its spot
  <Patch width="17cqw" ratio="80 / 44" className="translate-y-[4.5cqw]">
    <svg viewBox="0 0 80 44" className="absolute inset-0 w-full h-full" aria-hidden="true">
      <ellipse cx="40" cy="24" rx="36" ry="15" fill="rgba(16,66,92,0.45)" stroke="rgba(226,246,255,0.75)" strokeWidth="2" />
      <ellipse cx="40" cy="24" rx="23" ry="9" fill="none" stroke="rgba(226,246,255,0.6)" strokeWidth="1.6" />
    </svg>
    <Goods id="fish" emoji="🐟" at={[[28, 20], [54, 28]]} left={left} box={[80, 44]} size="6cqw" />
  </Patch>
);

const MushroomRing = ({ left }: { left: number }) => (
  <Patch width="14cqw" ratio="70 / 50">
    <svg viewBox="0 0 70 50" className="absolute inset-0 w-full h-full" aria-hidden="true">
      <ellipse cx="35" cy="38" rx="31" ry="9" fill="rgba(40,56,26,0.6)" />
      <path d="M8 38 L50 32 L54 39 L12 45 Z" fill="#7a5433" stroke={INK} strokeWidth="2" />
    </svg>
    <Goods id="mushroom" emoji="🍄" at={[[24, 25], [47, 23]]} left={left} box={[70, 50]} size="6cqw" />
  </Patch>
);

/** A cold pine to chop, and what is left of it: a stump. */
const TimberPine = ({ isChopped }: { isChopped: boolean }) => (
  <Patch width="19cqw" ratio="80 / 104">
    <svg viewBox="0 0 80 104" className="absolute inset-0 w-full h-full" aria-hidden="true" data-testid={isChopped ? 'timber-stump' : 'timber-pine'}>
      <ellipse cx="42" cy="96" rx="22" ry="5" fill="rgba(20,28,16,0.34)" />
      {isChopped ? (
        <g stroke={INK} strokeWidth="2">
          <path d="M29 82 L51 82 L54 96 Q40 101 26 96 Z" fill="#6b4a2d" />
          <ellipse cx="40" cy="82" rx="11" ry="4.6" fill="#e2bd84" />
          <ellipse cx="40" cy="82" rx="5" ry="2" fill="none" stroke="#a8763f" strokeWidth="1.4" />
        </g>
      ) : (
        <g stroke={INK} strokeWidth="2.4" strokeLinejoin="round">
          <path d="M35 76 H45 L46 96 H34 Z" fill="#6b4a2d" />
          {[0, 1, 2, 3].map((t) => {
            const [bottom, half] = [84 - t * 20, 31 - t * 6];
            return (
              <g key={t}>
                <path d={`M40 ${bottom - 34} L${40 + half} ${bottom} Q40 ${bottom + 9} ${40 - half} ${bottom} Z`} fill={t % 2 ? '#33623c' : '#2b5435'} />
                <path d={`M40 ${bottom - 34} L${40 + half * 0.5} ${bottom - 15} L44 ${bottom - 18} L38 ${bottom - 11} L33 ${bottom - 17} L${40 - half * 0.55} ${bottom - 14} Z`} fill="#eef4fb" stroke="none" />
              </g>
            );
          })}
        </g>
      )}
    </svg>
  </Patch>
);

/** The raft to be: a frame on the bank with room for four logs. Once it is built it is on the river (IslandStage). */
const RaftFrame = () => (
  <Patch width="22cqw" ratio="100 / 62">
    <svg viewBox="0 0 100 62" className="absolute inset-0 w-full h-full" aria-hidden="true" data-testid="raft-frame">
      <ellipse cx="50" cy="52" rx="46" ry="8" fill="rgba(20,28,16,0.3)" />
      {[0, 1, 2, 3].map((k) => (
        <path key={k} d={`M${10 + k * 4} ${20 + k * 9} L${80 + k * 4} ${11 + k * 9} L${81 + k * 4} ${17 + k * 9} L${11 + k * 4} ${26 + k * 9} Z`} fill="rgba(176,124,70,0.55)" stroke="#fff4d6" strokeWidth="1.6" strokeDasharray="6 3" />
      ))}
      {[26, 68].map((x) => <path key={x} d={`M${x} 10 L${x + 7} 9 L${x + 21} 52 L${x + 14} 53 Z`} fill="#8a5c32" stroke={INK} strokeWidth="2" />)}
    </svg>
  </Patch>
);

/** A trunk the river left on the bank, to be cut up. */
const Driftwood = () => (
  <Patch width="20cqw" ratio="100 / 50">
    <svg viewBox="0 0 100 50" className="absolute inset-0 w-full h-full" aria-hidden="true" data-testid="driftwood">
      <ellipse cx="50" cy="41" rx="45" ry="7" fill="rgba(20,28,16,0.32)" />
      <path d="M60 18 L70 4 L77 7 L69 20 Z" fill="#8f7a60" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
      <path d="M14 20 L86 15 Q94 26 87 36 L15 41 Z" fill="#a08a6d" stroke={INK} strokeWidth="2.2" strokeLinejoin="round" />
      <path d="M24 26 L58 23 M34 33 L80 29 M66 21 L80 20" fill="none" stroke="#77634b" strokeWidth="1.8" strokeLinecap="round" />
      <ellipse cx="14" cy="30.5" rx="7" ry="10.5" fill="#d9c29b" stroke={INK} strokeWidth="2" />
      <ellipse cx="14" cy="30.5" rx="3" ry="5" fill="none" stroke="#a08a6d" strokeWidth="1.6" />
    </svg>
  </Patch>
);

const PLACES = { apple: Tree, flower: Meadow, fish: FishingSpot, mushroom: MushroomRing } as const;

export function renderHomeIslandEntity({ ent, stockLeft, isDefeated, isGoal, entitySpriteId, entitySpriteSrc }: EntitySpriteRenderContext) {
  const kind = /^forage_(apple|flower|fish|mushroom)_/.exec(ent.id)?.[1] as keyof typeof PLACES | undefined;
  if (ent.id.startsWith('timber_tree')) return <TimberPine isChopped={isDefeated} />;
  // Unmarked: only the click finds it
  if (ent.id === 'hollow') return <div className="w-[26cqw] h-[22cqw]" />;
  if (ent.id.startsWith('raft_')) return isDefeated ? null : <RaftFrame />;
  if (ent.id.startsWith('trunk_')) return isDefeated ? null : <Driftwood />;
  if (!kind) {
    if (ent.isGatekeeper || isGoal) return undefined;
    // On this large map the villagers must not look smaller than their goods
    return <SpriteIcon id={entitySpriteId} spriteSrc={entitySpriteSrc} emoji={ent.emoji} sizeClassName="w-[1.7em] h-[1.7em]" />;
  }
  const Place = PLACES[kind];
  return <Place left={stockLeft ?? 0} />;
}
