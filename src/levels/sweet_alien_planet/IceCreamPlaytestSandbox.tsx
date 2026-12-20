import React, { useMemo, useState } from 'react';
import { SweetAlienSprite } from './components.tsx';
import { ScoopSvg, ToppingSvg } from './iceCreamArt.tsx';
import { IceCreamCounter } from './IceCreamCounter.tsx';
import {
  generateIceCreamPuzzle,
  ICE_CREAM_PRESETS,
  type GeneratedIceCreamPuzzle,
  type IceCreamDifficulty
} from './iceCreamGenerator.ts';
import {
  IceCreamConstraintBubble,
  IceCreamOrderCard
} from './IceCreamOrderCard.tsx';
import {
  evaluateCone,
  spendStock,
  type ConeState,
  type FlavorId,
  type SupplyStock,
  type ToppingId
} from './iceCreamLogic.ts';

/**
 * Self-contained interactive playtest & stress-test sandbox for Sweet Alien World.
 * Launch via `?preview=ice_cream` — zero impact on any other level in the app.
 * Every preset ends with the 5-Scoop Spirits Alien Tower as the finale.
 */

const DIFFICULTIES: readonly IceCreamDifficulty[] = ['easy', 'normal', 'hard', 'expert'];

function cloneStock(stock: SupplyStock): SupplyStock {
  return {
    flavors: { ...stock.flavors },
    toppings: { ...(stock.toppings ?? {}) }
  };
}

export interface IceCreamPlaytestSandboxProps {
  onBack?: () => void;
  initialDifficulty?: IceCreamDifficulty;
  initialSeed?: string;
}

