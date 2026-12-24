import React from 'react';
import {
  ConeStackSvg,
  FLAVOR_META,
  ScoopSvg,
  TOPPING_META,
  ToppingSvg
} from './iceCreamArt.tsx';
import {
  evaluateCone,
  type ConeConstraint,
  type ConeState,
  type FlavorId
} from './iceCreamLogic.ts';

/**
 * Pictorial constraint renderer for Sweet Alien World.
 *
 * Core visual rule:
 * - Drawn ON a cone (with dashed `○` wildcard circles) → POSITION MATTERS.
 * - Drawn WITHOUT a cone (loose scoop/badge) → ANYWHERE on the cone.
 * - NOT crossed out → must be on the cone. CROSSED OUT (`Crossed`) → must never be there, and asks for nothing else:
 *   a crossed-out touching pair is also kept by a cone with neither flavor.
 *
 * Two modes:
 * - `IceCreamConstraintBubble`: compact icon-only preview for the map.
 * - `IceCreamOrderCard`: expanded card with optional short captions & live ✓/✗ feedback.
 */

function getConstraintCaption(constraint: ConeConstraint, targetSlots: number): string {
  switch (constraint.type) {
    case 'exact_slot': {
      const names = constraint.flavors.map((f) => FLAVOR_META[f].label).join(' / ');
      const idx =
        constraint.slot === 'bottom'
          ? 0
          : constraint.slot === 'top'
            ? targetSlots - 1
            : constraint.slot;
      if (idx === targetSlots - 1) return `Top: ${names}`;
      if (idx === 0) return `Bottom: ${names}`;
      return `Slot ${idx + 1}: ${names}`;
    }
    case 'count_min':
      return constraint.count === 1
        ? `Has ${FLAVOR_META[constraint.flavor].label}`
        : `${constraint.count}+ ${FLAVOR_META[constraint.flavor].label}`;
    case 'count_exact':
      return `${constraint.count} ${FLAVOR_META[constraint.flavor].label}`;
    case 'forbid_flavor':
      return `No ${FLAVOR_META[constraint.flavor].label}`;
    case 'require_topping':
      return `${TOPPING_META[constraint.topping].label} top`;
    case 'forbid_topping':
      return `No ${TOPPING_META[constraint.topping].label}`;
    case 'all_different':
      return 'All different';
    case 'all_same':
      return 'All same';
    case 'adjacent':
      return `Touching: ${FLAVOR_META[constraint.a].label} & ${FLAVOR_META[constraint.b].label}`;
    case 'not_adjacent':
      return `Never touching: ${FLAVOR_META[constraint.a].label} & ${FLAVOR_META[constraint.b].label}`;
    case 'above':
      return `${FLAVOR_META[constraint.top].label} above ${FLAVOR_META[constraint.bottom].label}`;
  }
}

/** Anything under one big red cross must never be on the cone. */
function Crossed({ children, testId, title }: { children: React.ReactNode; testId?: string; title?: string }) {
  return (
    <div className="relative inline-flex items-center justify-center p-0.5" data-testid={testId} title={title}>
      {children}
      <svg
        aria-hidden="true"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="absolute inset-0 z-20 h-full w-full"
      >
        {[
          ['white', 4],
          ['#dc2626', 2.5]
        ].map(([color, width]) => (
          <path
            key={color}
            d="M5 5L95 95M95 5L5 95"
            fill="none"
            stroke={color as string}
            strokeWidth={width}
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
        ))}
      </svg>
    </div>
  );
}

/** Two flavors side by side in one frame: touching, in either order. */
function TouchingPair({ a, b, size }: { a: FlavorId; b: FlavorId; size: number }) {
  return (
    <div className="inline-flex items-center rounded-xl border-2 border-amber-500 bg-amber-50 px-1.5 py-0.5 shadow-sm">
      <ScoopSvg flavor={a} size={size} />
      <ScoopSvg flavor={b} size={size} className="-ml-1.5" />
    </div>
  );
}

