import React from 'react';

/**
 * Rich procedural SVG Cove scenery, layered Plunge Pool caustics, and translucent waterfall curtain.
 */
export const WaterfallCoveBackground = () => (
  <svg
    className="absolute inset-0 w-full h-full pointer-events-none z-0"
    viewBox="0 0 100 150"
    preserveAspectRatio="none"
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="wc-cliff-grad" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#1e293b" />
        <stop offset="55%" stopColor="#334155" />
        <stop offset="100%" stopColor="#475569" />
      </linearGradient>
      <linearGradient id="wc-cove-moss" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#14532d" />
        <stop offset="45%" stopColor="#166534" />
        <stop offset="100%" stopColor="#3f6212" />
      </linearGradient>
      <radialGradient id="wc-pool-depth" cx="50%" cy="46%" r="52%">
        <stop offset="0%" stopColor="#0f172a" />
        <stop offset="28%" stopColor="#0e7490" />
        <stop offset="70%" stopColor="#0284c7" />
        <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.85" />
      </radialGradient>
      <linearGradient id="wc-gravel-bar" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#fde68a" />
        <stop offset="60%" stopColor="#d97706" />
        <stop offset="100%" stopColor="#92400e" />
      </linearGradient>
      <linearGradient id="wc-falls-curtain" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#bae6fd" stopOpacity="0.85" />
        <stop offset="55%" stopColor="#38bdf8" stopOpacity="0.58" />
        <stop offset="100%" stopColor="#e0f2fe" stopOpacity="0.82" />
      </linearGradient>
      <linearGradient id="wc-outlet-stream" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#0284c7" />
        <stop offset="100%" stopColor="#0c4a6e" />
      </linearGradient>
    </defs>

    {/* Lush Cove Floor */}
    <rect x="0" y="0" width="100" height="150" fill="url(#wc-cove-moss)" />

    {/* Shore Gravel & Pebble Rim around Plunge Pool */}
    <ellipse cx="50" cy="84" rx="40" ry="38" fill="#a8a29e" opacity="0.48" />
    <ellipse cx="50" cy="83" rx="35" ry="34" fill="#d6d3d1" opacity="0.34" />

    {/* Southeast Gravel Sandbar (Damaged Raft Landing & Outlet) */}
    <path
      d="M 55 150 Q 62 118 76 112 Q 92 108 100 120 L 100 150 Z"
      fill="url(#wc-gravel-bar)"
      opacity="0.85"
    />

    {/* Downstream River Outlet Channel flowing bottom-right to the Open Sea */}
    <path
      d="M 56 114 C 66 122 72 136 80 150 L 96 150 C 90 132 82 118 68 108 Z"
      fill="url(#wc-outlet-stream)"
      opacity="0.92"
    />

    {/* Turquoise Plunge Pool Basin */}
    <ellipse cx="50" cy="82" rx="31" ry="30" fill="url(#wc-pool-depth)" />

    {/* Shallow Caustic Water Wave Loops */}
    <g className="animate-water-caustic" fill="none" stroke="#7dd3fc" strokeLinecap="round">
      <ellipse cx="50" cy="82" rx="25" ry="23" strokeWidth="0.9" strokeDasharray="7 9" opacity="0.5" />
      <ellipse cx="50" cy="82" rx="18" ry="16" strokeWidth="0.8" strokeDasharray="5 7" opacity="0.6" />
      <path d="M 32 78 Q 42 74 52 78 T 70 76" strokeWidth="1.1" opacity="0.45" />
      <path d="M 28 92 Q 40 88 53 93 T 73 90" strokeWidth="1.1" opacity="0.42" />
    </g>

    {/* Upper Granite Cliff Face & Waterfall Basin Crown */}
    <path
      d="M 0 0 L 100 0 L 100 40 L 69 40 Q 66 20 50 18 Q 34 20 31 40 L 0 40 Z"
      fill="url(#wc-cliff-grad)"
      stroke="#0f172a"
      strokeWidth="1.2"
    />
    {/* Wet cliff strata highlights */}
    <path d="M 4 22 Q 16 25 28 21" fill="none" stroke="#64748b" strokeWidth="1.4" opacity="0.6" />
    <path d="M 72 24 Q 84 20 96 25" fill="none" stroke="#64748b" strokeWidth="1.4" opacity="0.6" />

    {/* Shadowed Alcove Cave Archway Behind the Waterfall (Always hinted behind spray!) */}
    <path
      d="M 34 40 L 34 24 C 34 15 66 15 66 24 L 66 40 Z"
      fill="#090d16"
    />
    <path
      d="M 38 40 L 38 26 C 38 19 62 19 62 26 L 62 40 Z"
      fill="#1c1917"
    />
    {/* Subtle amber crystal & firefly glints visible behind the translucent water */}
    <g className="animate-cave-glint">
      <circle cx="48" cy="28" r="1.4" fill="#fbbf24" opacity="0.85" />
      <circle cx="56" cy="26" r="1.1" fill="#fde68a" opacity="0.75" />
      <circle cx="44" cy="33" r="0.9" fill="#38bdf8" opacity="0.65" />
    </g>

    {/* Narrow Mossy Side Ledge Leading Behind the Left Edge of the Falls */}
    <path
      d="M 21 44 Q 29 41 36 39 L 38 45 Q 30 48 23 50 Z"
      fill="#78716c"
      stroke="#292524"
      strokeWidth="0.7"
    />

    {/* Translucent Under-Layer Waterfall Ribbon */}
    <rect x="35" y="10" width="30" height="44" rx="4" fill="url(#wc-falls-curtain)" opacity="0.78" />
    {[38, 43, 48, 53, 58, 62].map((fx, idx) => (
      <line
        key={fx}
        x1={fx}
        y1="10"
        x2={fx}
        y2="54"
        stroke={idx % 2 === 0 ? '#e0f2fe' : '#bae6fd'}
        strokeWidth={idx % 2 === 0 ? '1.8' : '1.2'}
        strokeDasharray="10 14"
        opacity="0.78"
        className="animate-waterfall-streak"
        style={{ animationDelay: `${idx * -0.18}s` }}
      />
    ))}

    {/* Plunge Churn & Expanding Mist Rings at Base of Falls */}
    <g className="animate-mist-drift">
      <ellipse cx="50" cy="54" rx="14" ry="4.5" fill="#e0f2fe" opacity="0.78" />
      <ellipse cx="42" cy="55" rx="6" ry="3" fill="#f8fafc" opacity="0.65" />
      <ellipse cx="58" cy="55" rx="6" ry="3" fill="#f8fafc" opacity="0.65" />
    </g>
    <ellipse cx="50" cy="57" rx="19" ry="5.5" fill="none" stroke="#bae6fd" strokeWidth="1" opacity="0.55" />
  </svg>
);

