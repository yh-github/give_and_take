import React from 'react';
import type { ProceduralGeometry } from '../../types/index.ts';
import { DEFAULT_HOME_VILLAGE_LAYOUT } from './data.ts';

export const BridgeSVG = ({
  isBlocking = true,
  isAlerting = false
}: {
  isBlocking?: boolean;
  isAlerting?: boolean;
} = {}) => (
  <svg
    data-testid="river-bridge-prop"
    data-blocking={isBlocking ? 'true' : 'false'}
    className={`absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 w-[16cqw] h-[28cqw] min-w-24 min-h-36 -z-10 drop-shadow-lg ${
      isAlerting ? 'animate-troll-mad' : ''
    }`}
    viewBox="0 0 80 120"
    aria-hidden="true"
  >
    {/* Stone abutments on both banks */}
    <rect x="6" y="4" width="68" height="14" rx="4" fill="#57534e" stroke="#292524" strokeWidth="2" />
    <rect x="6" y="102" width="68" height="14" rx="4" fill="#57534e" stroke="#292524" strokeWidth="2" />

    {/* Timber & stone bridge deck */}
    <rect x="14" y="12" width="52" height="96" rx="4" fill="#78716c" stroke="#44403c" strokeWidth="2" />
    {[20, 34, 48, 62, 76, 90].map((y) => (
      <rect
        key={y}
        x="17"
        y={y}
        width="46"
        height="10"
        rx="1.5"
        fill="#a8a29e"
        stroke="#57534e"
        strokeWidth="1"
      />
    ))}

    {/* Low stone parapets & corner posts */}
    <rect x="10" y="10" width="7" height="100" rx="3" fill="#44403c" stroke="#1c1917" strokeWidth="1.5" />
    <rect x="63" y="10" width="7" height="100" rx="3" fill="#44403c" stroke="#1c1917" strokeWidth="1.5" />
    <circle cx="13.5" cy="12" r="5" fill="#78716c" stroke="#292524" strokeWidth="1.5" />
    <circle cx="66.5" cy="12" r="5" fill="#78716c" stroke="#292524" strokeWidth="1.5" />
    <circle cx="13.5" cy="108" r="5" fill="#78716c" stroke="#292524" strokeWidth="1.5" />
    <circle cx="66.5" cy="108" r="5" fill="#78716c" stroke="#292524" strokeWidth="1.5" />

    {/* Visual Toll Barrier Boom when the Bridge Troll is blocking passage */}
    {isBlocking && (
      <g data-testid="troll-toll-barrier">
        <rect x="7" y="80" width="66" height="8" rx="3" fill="#dc2626" stroke="#450a0a" strokeWidth="1.8" />
        {[12, 26, 40, 54, 64].map((sx) => (
          <polygon
            key={sx}
            points={`${sx},81 ${sx + 6},81 ${sx + 3},87 ${sx - 3},87`}
            fill="#fef2f2"
          />
        ))}
        <circle cx="40" cy="84" r="8" fill="#991b1b" stroke="#fecaca" strokeWidth="1.6" />
        <text x="40" y="88" textAnchor="middle" fontSize="10">🚫</text>
      </g>
    )}
  </svg>
);

