import React from 'react';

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

export const RiverBackground = () => (
  <svg
    className="absolute inset-0 w-full h-full pointer-events-none z-0"
    viewBox="0 0 100 350"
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
        <stop offset="0%" stopColor="#1e3a2f" />
        <stop offset="100%" stopColor="#2f4f1c" />
      </linearGradient>
      <linearGradient id="rc-hill-slope" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#365314" />
        <stop offset="45%" stopColor="#4d7c0f" />
        <stop offset="80%" stopColor="#65a30d" />
        <stop offset="100%" stopColor="#84cc16" />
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

    {/* Base Biome Zones: North Woods (0..112) -> Hill Path (112..196) -> Village Market (196..272) -> Wild Fields (272..350) */}
    <rect x="0" y="0" width="100" height="112" fill="url(#rc-north-woods)" />
    <rect x="0" y="112" width="100" height="84" fill="#3f6212" />
    <rect x="0" y="196" width="100" height="76" fill="#65a30d" />
    <rect x="0" y="272" width="100" height="78" fill="#84cc16" />

    {/* Distinct Stone Retaining Steps & Hillside Cliff Ridges Separating Each Tier */}
    <path d="M 0 194 Q 30 186 58 192 T 86 190 L 86 200 Q 58 202 30 198 T 0 202 Z" fill="#57534e" opacity="0.72" />
    <path d="M 0 270 Q 32 263 64 269 T 88 267 L 88 276 Q 60 278 30 274 T 0 277 Z" fill="#78716c" opacity="0.68" />
    <path d="M 0 138 Q 28 128 56 135 T 86 131 L 86 144 Q 68 148 44 143 T 0 148 Z" fill="#365314" opacity="0.55" />

    {/* Snow-Capped Mountain Ridge at Top (Origin of the River) */}
    <rect x="0" y="0" width="100" height="30" fill="url(#rc-sky-mountain)" />
    <polygon points="-4,30 12,3 30,30" fill="#475569" stroke="#1e293b" strokeWidth="0.6" />
    <polygon points="5,14 12,3 19,14 15,16 12,13 9,16" fill="#f8fafc" />
    <polygon points="22,30 42,6 62,30" fill="#334155" stroke="#1e293b" strokeWidth="0.6" />
    <polygon points="34,17 42,6 50,17 46,19 42,16 38,19" fill="#e2e8f0" />
    <polygon points="54,30 75,5 96,30" fill="#475569" stroke="#1e293b" strokeWidth="0.6" />
    <polygon points="67,16 75,5 83,16 79,18 75,15 71,18" fill="#f1f5f9" />
    <polygon points="84,30 98,10 106,30" fill="#334155" />

    {/* a) Wild Fields Sunlit Meadow & Pasture Fence (Bottom Screen: y = 274..350) */}
    <ellipse cx="32" cy="316" rx="28" ry="22" fill="#a3e635" opacity="0.22" />
    <ellipse cx="62" cy="306" rx="18" ry="14" fill="#bef264" opacity="0.22" />
    <g stroke="#78350f" strokeWidth="0.8" opacity="0.55">
      <line x1="6" y1="278" x2="26" y2="274" />
      <line x1="48" y1="275" x2="74" y2="278" />
      {[8, 16, 24, 50, 59, 68].map((fx) => (
        <line key={fx} x1={fx} y1="272" x2={fx} y2="279" strokeWidth="1.1" />
      ))}
    </g>

    {/* b) Village Outskirts Market Plaza, Cobblestones, Well & Awning Stalls (y = 196..268) */}
    <ellipse cx="46" cy="234" rx="34" ry="26" fill="#d6d3d1" opacity="0.46" />
    <ellipse cx="46" cy="234" rx="29" ry="21" fill="#e7e5e4" opacity="0.34" />
    {/* Cobblestone hints */}
    <g fill="#a8a29e" opacity="0.42">
      <ellipse cx="36" cy="228" rx="3" ry="1.8" />
      <ellipse cx="52" cy="238" rx="3.5" ry="2" />
      <ellipse cx="43" cy="246" rx="3" ry="1.7" />
      <ellipse cx="61" cy="226" rx="2.8" ry="1.7" />
    </g>
    {/* Village Market Awning Stalls */}
    <g opacity="0.9">
      {/* Stall West */}
      <rect x="12" y="205" width="14" height="7" rx="1.2" fill="#dc2626" stroke="#7f1d1d" strokeWidth="0.6" />
      <rect x="16" y="205" width="3" height="7" fill="#fef3c7" />
      <rect x="22" y="205" width="3" height="7" fill="#fef3c7" />
      {/* Stall Center */}
      <rect x="40" y="212" width="15" height="7" rx="1.2" fill="#0284c7" stroke="#0c4a6e" strokeWidth="0.6" />
      <rect x="44" y="212" width="3.2" height="7" fill="#fef3c7" />
      <rect x="50" y="212" width="3.2" height="7" fill="#fef3c7" />
      {/* Stall East */}
      <rect x="61" y="229" width="14" height="7" rx="1.2" fill="#d97706" stroke="#78350f" strokeWidth="0.6" />
      <rect x="65" y="229" width="3" height="7" fill="#fef3c7" />
      <rect x="71" y="229" width="3" height="7" fill="#fef3c7" />
      {/* Village Stone Well */}
      <circle cx="37" cy="251" r="4.5" fill="#78716c" stroke="#44403c" strokeWidth="0.9" />
      <circle cx="37" cy="251" r="2.6" fill="#0369a1" />
    </g>

    {/* Coastal Sea Estuary & Sandy Shore at Bottom-Right */}
    <path
      d="M 73 350 Q 75 326 86 314 L 100 314 L 100 350 Z"
      fill="#fde68a"
      opacity="0.72"
    />
    <path
      d="M 76 350 Q 78 329 89 318 L 100 318 L 100 350 Z"
      fill="url(#rc-sea-estuary)"
    />

    {/* Rocky Gorge Banks framing the River */}
    <path
      d="M 7 24 C 7 58 9 88 14 106 C 28 111 74 111 87 115 C 92 162 92 250 93 350"
      fill="none"
      stroke="#78716c"
      strokeWidth="15"
      strokeLinecap="round"
      strokeLinejoin="round"
      opacity="0.65"
    />

    {/* Main River Flowing from Mountain Top -> Waterfall -> Gorge -> Sea */}
    <path
      d="M 10 22 C 9 56 10 88 14 107 C 28 113 74 112 88 117 C 92 168 92 255 93 350"
      fill="none"
      stroke="url(#rc-water-grad)"
      strokeWidth="11.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    {/* Animated Current Highlights */}
    <path
      d="M 10 22 C 9 56 10 88 14 107 C 28 113 74 112 88 117 C 92 168 92 255 93 350"
      fill="none"
      stroke="#bae6fd"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeDasharray="10 18"
      opacity="0.72"
      className="animate-river-flow"
    />

    {/* Mountain Spring Waterfall Splash */}
    <ellipse cx="10" cy="29" rx="5.5" ry="2.2" fill="#e0f2fe" opacity="0.82" />
    <ellipse cx="10.5" cy="56" rx="4.5" ry="1.8" fill="#bae6fd" opacity="0.65" />

    {/* Uphill Footpaths: Wild Fields -> Village Outskirts Market -> Hill Path -> Troll Bridge */}
    <g fill="none" stroke="#d97706" strokeWidth="3.2" strokeLinecap="round" opacity="0.4">
      <path d="M 16 315 Q 20 296 24 283 Q 27 265 28 242" />
      <path d="M 60 311 Q 56 286 52 259 Q 48 245 47 224" />
      <path d="M 28 242 Q 46 238 67 241" />
      <path d="M 47 224 Q 36 196 35 171 Q 49 156 61 143 Q 56 126 50 112" />
    </g>

    {/* Uphill Stone Trail Steps on Hill Path */}
    <g fill="#a8a29e" opacity="0.55">
      {[184, 176, 166, 152, 136, 126].map((sy, idx) => (
        <ellipse key={sy} cx={idx % 2 === 0 ? 41 : 54} cy={sy} rx="3.4" ry="1.4" />
      ))}
    </g>

    {/* North Woods Trails -> Timber Pines & Downstream Raft Dock */}
    <g fill="none" stroke="#a16207" strokeWidth="2.8" strokeLinecap="round" opacity="0.38">
      <path d="M 50 96 Q 47 84 45 77 Q 34 78 24 80" />
      <path d="M 45 77 Q 63 75 81 84" />
      <path d="M 45 77 Q 47 56 49 46 Q 34 45 22 52" />
      <path d="M 49 46 Q 66 47 74 49" />
    </g>

    {/* Wooden Raft Dock Pier jutting from North Bank (81, 25) down to River Edge */}
    <g>
      <rect x="77" y="87" width="9" height="17" rx="1" fill="#78350f" stroke="#451a03" strokeWidth="0.6" />
      {[90, 94, 98, 102].map((py) => (
        <line key={py} x1="77" y1={py} x2="86" y2={py} stroke="#92400e" strokeWidth="0.7" />
      ))}
    </g>
  </svg>
);

