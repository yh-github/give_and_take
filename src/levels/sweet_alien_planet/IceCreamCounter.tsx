import React from 'react';
import {
  ConeStackSvg,
  FLAVOR_META,
  ScoopSvg,
  TOPPING_META,
  ToppingSvg
} from './iceCreamArt.tsx';
import type {
  ConeState,
  FlavorId,
  SupplyStock,
  ToppingId
} from './iceCreamLogic.ts';

/**
 * Interactive ice cream serving counter + cone builder tray.
 * Scales smoothly from 3-scoop cones to 5-scoop towers, with configurable flavor/topping tubs,
 * locked tubs, live remaining stock badges, and Undo / Clear / Serve actions.
 */

export interface IceCreamCounterProps {
  flavors: readonly FlavorId[];
  toppings?: readonly ToppingId[];
  lockedFlavors?: readonly FlavorId[];
  stock: SupplyStock;
  cone: ConeState;
  targetSlots?: number;
  canServe?: boolean;
  serveLabel?: string;
  onAddScoop: (flavor: FlavorId) => void;
  onToggleTopping: (topping: ToppingId) => void;
  onUndoScoop: () => void;
  onClearCone: () => void;
  onServe?: () => void;
  className?: string;
}

function getStagedFlavorCount(cone: ConeState, flavor: FlavorId): number {
  let n = 0;
  for (const s of cone.scoops) if (s === flavor) n++;
  return n;
}