export const RiverBackground = ({ geometry }: { geometry?: ProceduralGeometry | null } = {}) => {
  const layout = geometry?.homeVillageLayout || DEFAULT_HOME_VILLAGE_LAYOUT;
  const vh = Number((layout.screens * 100).toFixed(2));
  const rY = Number((layout.riverCenterS * 100).toFixed(2));
  const rTopY = rY - 12;
  const rBotY = rY + 13;
  const marketTopY = Number((layout.marketStartS * 100).toFixed(2));
  const fieldsTopY = Number((layout.fieldsStartS * 100).toFixed(2));
  const dockY = Number((layout.dockS * 100).toFixed(2));
  const nBendY = Math.max(38, Number((layout.northScreens * 55).toFixed(2)));
  const bridgeCenterY = Number((layout.bridgeS * 100).toFixed(2));

  // Main winding river centerline: NW mountain falls -> pine valley bend -> SE bridge gorge -> East dock bend -> Southern estuary
  const riverPathD = `M 10 22 C 9 ${nBendY * 0.6}, 12 ${nBendY}, 18 ${rTopY - 8} C 26 ${rY + 2}, 40 ${rY}, 50 ${rY} C 64 ${rY}, 78 ${rY - 4}, 88 ${rY + 10} C 92 ${marketTopY - 18}, 92 ${fieldsTopY - 12}, 93 ${vh}`;
  const riverStoneBankD = `M 8 24 C 7 ${nBendY * 0.6}, 11 ${nBendY}, 17 ${rTopY - 9} C 26 ${rY + 1}, 40 ${rY - 1}, 50 ${rY - 1} C 64 ${rY - 1}, 79 ${rY - 5}, 87 ${rY + 9} C 92 ${marketTopY - 18}, 92 ${fieldsTopY - 12}, 93 ${vh}`;

  return (
    <svg
      className="absolute inset-0 w-full h-full pointer-events-none z-0"
      viewBox={`0 0 100 ${vh}`}
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="rc-sky-mountain" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#334155" />
          <stop offset="55%" stopColor="#1e293b" />
          <stop offset="100%" stopColor="#14532d" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="rc-north-woods" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#1a3428" />
          <stop offset="100%" stopColor="#2f521d" />
        </linearGradient>
        <linearGradient id="rc-water-grad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#7dd3fc" />
          <stop offset="35%" stopColor="#0284c7" />
          <stop offset="80%" stopColor="#0369a1" />
          <stop offset="100%" stopColor="#0e7490" />
        </linearGradient>
        <linearGradient id="rc-sea-estuary" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#0284c7" />
          <stop offset="100%" stopColor="#0c4a6e" />
        </linearGradient>
      </defs>

      {/* Base Biome Zones dynamically scaled per difficulty preset */}
      <rect x="0" y="0" width="100" height={rBotY} fill="url(#rc-north-woods)" />
      <rect x="0" y={rBotY} width="100" height={Math.max(10, marketTopY - rBotY)} fill="#3f6212" />
      <rect x="0" y={marketTopY} width="100" height={Math.max(10, fieldsTopY - marketTopY)} fill="#65a30d" />
      <rect x="0" y={fieldsTopY} width="100" height={Math.max(10, vh - fieldsTopY)} fill="#84cc16" />

      {/* Mossy Forest Clearings in expanded Zone 2 */}
      <ellipse cx="48" cy={nBendY * 0.8} rx="22" ry="14" fill="#365314" opacity="0.35" />
      {layout.northScreens >= 1.3 && (
        <ellipse cx="52" cy={rY - 38} rx="24" ry="15" fill="#3f6212" opacity="0.32" />
      )}

      {/* Distinct Stone Retaining Steps & Hillside Cliff Ridges Separating Each South Tier */}
      <path d={`M 0 ${marketTopY - 2} Q 30 ${marketTopY - 9} 58 ${marketTopY - 3} T 86 ${marketTopY - 5} L 86 ${marketTopY + 5} Q 58 ${marketTopY + 7} 30 ${marketTopY + 3} T 0 ${marketTopY + 6} Z`} fill="#57534e" opacity="0.72" />
      <path d={`M 0 ${fieldsTopY - 2} Q 32 ${fieldsTopY - 9} 64 ${fieldsTopY - 3} T 88 ${fieldsTopY - 5} L 88 ${fieldsTopY + 4} Q 60 ${fieldsTopY + 6} 30 ${fieldsTopY + 2} T 0 ${fieldsTopY + 5} Z`} fill="#78716c" opacity="0.68" />
      <path d={`M 0 ${rBotY + 20} Q 28 ${rBotY + 12} 56 ${rBotY + 18} T 86 ${rBotY + 14} L 86 ${rBotY + 26} Q 68 ${rBotY + 30} 44 ${rBotY + 25} T 0 ${rBotY + 30} Z`} fill="#365314" opacity="0.52" />

      {/* Snow-Capped Mountain Ridge at Top (Origin of the River) */}
      <rect x="0" y="0" width="100" height="30" fill="url(#rc-sky-mountain)" />
      <polygon points="-4,30 12,3 30,30" fill="#475569" stroke="#1e293b" strokeWidth="0.6" />
      <polygon points="5,14 12,3 19,14 15,16 12,13 9,16" fill="#f8fafc" />
      <polygon points="22,30 42,6 62,30" fill="#334155" stroke="#1e293b" strokeWidth="0.6" />
      <polygon points="34,17 42,6 50,17 46,19 42,16 38,19" fill="#e2e8f0" />
      <polygon points="54,30 75,5 96,30" fill="#475569" stroke="#1e293b" strokeWidth="0.6" />
      <polygon points="67,16 75,5 83,16 79,18 75,15 71,18" fill="#f1f5f9" />
      <polygon points="84,30 98,10 106,30" fill="#334155" />

      {/* a) Orchard & Wild Fields Sunlit Meadow, Tilled Farm Rows & Pasture Fence */}
      <ellipse cx="30" cy={fieldsTopY + (vh - fieldsTopY) * 0.56} rx="26" ry="20" fill="#a3e635" opacity="0.22" />
      <g fill="#78350f" opacity="0.24">
        {[0.38, 0.45, 0.52].map((r) => (
          <rect key={r} x="54" y={fieldsTopY + (vh - fieldsTopY) * r} width="20" height="2.4" rx="1" />
        ))}
      </g>
      <g stroke="#78350f" strokeWidth="0.8" opacity="0.55">
        <line x1="6" y1={fieldsTopY + 6} x2="26" y2={fieldsTopY + 2} />
        <line x1="48" y1={fieldsTopY + 3} x2="74" y2={fieldsTopY + 6} />
        {[8, 16, 24, 50, 59, 68].map((fx) => (
          <line key={fx} x1={fx} y1={fieldsTopY} x2={fx} y2={fieldsTopY + 7} strokeWidth="1.1" />
        ))}
      </g>

      {/* Village Irrigation Creek feeding Orchard & Pasture from Eastern Bend */}
      <path
        d={`M 88 ${marketTopY - 8} Q 80 ${marketTopY + 18}, 78 ${fieldsTopY + 14} T 84 ${fieldsTopY + 46}`}
        fill="none"
        stroke="#0284c7"
        strokeWidth="3.2"
        strokeLinecap="round"
        opacity="0.72"
      />
      <path
        d={`M 88 ${marketTopY - 8} Q 80 ${marketTopY + 18}, 78 ${fieldsTopY + 14} T 84 ${fieldsTopY + 46}`}
        fill="none"
        stroke="#bae6fd"
        strokeWidth="0.9"
        strokeDasharray="4 7"
        opacity="0.7"
        className="animate-river-flow"
      />

      {/* b) Home Village Market Plaza & Cobblestones */}
      <ellipse cx="47" cy={marketTopY + (fieldsTopY - marketTopY) * 0.5} rx="35" ry="26" fill="#d6d3d1" opacity="0.48" />
      <ellipse cx="47" cy={marketTopY + (fieldsTopY - marketTopY) * 0.5} rx="29" ry="21" fill="#e7e5e4" opacity="0.34" />
      <g fill="#a8a29e" opacity="0.44">
        <ellipse cx="36" cy={marketTopY + 26} rx="3" ry="1.8" />
        <ellipse cx="53" cy={marketTopY + 36} rx="3.5" ry="2" />
        <ellipse cx="42" cy={marketTopY + 44} rx="3" ry="1.7" />
        <ellipse cx="62" cy={marketTopY + 24} rx="2.8" ry="1.7" />
      </g>
      <circle cx="38" cy={marketTopY + (fieldsTopY - marketTopY) * 0.72} r="4.5" fill="#78716c" stroke="#44403c" strokeWidth="0.9" />
      <circle cx="38" cy={marketTopY + (fieldsTopY - marketTopY) * 0.72} r="2.6" fill="#0369a1" />

      {/* Coastal Sea Estuary & Sandy Shore at Bottom-Right */}
      <path
        d={`M 73 ${vh} Q 75 ${vh - 24} 86 ${vh - 36} L 100 ${vh - 36} L 100 ${vh} Z`}
        fill="#fde68a"
        opacity="0.74"
      />
      <path
        d={`M 76 ${vh} Q 78 ${vh - 21} 89 ${vh - 32} L 100 ${vh - 32} L 100 ${vh} Z`}
        fill="url(#rc-sea-estuary)"
      />

      {/* Rocky Gorge Banks framing the Curved River */}
      <path
        d={riverStoneBankD}
        fill="none"
        stroke="#78716c"
        strokeWidth="15.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity="0.65"
      />

      {/* Main Living River Flowing NW Waterfall -> Bridge Gorge -> Eastern Bend -> Sea */}
      <path
        d={riverPathD}
        fill="none"
        stroke="url(#rc-water-grad)"
        strokeWidth="11.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d={riverPathD}
        fill="none"
        stroke="#bae6fd"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray="10 18"
        opacity="0.74"
        className="animate-river-flow"
      />

      {/* Floating Leaves & Whitewater Foam Eddies */}
      <g opacity="0.82">
        <ellipse cx="10" cy="29" rx="5.5" ry="2.2" fill="#e0f2fe" />
        <ellipse cx="14" cy={nBendY} rx="4.2" ry="1.6" fill="#bae6fd" opacity="0.75" />
        <ellipse cx="38" cy={rY + 2} rx="4.2" ry="1.5" fill="#e0f2fe" opacity="0.62" />
        <ellipse cx="64" cy={rY + 1} rx="4.2" ry="1.5" fill="#e0f2fe" opacity="0.62" />
        <ellipse cx="28" cy={rY - 2} rx="1.4" ry="0.8" fill="#84cc16" transform={`rotate(22 28 ${rY - 2})`} />
        <ellipse cx="72" cy={rY - 1} rx="1.4" ry="0.8" fill="#f59e0b" transform={`rotate(-18 72 ${rY - 1})`} />
        <ellipse cx="90" cy={marketTopY + 12} rx="1.3" ry="0.7" fill="#bef264" transform={`rotate(35 90 ${marketTopY + 12})`} />
      </g>

      {/* Uphill Footpaths: Wild Fields -> Market -> Hill Path -> Troll Bridge */}
      <g fill="none" stroke="#d97706" strokeWidth="3.2" strokeLinecap="round" opacity="0.38">
        <path d={`M 24 ${fieldsTopY + 24} Q 25 ${fieldsTopY} 24 ${marketTopY + 34}`} />
        <path d={`M 63 ${fieldsTopY + 20} Q 58 ${fieldsTopY - 4} 52 ${marketTopY + 36}`} />
        <path d={`M 24 ${marketTopY + 34} Q 46 ${marketTopY + 28} 69 ${marketTopY + 26}`} />
        <path d={`M 48 ${marketTopY + 20} Q 35 ${rBotY + 36} 35 ${rBotY + 24} Q 52 ${rBotY + 15} 62 ${rBotY + 10} Q 54 ${bridgeCenterY + 14} 50 ${bridgeCenterY}`} />
      </g>

      {/* North Woods Footpath Winding Toward Eastern Raft Dock */}
      <g fill="none" stroke="#a16207" strokeWidth="2.8" strokeLinecap="round" opacity="0.38">
        <path d={`M 50 ${rTopY - 6} Q 44 ${rTopY - 22} 36 ${nBendY} Q 56 ${rTopY - 26} 78 ${dockY + 4}`} />
      </g>

      {/* Wooden Raft Dock Pier jutting from North Bank down to River Edge */}
      <g>
        <rect x="76" y={dockY + 2} width="9" height="17" rx="1" fill="#78350f" stroke="#451a03" strokeWidth="0.6" />
        {[4, 8, 12, 15].map((dy) => (
          <line key={dy} x1="76" y1={dockY + dy} x2="85" y2={dockY + dy} stroke="#92400e" strokeWidth="0.7" />
        ))}
      </g>
    </svg>
  );
};