export const WaterfallCurtainOverlay = ({
  zone2Unlocked,
  onCurtainClick
}: {
  zone2Unlocked: boolean;
  onCurtainClick?: (e: React.MouseEvent) => void;
}) => (
  <div
    data-testid="waterfall-curtain-overlay"
    data-parted={zone2Unlocked ? 'true' : 'false'}
    onClick={(!zone2Unlocked && onCurtainClick) ? onCurtainClick : undefined}
    className={`absolute transition-all duration-700 ${
      zone2Unlocked ? 'pointer-events-none opacity-30' : 'pointer-events-auto cursor-pointer hover:brightness-110'
    }`}
    style={{
      left: '34%',
      top: '7%',
      width: '32%',
      height: '29%',
      zIndex: 118
    }}
  >
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="w-full h-full overflow-visible">
      <defs>
        <linearGradient id="wc-curtain-veil" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#e0f2fe" stopOpacity="0.65" />
          <stop offset="60%" stopColor="#7dd3fc" stopOpacity="0.34" />
          <stop offset="100%" stopColor="#f0f9ff" stopOpacity="0.7" />
        </linearGradient>
      </defs>
      {/* When Zone 2 opens, part the falling curtain to reveal the Small Cave Alcove */}
      <g
        style={{
          transform: zone2Unlocked ? 'translateX(26px) scaleX(0.32)' : 'translateX(0px) scaleX(1)',
          transformOrigin: 'right center',
          transition: 'transform 650ms ease-out'
        }}
      >
        <rect x="6" y="0" width="88" height="92" rx="8" fill="url(#wc-curtain-veil)" />
        {[18, 34, 50, 66, 82].map((sx, idx) => (
          <line
            key={sx}
            x1={sx}
            y1="2"
            x2={sx}
            y2="92"
            stroke="#f8fafc"
            strokeWidth="3.2"
            strokeDasharray="16 20"
            strokeLinecap="round"
            opacity="0.65"
            className="animate-waterfall-streak"
            style={{ animationDelay: `${idx * -0.24}s` }}
          />
        ))}
      </g>
    </svg>
  </div>
);

export const CampIcon = () => (
  <div className="text-4xl sm:text-5xl drop-shadow-lg -translate-y-2 select-none">🧰</div>
);