export function IceCreamCounter({
  flavors,
  toppings = [],
  lockedFlavors = [],
  stock,
  cone,
  targetSlots = 3,
  canServe = false,
  serveLabel = 'Serve!',
  onAddScoop,
  onToggleTopping,
  onUndoScoop,
  onClearCone,
  onServe,
  className = ''
}: IceCreamCounterProps) {
  const isFull = cone.scoops.length >= targetSlots;
  const slots: (FlavorId | 'wildcard')[] = Array.from({ length: targetSlots }, (_, i) =>
    cone.scoops[i] ?? 'wildcard'
  );

  return (
    <div
      data-testid="ice-cream-counter"
      className={`flex flex-col sm:flex-row items-center sm:items-stretch gap-4 bg-white/95 border-3 border-purple-900 rounded-3xl p-4 shadow-2xl ${className}`}
    >
      {/* Left: Cone builder preview */}
      <div className="flex flex-col items-center justify-between gap-2 min-w-[116px] bg-gradient-to-b from-pink-50 to-purple-50 border-2 border-purple-200 rounded-2xl p-3">
        <div className="text-[11px] font-black uppercase tracking-wide text-purple-900">
          {cone.scoops.length}/{targetSlots} Scoops
        </div>

        <ConeStackSvg
          slots={slots}
          topping={cone.topping ?? null}
          scoopSize={targetSlots >= 5 ? 30 : 36}
        />

        <div className="flex items-center gap-1.5 w-full justify-center">
          <button
            type="button"
            data-testid="cone-undo-btn"
            onClick={onUndoScoop}
            disabled={cone.scoops.length === 0 && !cone.topping}
            className="px-2 py-1 rounded-lg text-xs font-bold border border-purple-300 bg-white text-purple-900 disabled:opacity-40 hover:bg-purple-50 active:scale-95 transition"
          >
            Undo
          </button>
          <button
            type="button"
            data-testid="cone-clear-btn"
            onClick={onClearCone}
            disabled={cone.scoops.length === 0 && !cone.topping}
            className="px-2 py-1 rounded-lg text-xs font-bold border border-rose-300 bg-white text-rose-700 disabled:opacity-40 hover:bg-rose-50 active:scale-95 transition"
          >
            Clear
          </button>
        </div>

        {onServe && (
          <button
            type="button"
            data-testid="cone-serve-btn"
            onClick={onServe}
            disabled={!canServe}
            className={`w-full py-1.5 px-3 rounded-xl text-xs font-black tracking-wide transition shadow-sm ${
              canServe
                ? 'bg-emerald-500 text-white hover:bg-emerald-600 active:scale-95 cursor-pointer'
                : 'bg-stone-200 text-stone-400 cursor-not-allowed'
            }`}
          >
            {serveLabel}
          </button>
        )}
      </div>

      {/* Right: Flavor tubs + optional toppings row */}
      <div className="flex flex-col justify-between gap-3 flex-1">
        <div>
          <div className="text-[11px] font-black uppercase tracking-wide text-purple-900 mb-1.5">
            Flavors
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {flavors.map((flavor) => {
              const isLocked = lockedFlavors.includes(flavor);
              const total = stock.flavors[flavor] ?? 0;
              const staged = getStagedFlavorCount(cone, flavor);
              const remaining = Math.max(0, total - staged);
              const disabled = isLocked || isFull || remaining <= 0;

              return (
                <button
                  key={flavor}
                  type="button"
                  data-testid={`tub-${flavor}`}
                  disabled={disabled}
                  onClick={() => onAddScoop(flavor)}
                  className={`relative flex flex-col items-center justify-center gap-0.5 rounded-2xl border-2 px-2.5 py-2 transition ${
                    isLocked
                      ? 'bg-stone-100 border-stone-300 border-dashed opacity-60 cursor-not-allowed'
                      : disabled
                        ? 'bg-stone-50 border-stone-200 opacity-50 cursor-not-allowed'
                        : 'bg-gradient-to-b from-white to-pink-50/70 border-purple-300 hover:border-purple-600 hover:-translate-y-0.5 active:scale-95 shadow-sm cursor-pointer'
                  }`}
                >
                  <span
                    data-testid={`tub-count-${flavor}`}
                    className={`absolute -top-1.5 -right-1.5 min-w-[20px] h-5 px-1 rounded-full text-[11px] font-black flex items-center justify-center shadow ${
                      isLocked
                        ? 'bg-stone-500 text-white'
                        : remaining > 0
                          ? 'bg-purple-800 text-white'
                          : 'bg-stone-300 text-stone-600'
                    }`}
                  >
                    {isLocked ? '🔒' : remaining}
                  </span>

                  <ScoopSvg flavor={flavor} size={32} className={isLocked ? 'grayscale opacity-50' : ''} />
                  <span className="text-[11px] font-bold text-stone-700 leading-tight">
                    {FLAVOR_META[flavor].label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {toppings.length > 0 && (
          <div>
            <div className="text-[11px] font-black uppercase tracking-wide text-purple-900 mb-1.5">
              Toppings
            </div>
            <div className="flex flex-wrap gap-2">
              {toppings.map((topping) => {
                const isSelected = cone.topping === topping;
                const total = stock.toppings?.[topping] ?? 0;
                const remaining = Math.max(0, total - (isSelected ? 1 : 0));
                const disabled = !isSelected && remaining <= 0;

                return (
                  <button
                    key={topping}
                    type="button"
                    data-testid={`topping-btn-${topping}`}
                    disabled={disabled}
                    onClick={() => onToggleTopping(topping)}
                    className={`relative flex items-center gap-1.5 rounded-xl border-2 px-2.5 py-1.5 transition ${
                      isSelected
                        ? 'bg-amber-100 border-amber-500 shadow-sm cursor-pointer'
                        : disabled
                          ? 'bg-stone-50 border-stone-200 opacity-50 cursor-not-allowed'
                          : 'bg-white border-purple-200 hover:border-purple-500 cursor-pointer'
                    }`}
                  >
                    <ToppingSvg topping={topping} size={22} />
                    <span className="text-[11px] font-bold text-stone-700">
                      {TOPPING_META[topping].label}
                    </span>
                    <span
                      data-testid={`topping-count-${topping}`}
                      className={`min-w-[18px] h-4 px-1 rounded-full text-[10px] font-black flex items-center justify-center ${
                        remaining > 0 ? 'bg-amber-600 text-white' : 'bg-stone-300 text-stone-600'
                      }`}
                    >
                      {remaining}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