export const CampIcon = () => (
  <div className="w-20 h-20 sm:w-24 sm:h-24 -translate-y-2 select-none drop-shadow-lg" aria-label="Hero Cottage">
    <img
      src="./sprites/hero_cottage.png"
      alt="Hero Cottage"
      className="w-full h-full object-contain pointer-events-none"
      draggable={false}
    />
  </div>
);

export const OrchardTreeSVG = ({
  isPicked = false,
  isSelected = false,
  isAnimating = false
}: {
  isPicked?: boolean;
  isSelected?: boolean;
  isAnimating?: boolean;
}) => (
  <div
    data-testid="orchard-apple-tree"
    data-picked={isPicked ? 'true' : 'false'}
    className={`relative w-16 h-16 sm:w-20 sm:h-20 flex items-center justify-center transition-all ${
      isPicked ? 'opacity-80 saturate-75 brightness-90 pointer-events-none' : isAnimating ? 'animate-troll-mad' : isSelected ? 'scale-110' : ''
    }`}
  >
    <img
      src="./sprites/apple_tree.png"
      alt="Orchard Apple Tree"
      className="w-full h-full object-contain drop-shadow-md pointer-events-none"
      draggable={false}
    />
  </div>
);

export const SignpostSVG = ({ kind }: { kind: 'fields' | 'bridge' }) => (
  <div
    data-testid={`village-sign-${kind}`}
    className="relative w-14 h-16 sm:w-16 sm:h-18 select-none drop-shadow-md pointer-events-none"
    aria-label={kind === 'fields' ? 'Fields Downhill Sign' : 'Bridge Uphill Sign'}
  >
    <svg viewBox="0 0 64 72" className="w-full h-full overflow-visible">
      <ellipse cx="32" cy="64" rx="14" ry="4" fill="#14532d" opacity="0.35" />
      <rect x="28" y="26" width="8" height="38" rx="2" fill="#78350f" stroke="#451a03" strokeWidth="2" />
      <rect x="6" y="10" width="52" height="24" rx="5" fill="#d97706" stroke="#451a03" strokeWidth="2.2" />
      <rect x="9" y="13" width="46" height="18" rx="3" fill="#fef3c7" stroke="#b45309" strokeWidth="1" />
      <text x="23" y="27" textAnchor="middle" fontSize="14">
        {kind === 'fields' ? '🍎' : '🌉'}
      </text>
      <text x="43" y="27" textAnchor="middle" fontSize="14">
        {kind === 'fields' ? '⬇️' : '⬆️'}
      </text>
    </svg>
  </div>
);