interface ConstraintGlyphProps {
  constraint: ConeConstraint;
  targetSlots: number;
  compact: boolean;
}

function ConstraintGlyph({ constraint, targetSlots, compact }: ConstraintGlyphProps) {
  const iconSize = compact ? 22 : 28;

  switch (constraint.type) {
    case 'exact_slot': {
      const idx =
        constraint.slot === 'bottom'
          ? 0
          : constraint.slot === 'top'
            ? targetSlots - 1
            : constraint.slot;
      const slots: (FlavorId | 'wildcard')[] = Array.from({ length: targetSlots }, (_, i) =>
        i === idx ? constraint.flavors[0] : 'wildcard'
      );
      if (constraint.flavors.length === 1) {
        return <ConeStackSvg slots={slots} scoopSize={compact ? 18 : 22} />;
      }
      // Either/or inside a positional slot
      return (
        <div className="inline-flex items-center gap-1">
          <ConeStackSvg slots={slots} scoopSize={compact ? 16 : 20} />
          <span className="text-[11px] font-black text-stone-500">/</span>
          <ScoopSvg flavor={constraint.flavors[1]} size={iconSize} />
        </div>
      );
    }
    case 'count_min':
      return (
        <div className="inline-flex items-center gap-1" data-testid={`glyph-count-min-${constraint.flavor}`}>
          {constraint.count > 1 && (
            <span className="text-xs font-black text-purple-900 bg-purple-100 rounded px-1 leading-tight">
              ≥{constraint.count}
            </span>
          )}
          <ScoopSvg flavor={constraint.flavor} size={iconSize} />
        </div>
      );
    case 'count_exact':
      return (
        <div className="inline-flex items-center gap-1" data-testid={`glyph-count-exact-${constraint.flavor}`}>
          <span className="text-xs font-black text-sky-900 bg-sky-100 rounded px-1 leading-tight">
            ={constraint.count}
          </span>
          <ScoopSvg flavor={constraint.flavor} size={iconSize} />
        </div>
      );
    case 'forbid_flavor':
      return (
        <Crossed testId={`glyph-forbid-${constraint.flavor}`}>
          <ScoopSvg flavor={constraint.flavor} size={iconSize} />
        </Crossed>
      );
    case 'require_topping':
      return <ToppingSvg topping={constraint.topping} size={iconSize} />;
    case 'forbid_topping':
      return (
        <Crossed>
          <ToppingSvg topping={constraint.topping} size={iconSize} />
        </Crossed>
      );
    case 'all_different':
      return (
        <div className="inline-flex items-center gap-0.5 text-xs font-black text-stone-700" data-testid="glyph-all-different">
          <ScoopSvg flavor="wildcard" size={compact ? 16 : 20} />
          <span>≠</span>
          <ScoopSvg flavor="wildcard" size={compact ? 16 : 20} />
        </div>
      );
    case 'all_same':
      return (
        <div className="inline-flex items-center gap-0.5 text-xs font-black text-stone-700" data-testid="glyph-all-same">
          <ScoopSvg flavor="wildcard" size={compact ? 16 : 20} />
          <span>=</span>
          <ScoopSvg flavor="wildcard" size={compact ? 16 : 20} />
        </div>
      );
    case 'adjacent':
      return (
        <div data-testid={`glyph-adjacent-${constraint.a}-${constraint.b}`} title="Must touch (order doesn't matter)">
          <TouchingPair a={constraint.a} b={constraint.b} size={compact ? 18 : 22} />
        </div>
      );
    case 'not_adjacent':
      return (
        <Crossed
          testId={`glyph-not-adjacent-${constraint.a}-${constraint.b}`}
          title="Must never touch (fine without them)"
        >
          <TouchingPair a={constraint.a} b={constraint.b} size={compact ? 18 : 22} />
        </Crossed>
      );
    case 'above':
      return (
        <div
          className="inline-flex flex-col items-center"
          data-testid={`glyph-above-${constraint.top}-${constraint.bottom}`}
        >
          <ScoopSvg flavor={constraint.top} size={compact ? 18 : 22} />
          <span className="text-[10px] font-black text-stone-500 leading-none">↑</span>
          <ScoopSvg flavor={constraint.bottom} size={compact ? 18 : 22} />
        </div>
      );
  }
}