export const CampIcon = () => (
  <div className="w-14 h-14 sm:w-16 sm:h-16 -translate-y-2 select-none drop-shadow-lg" aria-label="Village Hut">
    <svg viewBox="0 0 80 80" className="w-full h-full overflow-visible">
      <ellipse cx="40" cy="70" rx="28" ry="6" fill="#14532d" opacity="0.38" />
      {/* Chimney & gentle smoke */}
      <rect x="52" y="14" width="8" height="18" rx="1.5" fill="#78716c" stroke="#292524" strokeWidth="2" />
      <circle cx="56" cy="9" r="3" fill="#e7e5e4" opacity="0.75" />
      <circle cx="59" cy="4" r="2.2" fill="#f5f5f4" opacity="0.55" />
      {/* Timber & plaster cottage walls */}
      <rect x="18" y="38" width="44" height="30" rx="3" fill="#fef3c7" stroke="#451a03" strokeWidth="2.2" />
      {/* Timber framing beams */}
      <line x1="18" y1="48" x2="62" y2="48" stroke="#78350f" strokeWidth="2" />
      {/* Wooden arched doorway */}
      <path d="M 27 68 L 27 52 C 27 46 39 46 39 52 L 39 68 Z" fill="#92400e" stroke="#451a03" strokeWidth="2" />
      <circle cx="36" cy="59" r="1.4" fill="#fde68a" />
      {/* Warm glowing window */}
      <rect x="44" y="51" width="12" height="10" rx="2" fill="#fbbf24" stroke="#451a03" strokeWidth="1.8" />
      <line x1="50" y1="51" x2="50" y2="61" stroke="#451a03" strokeWidth="1.4" />
      <line x1="44" y1="56" x2="56" y2="56" stroke="#451a03" strokeWidth="1.4" />
      {/* Cozy thatched/shingled pitched roof */}
      <path d="M 10 42 L 40 16 L 70 42 L 64 45 L 40 24 L 16 45 Z" fill="#b45309" stroke="#451a03" strokeWidth="2.2" strokeLinejoin="round" />
      <polygon points="14,41 40,18 66,41" fill="#d97706" stroke="#451a03" strokeWidth="2" strokeLinejoin="round" />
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