export interface TimberTreeSVGProps {
  isDefeated: boolean;
  isSelected?: boolean;
  isAnimating?: boolean;
}

export const TimberTreeSVG = ({
  isDefeated,
  isSelected = false,
  isAnimating = false
}: TimberTreeSVGProps) => {
  if (isDefeated) {
    return (
      <div
        data-testid="chopped-timber-log"
        className="relative w-14 h-14 sm:w-16 sm:h-16 flex items-center justify-center pointer-events-none"
      >
        <svg viewBox="0 0 80 80" className="w-full h-full drop-shadow-md">
          {/* Cut stump */}
          <path d="M 14 60 L 18 42 L 32 42 L 36 60 Q 25 65 14 60 Z" fill="#78350f" stroke="#451a03" strokeWidth="2" />
          <ellipse cx="25" cy="42" rx="7" ry="3.2" fill="#fde68a" stroke="#92400e" strokeWidth="1.5" />
          <ellipse cx="25" cy="42" rx="3.5" ry="1.5" fill="none" stroke="#d97706" strokeWidth="1" />
          {/* Freshly felled timber log beside stump */}
          <g transform="rotate(-10 52 56)">
            <rect x="34" y="48" width="36" height="14" rx="4" fill="#92400e" stroke="#451a03" strokeWidth="2" />
            <line x1="42" y1="52" x2="62" y2="52" stroke="#b45309" strokeWidth="1.5" strokeLinecap="round" />
            <ellipse cx="69" cy="55" rx="3.5" ry="7" fill="#fde68a" stroke="#78350f" strokeWidth="1.5" />
          </g>
        </svg>
      </div>
    );
  }

  return (
    <div
      data-testid="standing-timber-tree"
      className={`relative w-14 h-16 sm:w-16 sm:h-20 flex items-center justify-center transition-transform ${
        isAnimating ? 'animate-troll-mad' : isSelected ? 'scale-110' : ''
      }`}
    >
      <svg viewBox="0 0 80 96" className="w-full h-full drop-shadow-lg">
        {/* Ground shadow */}
        <ellipse cx="40" cy="86" rx="22" ry="6" fill="#052e16" opacity="0.35" />
        {/* Trunk */}
        <rect x="34" y="64" width="12" height="22" rx="2" fill="#78350f" stroke="#451a03" strokeWidth="2" />
        {/* Layered pine boughs */}
        <polygon points="40,34 12,70 68,70" fill="#15803d" stroke="#052e16" strokeWidth="2" strokeLinejoin="round" />
        <polygon points="40,18 17,52 63,52" fill="#16a34a" stroke="#052e16" strokeWidth="2" strokeLinejoin="round" />
        <polygon points="40,5 23,34 57,34" fill="#22c55e" stroke="#052e16" strokeWidth="2" strokeLinejoin="round" />
      </svg>
    </div>
  );
};