export interface IceCreamConstraintBubbleProps {
  constraints: readonly ConeConstraint[];
  targetSlots?: number;
  className?: string;
  onClick?: () => void;
  /** Small icons (default), or the sizes of the order card. */
  compact?: boolean;
}

/**
 * Compact icon-only speech bubble preview for the map.
 */
export function IceCreamConstraintBubble({
  constraints,
  targetSlots = 3,
  className = '',
  onClick,
  compact = true
}: IceCreamConstraintBubbleProps) {
  return (
    <div
      data-testid="ice-cream-constraint-bubble"
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 bg-white/95 border-2 border-purple-900 rounded-2xl px-2.5 py-1.5 shadow-lg ${onClick ? 'cursor-pointer hover:scale-105 transition-transform' : ''} ${className}`}
    >
      {constraints.map((c, idx) => (
        <ConstraintGlyph key={idx} constraint={c} targetSlots={targetSlots} compact={compact} />
      ))}
    </div>
  );
}

export interface IceCreamOrderCardProps {
  constraints: readonly ConeConstraint[];
  targetSlots?: number;
  /** Optional current cone being built to show live per-rule ✓ / ✗ feedback. */
  currentCone?: ConeState | null;
  showCaptions?: boolean;
  title?: string;
  className?: string;
}

/**
 * Expanded Order Card (for hover / click / focus) with full-size pictorial rules,
 * optional short minimal-word captions, and live pass/fail feedback.
 */
export function IceCreamOrderCard({
  constraints,
  targetSlots = 3,
  currentCone = null,
  showCaptions = true,
  title,
  className = ''
}: IceCreamOrderCardProps) {
  const evaluation = currentCone ? evaluateCone(currentCone, constraints, targetSlots) : null;

  return (
    <div
      data-testid="ice-cream-order-card"
      className={`flex flex-col gap-2 bg-white border-2 border-purple-900 rounded-2xl p-3 shadow-2xl min-w-[168px] ${className}`}
    >
      {title && (
        <div className="text-xs font-black uppercase tracking-wide text-purple-900 text-center">
          {title}
        </div>
      )}

      <div className="flex flex-col gap-1.5">
        {constraints.map((c, idx) => {
          const passed = evaluation ? evaluation.results[idx] : null;
          const borderClass =
            passed === true
              ? 'border-emerald-400 bg-emerald-50'
              : passed === false
                ? 'border-rose-300 bg-rose-50'
                : 'border-purple-200 bg-purple-50/40';

          return (
            <div
              key={idx}
              data-testid={`order-rule-${idx}`}
              data-status={passed === null ? 'neutral' : passed ? 'pass' : 'fail'}
              className={`flex items-center justify-between gap-2 rounded-xl border px-2 py-1 ${borderClass}`}
            >
              <div className="flex items-center gap-2">
                <ConstraintGlyph constraint={c} targetSlots={targetSlots} compact={false} />
                {showCaptions && (
                  <span className="text-xs font-bold text-stone-800 whitespace-nowrap">
                    {getConstraintCaption(c, targetSlots)}
                  </span>
                )}
              </div>
              {passed !== null && (
                <span
                  aria-label={passed ? 'Matches' : 'Does not match'}
                  className={`text-sm font-black ${passed ? 'text-emerald-600' : 'text-rose-500'}`}
                >
                  {passed ? '✓' : '✗'}
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