export const WaterfallLedgeSVG = ({
  isDefeated,
  isSelected = false,
  isAnimating = false
}: {
  isDefeated: boolean;
  isSelected?: boolean;
  isAnimating?: boolean;
}) => {
  if (isDefeated) return null;
  return (
    <div
      data-testid="waterfall-ledge-prop"
      className={`relative w-12 h-10 flex items-center justify-center transition-transform ${
        isAnimating ? 'animate-troll-mad' : isSelected ? 'scale-110' : ''
      }`}
    >
      <svg viewBox="0 0 80 60" className="w-full h-full drop-shadow-md">
        {/* Subtle wet mossy stepping stones leading behind the falls */}
        <ellipse cx="32" cy="40" rx="18" ry="8" fill="#57534e" stroke="#292524" strokeWidth="1.8" />
        <ellipse cx="52" cy="30" rx="14" ry="7" fill="#65a30d" stroke="#292524" strokeWidth="1.5" opacity="0.85" />
      </svg>
    </div>
  );
};

export const HiddenCavernSVG = ({
  isRevealed,
  isSelected = false,
  exitLabel = 'EXIT'
}: {
  isRevealed: boolean;
  isSelected?: boolean;
  exitLabel?: string;
}) => (
  <div
    data-testid="hidden-cavern-arch"
    className={`relative w-22 h-20 flex items-center justify-center transition-all duration-500 ${
      isSelected ? 'scale-110' : ''
    }`}
  >
    <svg viewBox="0 0 100 94" className="w-full h-full drop-shadow-2xl overflow-visible">
      {/* EXIT + downward arrow sign above the cave entrance */}
      <g data-testid="hidden-cavern-exit-sign" transform="translate(50, 8)">
        <rect x="-26" y="-8" width="52" height="19" rx="5" fill="#78350f" stroke="#fde68a" strokeWidth="1.8" />
        <text x="-6" y="5" textAnchor="middle" fontSize="9.5" fill="#fef3c7" fontWeight="900" letterSpacing="0.8">
          {exitLabel.toUpperCase()}
        </text>
        <text x="16" y="5.5" textAnchor="middle" fontSize="10.5">⬇️</text>
      </g>

      <path
        d="M 16 88 L 16 44 C 16 20 84 20 84 44 L 84 88 Z"
        fill="#292524"
        stroke="#0f172a"
        strokeWidth="3"
      />
      <path
        d="M 26 88 L 26 48 C 26 30 74 30 74 48 L 74 88 Z"
        fill={isRevealed ? '#090d16' : '#020617'}
      />
      {isRevealed ? (
        <>
          <circle cx="50" cy="58" r="18" fill="#f59e0b" opacity="0.28" />
          <polygon points="36,66 41,52 46,66" fill="#38bdf8" opacity="0.85" />
          <polygon points="56,68 61,54 66,68" fill="#fbbf24" opacity="0.9" />
          <text x="50" y="79" textAnchor="middle" fontSize="14" fill="#fde68a" fontWeight="bold">
            ⬇️
          </text>
        </>
      ) : (
        <g className="animate-cave-glint">
          <circle cx="46" cy="56" r="3" fill="#fbbf24" opacity="0.85" />
          <circle cx="57" cy="51" r="2.2" fill="#fde68a" opacity="0.7" />
        </g>
      )}
    </svg>
  </div>
);

export const DamagedRaftOutletSVG = ({
  isRepaired,
  isSelected = false
}: {
  isRepaired: boolean;
  isSelected?: boolean;
}) => (
  <div
    data-testid="damaged-raft-outlet"
    className={`relative w-20 h-16 flex items-center justify-center transition-transform ${
      isSelected ? 'scale-110' : ''
    }`}
  >
    <svg viewBox="0 0 96 76" className="w-full h-full drop-shadow-xl overflow-visible">
      {/* Shallow shore water ripple */}
      <ellipse cx="48" cy="50" rx="38" ry="14" fill="#38bdf8" opacity="0.32" />
      <g transform={isRepaired ? 'rotate(0 48 40)' : 'rotate(-6 48 40)'}>
        {[18, 28, 38, 48].map((ly, idx) => {
          const brokenGap = !isRepaired && idx === 2;
          return (
            <rect
              key={ly}
              x={brokenGap ? 22 : 16}
              y={ly}
              width={brokenGap ? 44 : 64}
              height="8.5"
              rx="3"
              fill={idx % 2 === 0 ? '#92400e' : '#b45309'}
              stroke="#451a03"
              strokeWidth="1.8"
              opacity={brokenGap ? 0.55 : 1}
              strokeDasharray={brokenGap ? '6 4' : undefined}
            />
          );
        })}
        {isRepaired ? (
          <path
            d="M 28 16 L 28 58 M 68 16 L 68 58"
            stroke="#fcd34d"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
        ) : (
          <path
            d="M 28 16 L 26 36 M 66 42 L 70 58"
            stroke="#fde68a"
            strokeWidth="2.4"
            strokeDasharray="4 4"
            strokeLinecap="round"
          />
        )}
      </g>
    </svg>
  </div>
);