export type RiverRaftBuildStage = 'idle' | 'building' | 'boarding' | 'sailing';

export interface RaftDockSVGProps {
  buildStage: RiverRaftBuildStage;
  isDefeated: boolean;
  isSelected?: boolean;
}

export const RaftDockSVG = ({
  buildStage,
  isDefeated,
  isSelected = false
}: RaftDockSVGProps) => {
  const showBuiltLogs = buildStage !== 'idle' || isDefeated;
  const hideRaftBody = buildStage === 'sailing';

  return (
    <div
      data-testid="river-raft-dock"
      data-raft-stage={buildStage}
      className={`relative w-18 h-16 sm:w-20 sm:h-18 flex items-center justify-center transition-transform ${
        isSelected ? 'scale-110' : ''
      }`}
    >
      <svg viewBox="0 0 96 84" className="w-full h-full drop-shadow-xl overflow-visible">
        {/* Mooring bollard on shore */}
        <rect x="8" y="34" width="10" height="26" rx="3" fill="#78350f" stroke="#451a03" strokeWidth="2" />
        <circle cx="13" cy="34" r="5" fill="#92400e" stroke="#451a03" strokeWidth="1.5" />

        {!hideRaftBody && (
          <g transform="translate(22, 16)">
            {/* Dashed frame silhouette when still unbuilt */}
            {!showBuiltLogs && (
              <rect
                x="4"
                y="6"
                width="58"
                height="48"
                rx="6"
                fill="#0284c7"
                fillOpacity="0.22"
                stroke="#fde68a"
                strokeWidth="2.5"
                strokeDasharray="6 4"
              />
            )}

            {/* 4 Timber Logs snapping into place */}
            {showBuiltLogs && (
              <>
                {[8, 19, 30, 41].map((ly, idx) => (
                  <g
                    key={ly}
                    className={buildStage === 'building' ? 'animate-raft-log-snap' : ''}
                    style={buildStage === 'building' ? { animationDelay: `${idx * 220}ms` } : undefined}
                  >
                    <rect
                      x="4"
                      y={ly}
                      width="58"
                      height="9.5"
                      rx="3"
                      fill={idx % 2 === 0 ? '#92400e' : '#b45309'}
                      stroke="#451a03"
                      strokeWidth="1.8"
                    />
                    <ellipse cx="61" cy={ly + 4.75} rx="2" ry="4.2" fill="#fde68a" stroke="#78350f" strokeWidth="1" />
                  </g>
                ))}
                {/* Cross lashings + Rope tie */}
                <path
                  d="M 16 6 L 16 52 M 48 6 L 48 52 M 12 10 L 20 18 M 44 40 L 52 48"
                  fill="none"
                  stroke="#fcd34d"
                  strokeWidth="3.2"
                  strokeLinecap="round"
                  className={buildStage === 'building' ? 'animate-raft-rope-lash' : ''}
                  style={buildStage === 'building' ? { animationDelay: '920ms' } : undefined}
                />
                {/* Mooring line */}
                <path d="M -8 24 Q -1 30 6 24" fill="none" stroke="#fde68a" strokeWidth="2.2" strokeLinecap="round" />
              </>
            )}
          </g>
        )}
      </svg>
    </div>
  );
};

export const SailingRaftSVG = () => (
  <svg
    data-testid="sailing-raft-vessel"
    viewBox="0 0 84 64"
    className="w-20 h-16 drop-shadow-2xl"
    aria-hidden="true"
  >
    {/* Whitewater wake ripples */}
    <ellipse cx="42" cy="48" rx="34" ry="10" fill="#bae6fd" opacity="0.45" />
    {[10, 20, 30, 40].map((ly, idx) => (
      <rect
        key={ly}
        x="14"
        y={ly}
        width="56"
        height="9"
        rx="3"
        fill={idx % 2 === 0 ? '#92400e' : '#b45309'}
        stroke="#451a03"
        strokeWidth="1.8"
      />
    ))}
    <path
      d="M 25 8 L 25 50 M 59 8 L 59 50"
      stroke="#fcd34d"
      strokeWidth="3"
      strokeLinecap="round"
    />
  </svg>
);
