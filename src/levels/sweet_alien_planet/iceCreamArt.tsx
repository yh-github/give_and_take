import React from 'react';
import type { FlavorId, ToppingId } from './iceCreamLogic.ts';

/**
 * Placeholder SVG art for Sweet Alien World ice cream cones, scoops, and toppings.
 * Each flavor pairs a distinct color with a subtle texture/pattern for readability
 * and colorblind friendliness. Swap to final PNG sprites later inside this single file.
 */

export interface FlavorMeta {
  id: FlavorId;
  label: string;
  fill: string;
  shade: string;
  highlight: string;
}

export interface ToppingMeta {
  id: ToppingId;
  label: string;
}

export const FLAVOR_META: Record<FlavorId, FlavorMeta> = {
  strawberry: {
    id: 'strawberry',
    label: 'Strawberry',
    fill: '#f472b6',
    shade: '#db2777',
    highlight: '#fbcfe8'
  },
  chocolate: {
    id: 'chocolate',
    label: 'Chocolate',
    fill: '#78350f',
    shade: '#451a03',
    highlight: '#b45309'
  },
  vanilla: {
    id: 'vanilla',
    label: 'Vanilla',
    fill: '#fef3c7',
    shade: '#eab308',
    highlight: '#fffbeb'
  },
  mint: {
    id: 'mint',
    label: 'Mint',
    fill: '#6ee7b7',
    shade: '#059669',
    highlight: '#d1fae5'
  },
  blueberry: {
    id: 'blueberry',
    label: 'Blueberry',
    fill: '#818cf8',
    shade: '#4338ca',
    highlight: '#e0e7ff'
  },
  banana: {
    id: 'banana',
    label: 'Banana',
    fill: '#fde047',
    shade: '#ca8a04',
    highlight: '#fef9c3'
  }
};

export const TOPPING_META: Record<ToppingId, ToppingMeta> = {
  cherry: { id: 'cherry', label: 'Cherry' },
  sprinkles: { id: 'sprinkles', label: 'Sprinkles' },
  drizzle: { id: 'drizzle', label: 'Drizzle' },
  cookie_crumb: { id: 'cookie_crumb', label: 'Cookie' }
};

export interface ScoopSvgProps {
  flavor: FlavorId | 'wildcard';
  size?: number;
  className?: string;
  title?: string;
}

/**
 * Renders a single ice cream scoop (or a dashed `○` wildcard slot).
 */
export function ScoopSvg({ flavor, size = 32, className = '', title }: ScoopSvgProps) {
  if (flavor === 'wildcard') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 36 32"
        className={className}
        role="img"
        aria-label={title ?? 'Any flavor'}
        data-testid="scoop-wildcard"
      >
        <circle
          cx="18"
          cy="16"
          r="12"
          fill="rgba(255,255,255,0.45)"
          stroke="#78716c"
          strokeWidth="2.2"
          strokeDasharray="4 3"
        />
        <text
          x="18"
          y="20.5"
          textAnchor="middle"
          fontSize="13"
          fontWeight="800"
          fill="#78716c"
        >
          ?
        </text>
      </svg>
    );
  }

  const meta = FLAVOR_META[flavor];
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 32"
      className={className}
      role="img"
      aria-label={title ?? meta.label}
      data-testid={`scoop-${flavor}`}
    >
      {/* Main scoop dome */}
      <path
        d="M5 19 C5 9.5, 11 4, 18 4 C25 4, 31 9.5, 31 19 C31 23, 28 24.5, 25 23.5 C23 26, 20.5 26, 18 24.5 C15.5 26, 13 26, 11 23.5 C8 24.5, 5 23, 5 19 Z"
        fill={meta.fill}
        stroke={meta.shade}
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      {/* Glossy highlight */}
      <ellipse cx="12.5" cy="11.5" rx="3.5" ry="2.1" transform="rotate(-24 12.5 11.5)" fill={meta.highlight} opacity="0.85" />

      {/* Distinct texture cues per flavor (colorblind-friendly) */}
      {flavor === 'strawberry' && (
        <g fill="#be123c" opacity="0.7">
          <circle cx="15" cy="17" r="1.1" />
          <circle cx="22" cy="14" r="1.1" />
          <circle cx="24" cy="20" r="1" />
          <circle cx="11" cy="19" r="1" />
        </g>
      )}
      {flavor === 'chocolate' && (
        <g fill="#290f02" opacity="0.75">
          <rect x="13" y="15" width="3" height="2.2" rx="0.6" transform="rotate(-15 13 15)" />
          <rect x="20" y="12" width="2.8" height="2.2" rx="0.6" transform="rotate(20 20 12)" />
          <rect x="19" y="19" width="3.1" height="2.1" rx="0.6" transform="rotate(-8 19 19)" />
        </g>
      )}
      {flavor === 'vanilla' && (
        <g fill="#78350f" opacity="0.5">
          <circle cx="14" cy="16" r="0.8" />
          <circle cx="21" cy="13" r="0.8" />
          <circle cx="18" cy="20" r="0.8" />
          <circle cx="24" cy="18" r="0.7" />
        </g>
      )}
      {flavor === 'mint' && (
        <g fill="#064e3b" opacity="0.6">
          <path d="M12 17 L15 15 L14 19 Z" />
          <path d="M21 12 L24 11 L23 15 Z" />
          <path d="M19 20 L22 18 L21 22 Z" />
        </g>
      )}
      {flavor === 'blueberry' && (
        <g fill="#312e81" opacity="0.6">
          <circle cx="16" cy="16" r="1.6" />
          <circle cx="23" cy="14" r="1.4" />
          <circle cx="12" cy="20" r="1.2" />
        </g>
      )}
      {flavor === 'banana' && (
        <g stroke="#a16207" strokeWidth="1.2" strokeLinecap="round" fill="none" opacity="0.7">
          <path d="M12 18 Q18 22 25 16" />
          <path d="M15 12 Q20 15 24 11" opacity="0.5" />
        </g>
      )}
    </svg>
  );
}