export function IceCreamPlaytestSandbox({
  onBack,
  initialDifficulty = 'normal',
  initialSeed = 'sweet-cones-1'
}: IceCreamPlaytestSandboxProps) {
  const [difficulty, setDifficulty] = useState<IceCreamDifficulty>(initialDifficulty);
  const [seedInput, setSeedInput] = useState<string>(initialSeed);
  const [seedCounter, setSeedCounter] = useState<number>(1);

  const [puzzle, setPuzzle] = useState<GeneratedIceCreamPuzzle>(() =>
    generateIceCreamPuzzle(initialDifficulty, initialSeed)
  );
  const [stock, setStock] = useState<SupplyStock>(() => cloneStock(puzzle.initialStock));
  const [lockedFlavors, setLockedFlavors] = useState<FlavorId[]>(() => [
    ...puzzle.initialLockedFlavors
  ]);
  const [servedIds, setServedIds] = useState<string[]>([]);
  const [selectedId, setSelectedId] = useState<string>(() => puzzle.customers[0].id);
  const [cone, setCone] = useState<ConeState>({ scoops: [], topping: null });
  const [toast, setToast] = useState<string | null>(null);

  const loadPuzzle = (nextDifficulty: IceCreamDifficulty, nextSeed: string) => {
    const cleanSeed = nextSeed.trim() || 'sweet-cones-1';
    const nextPuzzle = generateIceCreamPuzzle(nextDifficulty, cleanSeed);
    setDifficulty(nextDifficulty);
    setSeedInput(cleanSeed);
    setPuzzle(nextPuzzle);
    setStock(cloneStock(nextPuzzle.initialStock));
    setLockedFlavors([...nextPuzzle.initialLockedFlavors]);
    setServedIds([]);
    setSelectedId(nextPuzzle.customers[0].id);
    setCone({ scoops: [], topping: null });
    setToast(null);
  };

  const handleNewSeed = () => {
    const nextNum = seedCounter + 1;
    setSeedCounter(nextNum);
    loadPuzzle(difficulty, `sweet-cones-${nextNum}`);
  };

  const selectedCustomer = useMemo(
    () => puzzle.customers.find((c) => c.id === selectedId) ?? puzzle.customers[0],
    [puzzle.customers, selectedId]
  );

  const isSelectedServed = servedIds.includes(selectedCustomer.id);
  const selectedEval = useMemo(
    () => evaluateCone(cone, selectedCustomer.constraints, selectedCustomer.targetSlots),
    [cone, selectedCustomer.constraints, selectedCustomer.targetSlots]
  );
  const canServeSelected = !isSelectedServed && selectedEval.ok;
  const isVictory = servedIds.length === puzzle.customers.length;

  const handleSelectCustomer = (customerId: string) => {
    const nextCustomer = puzzle.customers.find((c) => c.id === customerId);
    if (!nextCustomer) return;
    setSelectedId(customerId);
    // Trim staged scoops if switching from a 5-scoop finale down to a 3-scoop cone
    setCone((prev) => ({
      ...prev,
      scoops: prev.scoops.slice(0, nextCustomer.targetSlots)
    }));
  };

  const handleAddScoop = (flavor: FlavorId) => {
    if (cone.scoops.length >= selectedCustomer.targetSlots) return;
    setCone((prev) => ({ ...prev, scoops: [...prev.scoops, flavor] }));
    setToast(null);
  };

  const handleToggleTopping = (topping: ToppingId) => {
    setCone((prev) => ({ ...prev, topping: prev.topping === topping ? null : topping }));
    setToast(null);
  };

  const handleUndo = () => {
    setCone((prev) => {
      if (prev.scoops.length > 0) {
        return { ...prev, scoops: prev.scoops.slice(0, -1) };
      }
      return { ...prev, topping: null };
    });
  };

  const handleClear = () => {
    setCone({ scoops: [], topping: null });
  };

  const handleServe = () => {
    if (!canServeSelected) return;
    const afterSpend = spendStock(stock, cone);
    const nextFlavors = { ...afterSpend.flavors };
    const nextToppings = { ...(afterSpend.toppings ?? {}) };

    for (const [f, count] of Object.entries(selectedCustomer.grantFlavors)) {
      const fid = f as FlavorId;
      nextFlavors[fid] = (nextFlavors[fid] ?? 0) + (count ?? 0);
    }
    for (const [t, count] of Object.entries(selectedCustomer.grantToppings)) {
      const tid = t as ToppingId;
      nextToppings[tid] = (nextToppings[tid] ?? 0) + (count ?? 0);
    }
    if (selectedCustomer.unlockFlavors.length > 0) {
      setLockedFlavors((prev) =>
        prev.filter((f) => !selectedCustomer.unlockFlavors.includes(f))
      );
    }

    const nextServed = [...servedIds, selectedCustomer.id];
    setStock({ flavors: nextFlavors, toppings: nextToppings });
    setServedIds(nextServed);
    setCone({ scoops: [], topping: null });
    setToast(`Served ${selectedCustomer.name}! Reward: ${selectedCustomer.rewardLabel}`);

    const nextCustomer = puzzle.customers.find((c) => !nextServed.includes(c.id));
    if (nextCustomer) {
      setSelectedId(nextCustomer.id);
    }
  };

  return (
    <div
      data-testid="ice-cream-sandbox"
      className="min-h-screen w-full flex flex-col items-center p-4 sm:p-6 gap-4 font-sans"
      style={{
        background:
          'linear-gradient(155deg, #fbcfe8 0%, #f5d0fe 42%, #ddd6fe 78%, #c4b5fd 100%)'
      }}
    >
      {/* Header bar */}
      <div className="w-full max-w-5xl flex flex-wrap items-center justify-between gap-3 bg-white/85 backdrop-blur border-2 border-purple-900 rounded-2xl px-4 py-2.5 shadow-lg">
        <div className="flex items-center gap-2">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="px-2.5 py-1 rounded-xl text-xs font-black border border-purple-300 bg-white text-purple-900 hover:bg-purple-50 cursor-pointer"
            >
              ← Menu
            </button>
          )}
          <span className="text-lg">🍦</span>
          <h1 className="text-sm sm:text-base font-black text-purple-950">
            Ice Cream Shop — Stress Test
          </h1>
        </div>

        {/* Difficulty pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          {DIFFICULTIES.map((diff) => (
            <button
              key={diff}
              type="button"
              data-testid={`diff-${diff}-btn`}
              onClick={() => loadPuzzle(diff, seedInput)}
              className={`px-2.5 py-1 rounded-xl text-xs font-black border transition cursor-pointer ${
                difficulty === diff
                  ? 'bg-purple-800 text-white border-purple-900'
                  : 'bg-white text-purple-900 border-purple-300 hover:bg-purple-50'
              }`}
            >
              {ICE_CREAM_PRESETS[diff].label}
            </button>
          ))}
        </div>

        {/* Seed & Reset controls */}
        <div className="flex items-center gap-1.5">
          <input
            type="text"
            aria-label="Puzzle seed"
            data-testid="sandbox-seed-input"
            value={seedInput}
            onChange={(e) => setSeedInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') loadPuzzle(difficulty, seedInput);
            }}
            className="w-28 px-2 py-1 rounded-lg text-xs font-mono border border-purple-300 bg-white text-purple-950"
          />
          <button
            type="button"
            data-testid="sandbox-apply-seed-btn"
            onClick={() => loadPuzzle(difficulty, seedInput)}
            className="px-2 py-1 rounded-lg text-xs font-black border border-purple-300 bg-white text-purple-900 hover:bg-purple-50 cursor-pointer"
          >
            Go
          </button>
          <button
            type="button"
            data-testid="sandbox-new-seed-btn"
            onClick={handleNewSeed}
            className="px-2.5 py-1 rounded-lg text-xs font-black bg-pink-600 text-white border border-pink-800 hover:bg-pink-700 cursor-pointer"
          >
            New Seed
          </button>
          <button
            type="button"
            data-testid="sandbox-reset-btn"
            onClick={() => loadPuzzle(difficulty, puzzle.seed)}
            className="px-2.5 py-1 rounded-lg text-xs font-black border border-rose-300 bg-white text-rose-700 hover:bg-rose-50 cursor-pointer"
          >
            Reset
          </button>
        </div>
      </div>

      {/* Telemetry strip */}
      <div
        data-testid="sandbox-telemetry"
        className="w-full max-w-5xl flex flex-wrap items-center justify-center gap-3 text-[11px] font-bold text-purple-950 bg-white/60 border border-purple-200 rounded-xl px-3 py-1.5"
      >
        <span>Seed: <code className="font-mono font-black">{puzzle.seed}</code></span>
        <span>•</span>
        <span>Customers: <strong>{puzzle.customers.length}</strong> (incl. 5-scoop finale)</span>
        <span>•</span>
        <span>Flavors: <strong>{puzzle.flavors.length}</strong></span>
        <span>•</span>
        <span>Tight flavors: <strong>{puzzle.diagnostics.tightFlavorCount}</strong></span>
        <span>•</span>
        <span>Trap overlaps: <strong>{puzzle.diagnostics.sharedFlavorPairs}</strong></span>
      </div>

      {/* Victory banner */}
      {isVictory && (
        <div
          data-testid="sandbox-victory"
          className="w-full max-w-5xl bg-emerald-500 text-white border-2 border-emerald-800 rounded-2xl px-4 py-3 text-center font-black shadow-xl"
        >
          🎉 All orders served including the 5-Scoop Spirits Tower! Try another seed or difficulty.
        </div>
      )}

      {/* Feedback toast */}
      {toast && !isVictory && (
        <div
          data-testid="sandbox-toast"
          className="w-full max-w-5xl bg-white/90 border-2 border-emerald-500 text-emerald-900 rounded-xl px-4 py-2 text-center text-sm font-bold shadow"
        >
          {toast}
        </div>
      )}

      {/* Customers stage */}
      <div className="w-full max-w-5xl flex flex-wrap items-end justify-center gap-5 py-1">
        {puzzle.customers.map((customer) => {
          const served = servedIds.includes(customer.id);
          const selected = customer.id === selectedCustomer.id;
          return (
            <button
              key={customer.id}
              type="button"
              data-testid={`customer-${customer.id}`}
              onClick={() => handleSelectCustomer(customer.id)}
              className={`relative flex flex-col items-center gap-2 rounded-3xl px-3.5 pt-3 pb-2 border-2 transition cursor-pointer ${
                served
                  ? 'bg-emerald-50/70 border-emerald-400 opacity-75'
                  : selected
                    ? 'bg-white/95 border-purple-900 shadow-2xl scale-105'
                    : customer.isFinale
                      ? 'bg-amber-50/80 border-amber-500 hover:bg-amber-50'
                      : 'bg-white/55 border-purple-300 hover:bg-white/80'
              }`}
            >
              {customer.isFinale && !served && (
                <div className="text-[10px] font-black uppercase tracking-wider text-amber-900 bg-amber-200 border border-amber-400 rounded-full px-2 py-0.5">
                  ★ Finale · 5 Scoops
                </div>
              )}

              {served ? (
                <div className="bg-emerald-500 text-white text-xs font-black rounded-full px-3 py-1 shadow">
                  ✓ Served
                </div>
              ) : (
                <IceCreamConstraintBubble
                  constraints={customer.constraints}
                  targetSlots={customer.targetSlots}
                />
              )}

              <div className={`${customer.id === 'splitter_mini' ? 'scale-[0.52]' : 'scale-[0.72]'} origin-bottom -my-3 pointer-events-none`}>
                <SweetAlienSprite
                  entityId={customer.entityId}
                  isGoal={customer.isFinale}
                  isDefeated={served}
                />
              </div>

              <div className="text-xs font-black text-purple-950">{customer.name}</div>
              {!served && (
                customer.isFinale ? (
                  <div
                    className="inline-flex items-center gap-1 text-[10px] font-black text-amber-900 bg-amber-100 border border-amber-400 rounded-full px-2 py-0.5"
                    title="Victory!"
                  >
                    <span>👑</span>
                  </div>
                ) : (
                  <div
                    data-testid={`reward-icons-${customer.id}`}
                    title={customer.rewardLabel}
                    aria-label={customer.rewardLabel}
                    className="inline-flex flex-wrap items-center justify-center gap-1 bg-amber-50 border border-amber-300 rounded-full px-2 py-0.5"
                  >
                    {customer.unlockFlavors.map((f) => (
                      <span
                        key={`unlock-${f}`}
                        className="inline-flex items-center gap-0.5 text-[10px] font-black text-purple-900"
                      >
                        <span>🔓</span>
                        <ScoopSvg flavor={f} size={18} />
                      </span>
                    ))}
                    {Object.entries(customer.grantFlavors).map(([f, cnt]) =>
                      (cnt ?? 0) > 0 ? (
                        <span
                          key={`gf-${f}`}
                          className="inline-flex items-center text-[10px] font-black text-amber-900"
                        >
                          <ScoopSvg flavor={f as FlavorId} size={18} />
                          <span>+{cnt}</span>
                        </span>
                      ) : null
                    )}
                    {Object.entries(customer.grantToppings).map(([t, cnt]) =>
                      (cnt ?? 0) > 0 ? (
                        <span
                          key={`gt-${t}`}
                          className="inline-flex items-center text-[10px] font-black text-amber-900"
                        >
                          <ToppingSvg topping={t as ToppingId} size={16} />
                          <span>+{cnt}</span>
                        </span>
                      ) : null
                    )}
                  </div>
                )
              )}
            </button>
          );
        })}
      </div>

      {/* Active Order Card + Serving Counter (with Ice Cream Girl as server) */}
      <div className="w-full max-w-5xl flex flex-col md:flex-row items-center md:items-start justify-center gap-4">
        <IceCreamOrderCard
          title={`${selectedCustomer.name} (${selectedCustomer.targetSlots} scoops)`}
          constraints={selectedCustomer.constraints}
          targetSlots={selectedCustomer.targetSlots}
          currentCone={isSelectedServed ? null : cone}
          className="w-full md:w-auto"
        />

        <IceCreamCounter
          flavors={puzzle.flavors}
          toppings={puzzle.toppings}
          lockedFlavors={lockedFlavors}
          stock={stock}
          cone={cone}
          targetSlots={selectedCustomer.targetSlots}
          canServe={canServeSelected}
          serveLabel={isSelectedServed ? 'Served' : `Serve ${selectedCustomer.name}`}
          onAddScoop={handleAddScoop}
          onToggleTopping={handleToggleTopping}
          onUndoScoop={handleUndo}
          onClearCone={handleClear}
          onServe={handleServe}
          className="w-full md:flex-1"
        />

        <div
          data-testid="server-ice-cream-girl"
          className="hidden lg:flex flex-col items-center justify-end self-stretch pb-1 select-none pointer-events-none"
        >
          <div className="text-[10px] font-black uppercase tracking-wider text-pink-900 bg-white/80 border border-pink-300 rounded-full px-2 py-0.5 mb-1">
            Server
          </div>
          <div className="scale-[0.85] origin-bottom -mt-3">
            <SweetAlienSprite entityId="ice_cream_girl" />
          </div>
        </div>
      </div>
    </div>
  );
}

export default IceCreamPlaytestSandbox;
