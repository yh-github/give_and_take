import React from 'react';

export const BridgeSVG = () => (
  <svg
    className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 w-28 h-40 -z-10 drop-shadow-lg"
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
  </svg>
);

export const RiverBackground = () => (
  <svg
    className="absolute inset-0 w-full h-full pointer-events-none z-0"
    viewBox="0 0 100 200"
    preserveAspectRatio="none"
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="rc-sky-mountain" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#334155" />
        <stop offset="50%" stopColor="#1e293b" />
        <stop offset="100%" stopColor="#14532d" stopOpacity="0" />
      </linearGradient>
      <linearGradient id="rc-north-woods" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#1e3a2f" />
        <stop offset="100%" stopColor="#365314" />
      </linearGradient>
      <linearGradient id="rc-south-meadow" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#4d7c0f" />
        <stop offset="100%" stopColor="#65a30d" />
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

    {/* Base Biome Zones: North Woods (top half) & South Village Meadow (bottom half) */}
    <rect x="0" y="0" width="100" height="104" fill="url(#rc-north-woods)" />
    <rect x="0" y="104" width="100" height="96" fill="url(#rc-south-meadow)" />

    {/* Snow-Capped Mountain Ridge at Top (Origin of the River) */}
    <rect x="0" y="0" width="100" height="24" fill="url(#rc-sky-mountain)" />
    <polygon points="-4,26 12,2 30,26" fill="#475569" stroke="#1e293b" strokeWidth="0.6" />
    <polygon points="5,11 12,2 19,11 15,13 12,10 9,13" fill="#f8fafc" />
    <polygon points="22,26 42,5 62,26" fill="#334155" stroke="#1e293b" strokeWidth="0.6" />
    <polygon points="34,14 42,5 50,14 46,16 42,13 38,16" fill="#e2e8f0" />
    <polygon points="54,26 75,4 96,26" fill="#475569" stroke="#1e293b" strokeWidth="0.6" />
    <polygon points="67,13 75,4 83,13 79,15 75,12 71,15" fill="#f1f5f9" />
    <polygon points="84,26 98,8 106,26" fill="#334155" />

    {/* Coastal Sea Estuary & Sandy Shore at Bottom-Right */}
    <path
      d="M 73 200 Q 75 180 86 172 L 100 172 L 100 200 Z"
      fill="#fde68a"
      opacity="0.7"
    />
    <path
      d="M 76 200 Q 78 183 89 175 L 100 175 L 100 200 Z"
      fill="url(#rc-sea-estuary)"
    />

    {/* Rocky Gorge Banks framing the River */}
    <path
      d="M 7 14 C 7 50 9 82 14 96 C 28 101 74 101 87 104 C 92 126 92 160 93 200"
      fill="none"
      stroke="#78716c"
      strokeWidth="15"
      strokeLinecap="round"
      strokeLinejoin="round"
      opacity="0.65"
    />

    {/* Main River Flowing from Mountain Top -> Waterfall -> Gorge -> Sea */}
    <path
      d="M 10 12 C 9 48 10 82 14 97 C 28 103 74 102 88 106 C 92 132 92 162 93 200"
      fill="none"
      stroke="url(#rc-water-grad)"
      strokeWidth="11.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    {/* Animated Current Highlights */}
    <path
      d="M 10 12 C 9 48 10 82 14 97 C 28 103 74 102 88 106 C 92 132 92 162 93 200"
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
    <ellipse cx="10" cy="24" rx="5.5" ry="2.2" fill="#e0f2fe" opacity="0.8" />
    <ellipse cx="10.5" cy="48" rx="4.5" ry="1.8" fill="#bae6fd" opacity="0.65" />

    {/* Village Dirt Footpaths (South Bank) */}
    <g fill="none" stroke="#d97706" strokeWidth="3.2" strokeLinecap="round" opacity="0.34">
      <path d="M 36 180 Q 38 158 41 154 Q 48 136 50 112" />
      <path d="M 36 180 Q 22 176 15 174" />
      <path d="M 36 180 Q 52 172 63 168" />
      <path d="M 41 154 Q 24 152 16 152" />
      <path d="M 41 154 Q 60 148 74 134" />
    </g>

    {/* North Woods Trails -> Timber Pine & Downstream Raft Dock */}
    <g fill="none" stroke="#a16207" strokeWidth="2.8" strokeLinecap="round" opacity="0.36">
      <path d="M 50 92 Q 48 80 46 74 Q 36 75 25 76" />
      <path d="M 46 74 Q 64 72 81 82" />
      <path d="M 46 74 Q 48 52 50 42 Q 35 44 27 44" />
      <path d="M 50 42 Q 66 43 74 44" />
    </g>

    {/* Wooden Raft Dock Pier jutting toward the Downstream River Bend (81, 41) */}
    <g>
      <rect x="77" y="83" width="9" height="12" rx="1" fill="#78350f" stroke="#451a03" strokeWidth="0.6" />
      {[85, 88, 91, 94].map((py) => (
        <line key={py} x1="77" y1={py} x2="86" y2={py} stroke="#92400e" strokeWidth="0.7" />
      ))}
    </g>
  </svg>
);

export const CampIcon = () => (
  <div className="text-5xl sm:text-6xl drop-shadow-lg -translate-y-3 select-none">⛺</div>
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