export interface ToppingSvgProps {
  topping: ToppingId;
  size?: number;
  className?: string;
  title?: string;
}

/**
 * Renders a topping icon (usable standalone in badges or perched on top of a cone).
 */
export function ToppingSvg({ topping, size = 24, className = '', title }: ToppingSvgProps) {
  const meta = TOPPING_META[topping];
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 28 24"
      className={className}
      role="img"
      aria-label={title ?? meta.label}
      data-testid={`topping-${topping}`}
    >
      {topping === 'cherry' && (
        <g>
          <path d="M14 10 C15 5, 19 3, 22 4" fill="none" stroke="#15803d" strokeWidth="2" strokeLinecap="round" />
          <circle cx="13" cy="15" r="6.5" fill="#dc2626" stroke="#7f1d1d" strokeWidth="1.5" />
          <ellipse cx="10.8" cy="12.8" rx="2" ry="1.2" transform="rotate(-30 10.8 12.8)" fill="#fca5a5" />
        </g>
      )}
      {topping === 'sprinkles' && (
        <g strokeWidth="2.4" strokeLinecap="round">
          <line x1="5" y1="14" x2="10" y2="11" stroke="#ec4899" />
          <line x1="12" y1="9" x2="17" y2="12" stroke="#3b82f6" />
          <line x1="18" y1="15" x2="23" y2="12" stroke="#eab308" />
          <line x1="8" y1="18" x2="13" y2="17" stroke="#10b981" />
          <line x1="15" y1="18" x2="19" y2="20" stroke="#f97316" />
        </g>
      )}
      {topping === 'drizzle' && (
        <path
          d="M4 13 Q7 7, 10 13 T16 13 T22 13 L23 17 Q20 14, 18 18 Q16 13, 14 17 Q11 13, 9 18 Q7 13, 4 16 Z"
          fill="#451a03"
          stroke="#290f02"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
      )}
      {topping === 'cookie_crumb' && (
        <g fill="#d97706" stroke="#78350f" strokeWidth="1.2">
          <circle cx="10" cy="13" r="3" />
          <circle cx="18" cy="14" r="3.4" />
          <circle cx="13.5" cy="18.5" r="2.6" />
          <circle cx="10.5" cy="12.5" r="0.8" fill="#451a03" stroke="none" />
          <circle cx="18.5" cy="13.5" r="0.8" fill="#451a03" stroke="none" />
        </g>
      )}
    </svg>
  );
}

export interface WaffleConeSvgProps {
  width?: number;
  height?: number;
  className?: string;
}

export function WaffleConeSvg({ width = 32, height = 34, className = '' }: WaffleConeSvgProps) {
  return (
    <svg
      width={width}
      height={height}
      viewBox="0 0 36 38"
      className={className}
      aria-hidden="true"
      data-testid="waffle-cone"
    >
      <path
        d="M5 4 L31 4 L18 35 Z"
        fill="#f59e0b"
        stroke="#92400e"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <g stroke="#b45309" strokeWidth="1.2" opacity="0.65">
        <line x1="9" y1="5" x2="22" y2="26" />
        <line x1="17" y1="5" x2="26" y2="19" />
        <line x1="27" y1="5" x2="14" y2="26" />
        <line x1="19" y1="5" x2="10" y2="19" />
      </g>
    </svg>
  );
}

export interface ConeStackSvgProps {
  /** Slots ordered bottom → top. `null` renders a dashed wildcard circle. */
  slots: readonly (FlavorId | 'wildcard' | null)[];
  topping?: ToppingId | null;
  scoopSize?: number;
  className?: string;
}

/**
 * Renders a stacked waffle cone (3-scoop, 5-scoop, etc.) ordered bottom → top.
 * Top scoop is rendered visually highest with optional topping perched above it.
 */
export function ConeStackSvg({
  slots,
  topping = null,
  scoopSize = 28,
  className = ''
}: ConeStackSvgProps) {
  // Visual order is top → bottom.
  const topDown = [...slots].reverse();
  const overlapPx = Math.round(scoopSize * 0.36);

  return (
    <div
      data-testid={`cone-stack-${slots.length}`}
      className={`inline-flex flex-col items-center select-none ${className}`}
    >
      {topping && (
        <div className="relative z-30" style={{ marginBottom: `${-Math.round(scoopSize * 0.42)}px` }}>
          <ToppingSvg topping={topping} size={Math.round(scoopSize * 0.85)} />
        </div>
      )}
      {topDown.map((slot, i) => {
        const zIndex = 20 - i;
        return (
          <div
            key={`${i}-${slot ?? 'empty'}`}
            className="relative"
            style={{
              zIndex,
              marginBottom: i < topDown.length - 1 ? `-${overlapPx}px` : `-${Math.round(scoopSize * 0.28)}px`
            }}
          >
            <ScoopSvg flavor={slot === null ? 'wildcard' : slot} size={scoopSize} />
          </div>
        );
      })}
      <div className="relative z-10">
        <WaffleConeSvg
          width={Math.round(scoopSize * 1.05)}
          height={Math.round(scoopSize * 1.08)}
        />
      </div>
    </div>
  );
}
