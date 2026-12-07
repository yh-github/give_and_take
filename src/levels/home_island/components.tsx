import React from 'react';

export const HomeIslandBackground = () => (
  <svg
    className="absolute inset-0 w-full h-full pointer-events-none z-0"
    viewBox="0 0 100 100"
    preserveAspectRatio="none"
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="home-sea-grad" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#0e7490" />
        <stop offset="65%" stopColor="#0891b2" />
        <stop offset="100%" stopColor="#22d3ee" />
      </linearGradient>
      <linearGradient id="home-sand-grad" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#fde68a" />
        <stop offset="100%" stopColor="#f59e0b" stopOpacity="0.45" />
      </linearGradient>
      <radialGradient id="home-meadow-grad" cx="50%" cy="58%" r="45%">
        <stop offset="0%" stopColor="#84cc16" stopOpacity="0.48" />
        <stop offset="70%" stopColor="#4d7c0f" stopOpacity="0.32" />
        <stop offset="100%" stopColor="#365314" stopOpacity="0" />
      </radialGradient>
    </defs>

    {/* Tropical Lagoon Sea at top */}
    <rect x="0" y="0" width="100" height="27" fill="url(#home-sea-grad)" />
    <path
      d="M -5 25 Q 15 21 35 25 T 75 25 T 105 25 L 105 29 L -5 29 Z"
      fill="#cffafe"
      opacity="0.55"
    />
    <path
      d="M 8 10 Q 18 7 28 10 M 68 12 Q 78 9 88 12 M 34 6 Q 42 4 50 6"
      fill="none"
      stroke="#a5f3fc"
      strokeWidth="0.7"
      strokeLinecap="round"
      opacity="0.65"
    />

    {/* Sandy Shoreline Arc */}
    <path
      d="M -5 27 Q 22 23 50 26 Q 78 23 105 27 L 105 38 Q 50 32 -5 38 Z"
      fill="url(#home-sand-grad)"
      opacity="0.75"
    />

    {/* Lush Island Meadow Glow */}
    <ellipse cx="50" cy="58" rx="44" ry="30" fill="url(#home-meadow-grad)" />

    {/* Warm Sandy Footpaths connecting Camp -> Villagers -> Pier */}
    <g fill="none" stroke="#eab308" strokeWidth="2.4" strokeLinecap="round" opacity="0.32">
      <path d="M 50 84 Q 50 56 50 26" />
      <path d="M 50 84 Q 32 72 15 63" />
      <path d="M 50 84 Q 68 72 85 63" />
      <path d="M 15 63 Q 16 50 18 40" />
      <path d="M 85 63 Q 84 50 82 40" />
      <path d="M 50 62 Q 40 56 32 50" />
      <path d="M 50 62 Q 60 56 68 50" />
    </g>

    {/* Wooden Pier & Raft Frame at (50, 21) */}
    <rect x="46.5" y="18" width="7" height="12" rx="0.8" fill="#78350f" stroke="#451a03" strokeWidth="0.5" />
    {[19.5, 21.5, 23.5, 25.5, 27.5].map((py) => (
      <line key={py} x1="46.5" y1={py} x2="53.5" y2={py} stroke="#92400e" strokeWidth="0.6" />
    ))}
    <circle cx="46.5" cy="18.5" r="0.7" fill="#451a03" />
    <circle cx="53.5" cy="18.5" r="0.7" fill="#451a03" />
    <circle cx="46.5" cy="29.5" r="0.7" fill="#451a03" />
    <circle cx="53.5" cy="29.5" r="0.7" fill="#451a03" />
  </svg>
);

export const HomeIslandCampIcon = () => (
  <div className="text-5xl sm:text-6xl drop-shadow-lg -translate-y-3 select-none">🏕️</div>
);
