import React, { useMemo, useState } from 'react';
import { SweetAlienSprite } from './components.tsx';
import { IceCreamCounter } from './IceCreamCounter.tsx';
import {
  IceCreamConstraintBubble,
  IceCreamOrderCard
} from './IceCreamOrderCard.tsx';
import {
  evaluateCone,
  spendStock,
  type ConeConstraint,
  type ConeState,
  type FlavorId,
  type SupplyStock,
  type ToppingId
} from './iceCreamLogic.ts';

/**
 * Self-contained interactive playtest sandbox for Sweet Alien World's ice cream cone mechanics.
 * Launch via `?sandbox=ice_cream` so no other level in the app is touched.
 */

type SandboxMode = '3scoop' | '5tower';

interface SandboxCustomer {
  id: string;
  entityId: string;
  name: string;
  constraints: ConeConstraint[];
  rewardLabel?: string;
  unlockFlavors?: FlavorId[];
  grantFlavors?: Partial<Record<FlavorId, number>>;
  grantToppings?: Partial<Record<ToppingId, number>>;
}

const MODE_3_CONFIG: {
  targetSlots: number;
  flavors: FlavorId[];
  toppings: ToppingId[];
  initialLocked: FlavorId[];
  initialStock: SupplyStock;
  customers: SandboxCustomer[];
} = {
  targetSlots: 3,
  flavors: ['strawberry', 'chocolate', 'vanilla', 'mint', 'blueberry'],
  toppings: ['cherry', 'sprinkles'],
  initialLocked: ['blueberry'],
  initialStock: {
    flavors: {
      strawberry: 3,
      chocolate: 2,
      vanilla: 2,
      mint: 2,
      blueberry: 0
    },
    toppings: {
      cherry: 0,
      sprinkles: 1
    }
  },
  customers: [
    {
      id: 'water_alien',
      entityId: 'water_alien',
      name: 'Water Alien',
      constraints: [
        { type: 'exact_slot', slot: 'top', flavors: ['strawberry'] },
        { type: 'count_min', flavor: 'vanilla', count: 1 }
      ],
      rewardLabel: '+1 Cherry, +1 Choc, +1 Mint',
      grantFlavors: { chocolate: 1, mint: 1 },
      grantToppings: { cherry: 1 }
    },
    {
      id: 'common_alien',
      entityId: 'common_alien',
      name: 'Common Alien',
      constraints: [
        { type: 'count_min', flavor: 'chocolate', count: 2 },
        { type: 'forbid_flavor', flavor: 'mint' }
      ],
      rewardLabel: 'Unlock Blueberry (+2) & +1 Berry',
      unlockFlavors: ['blueberry'],
      grantFlavors: { blueberry: 2, strawberry: 1 }
    },
    {
      id: 'splitter',
      entityId: 'splitter',
      name: 'Splitter Alien',
      constraints: [
        { type: 'exact_slot', slot: 'top', flavors: ['blueberry'] },
        { type: 'count_min', flavor: 'mint', count: 1 },
        { type: 'require_topping', topping: 'cherry' }
      ],
      rewardLabel: 'Goal!'
    }
  ]
};

const MODE_5_CONFIG: {
  targetSlots: number;
  flavors: FlavorId[];
  toppings: ToppingId[];
  initialLocked: FlavorId[];
  initialStock: SupplyStock;
  customers: SandboxCustomer[];
} = {
  targetSlots: 5,
  flavors: ['strawberry', 'chocolate', 'vanilla', 'mint', 'blueberry', 'banana'],
  toppings: ['drizzle', 'cherry'],
  initialLocked: [],
  initialStock: {
    flavors: {
      strawberry: 3,
      chocolate: 3,
      vanilla: 3,
      mint: 2,
      blueberry: 2,
      banana: 2
    },
    toppings: {
      drizzle: 1,
      cherry: 1
    }
  },
  customers: [
    {
      id: 'spirits_alien',
      entityId: 'spirits_alien',
      name: 'Spirits Alien',
      constraints: [
        { type: 'exact_slot', slot: 'top', flavors: ['strawberry'] },
        { type: 'count_exact', flavor: 'chocolate', count: 2 },
        { type: 'above', top: 'blueberry', bottom: 'vanilla' },
        { type: 'not_adjacent', a: 'vanilla', b: 'strawberry' },
        { type: 'forbid_flavor', flavor: 'mint' },
        { type: 'require_topping', topping: 'drizzle' }
      ],
      rewardLabel: 'Goal!'
    }
  ]
};

export interface IceCreamPlaytestSandboxProps {
  onBack?: () => void;
}

export function IceCreamPlaytestSandbox({ onBack }: IceCreamPlaytestSandboxProps) {
  const [mode, setMode] = useState<SandboxMode>('3scoop');
  const config = mode === '3scoop' ? MODE_3_CONFIG : MODE_5_CONFIG;

  const [stock, setStock] = useState<SupplyStock>(() => ({
    flavors: { ...config.initialStock.flavors },
    toppings: { ...config.initialStock.toppings }
  }));
  const [lockedFlavors, setLockedFlavors] = useState<FlavorId[]>([...config.initialLocked]);
  const [servedIds, setServedIds] = useState<string[]>([]);
  const [selectedId, setSelectedId] = useState<string>(config.customers[0].id);
  const [cone, setCone] = useState<ConeState>({ scoops: [], topping: null });
  const [toast, setToast] = useState<string | null>(null);

  const resetForMode = (nextMode: SandboxMode) => {
    const nextCfg = nextMode === '3scoop' ? MODE_3_CONFIG : MODE_5_CONFIG;
    setMode(nextMode);
    setStock({
      flavors: { ...nextCfg.initialStock.flavors },
      toppings: { ...nextCfg.initialStock.toppings }
    });
    setLockedFlavors([...nextCfg.initialLocked]);
    setServedIds([]);
    setSelectedId(nextCfg.customers[0].id);
    setCone({ scoops: [], topping: null });
    setToast(null);
  };

  const selectedCustomer = useMemo(
    () => config.customers.find((c) => c.id === selectedId) ?? config.customers[0],
    [config.customers, selectedId]
  );

  const isSelectedServed = servedIds.includes(selectedCustomer.id);
  const selectedEval = useMemo(
    () => evaluateCone(cone, selectedCustomer.constraints, config.targetSlots),
    [cone, selectedCustomer.constraints, config.targetSlots]
  );
  const canServeSelected = !isSelectedServed && selectedEval.ok;
  const isVictory = servedIds.length === config.customers.length;

  const handleAddScoop = (flavor: FlavorId) => {
    if (cone.scoops.length >= config.targetSlots) return;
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

    if (selectedCustomer.grantFlavors) {
      for (const [f, count] of Object.entries(selectedCustomer.grantFlavors)) {
        const fid = f as FlavorId;
        nextFlavors[fid] = (nextFlavors[fid] ?? 0) + (count ?? 0);
      }
    }
    if (selectedCustomer.grantToppings) {
      for (const [t, count] of Object.entries(selectedCustomer.grantToppings)) {
        const tid = t as ToppingId;
        nextToppings[tid] = (nextToppings[tid] ?? 0) + (count ?? 0);
      }
    }
    if (selectedCustomer.unlockFlavors?.length) {
      setLockedFlavors((prev) =>
        prev.filter((f) => !selectedCustomer.unlockFlavors!.includes(f))
      );
    }

    const nextServed = [...servedIds, selectedCustomer.id];
    setStock({ flavors: nextFlavors, toppings: nextToppings });
    setServedIds(nextServed);
    setCone({ scoops: [], topping: null });
    setToast(
      selectedCustomer.rewardLabel
        ? `Served ${selectedCustomer.name}! Reward: ${selectedCustomer.rewardLabel}`
        : `Served ${selectedCustomer.name}!`
    );

    const nextCustomer = config.customers.find((c) => !nextServed.includes(c.id));
    if (nextCustomer) {
      setSelectedId(nextCustomer.id);
    }
  };

  return (
    <div
      data-testid="ice-cream-sandbox"
      className="min-h-screen w-full flex flex-col items-center p-4 sm:p-6 gap-5 font-sans"
      style={{
        background:
          'linear-gradient(155deg, #fbcfe8 0%, #f5d0fe 42%, #ddd6fe 78%, #c4b5fd 100%)'
      }}
    >
      {/* Header bar */}
      <div className="w-full max-w-4xl flex flex-wrap items-center justify-between gap-3 bg-white/85 backdrop-blur border-2 border-purple-900 rounded-2xl px-4 py-2.5 shadow-lg">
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
            Ice Cream Cone Playtest
          </h1>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            data-testid="mode-3scoop-btn"
            onClick={() => resetForMode('3scoop')}
            className={`px-3 py-1 rounded-xl text-xs font-black border transition cursor-pointer ${
              mode === '3scoop'
                ? 'bg-purple-800 text-white border-purple-900'
                : 'bg-white text-purple-900 border-purple-300 hover:bg-purple-50'
            }`}
          >
            3-Scoop Cones
          </button>
          <button
            type="button"
            data-testid="mode-5tower-btn"
            onClick={() => resetForMode('5tower')}
            className={`px-3 py-1 rounded-xl text-xs font-black border transition cursor-pointer ${
              mode === '5tower'
                ? 'bg-purple-800 text-white border-purple-900'
                : 'bg-white text-purple-900 border-purple-300 hover:bg-purple-50'
            }`}
          >
            5-Scoop Tower
          </button>
          <button
            type="button"
            data-testid="sandbox-reset-btn"
            onClick={() => resetForMode(mode)}
            className="px-2.5 py-1 rounded-xl text-xs font-black border border-rose-300 bg-white text-rose-700 hover:bg-rose-50 cursor-pointer"
          >
            Reset
          </button>
        </div>
      </div>

      {/* Victory banner */}
      {isVictory && (
        <div
          data-testid="sandbox-victory"
          className="w-full max-w-4xl bg-emerald-500 text-white border-2 border-emerald-800 rounded-2xl px-4 py-3 text-center font-black shadow-xl"
        >
          🎉 All alien orders served! Try the other mode or click Reset to play again.
        </div>
      )}

      {/* Feedback toast */}
      {toast && !isVictory && (
        <div
          data-testid="sandbox-toast"
          className="w-full max-w-4xl bg-white/90 border-2 border-emerald-500 text-emerald-900 rounded-xl px-4 py-2 text-center text-sm font-bold shadow"
        >
          {toast}
        </div>
      )}

      {/* Customers stage */}
      <div className="w-full max-w-4xl flex flex-wrap items-end justify-center gap-6 py-2">
        {config.customers.map((customer) => {
          const served = servedIds.includes(customer.id);
          const selected = customer.id === selectedCustomer.id;
          return (
            <button
              key={customer.id}
              type="button"
              data-testid={`customer-${customer.id}`}
              onClick={() => setSelectedId(customer.id)}
              className={`relative flex flex-col items-center gap-2 rounded-3xl px-4 pt-3 pb-2 border-2 transition cursor-pointer ${
                served
                  ? 'bg-emerald-50/70 border-emerald-400 opacity-75'
                  : selected
                    ? 'bg-white/90 border-purple-900 shadow-2xl scale-105'
                    : 'bg-white/55 border-purple-300 hover:bg-white/80'
              }`}
            >
              {served ? (
                <div className="bg-emerald-500 text-white text-xs font-black rounded-full px-3 py-1 shadow">
                  ✓ Served
                </div>
              ) : (
                <IceCreamConstraintBubble
                  constraints={customer.constraints}
                  targetSlots={config.targetSlots}
                />
              )}

              <div className="scale-[0.8] origin-bottom -my-2 pointer-events-none">
                <SweetAlienSprite
                  entityId={customer.entityId}
                  isGoal={customer.entityId === 'spirits_alien'}
                  isDefeated={served}
                />
              </div>

              <div className="text-xs font-black text-purple-950">{customer.name}</div>
              {customer.rewardLabel && !served && (
                <div className="text-[10px] font-bold text-amber-800 bg-amber-100 border border-amber-300 rounded-full px-2 py-0.5">
                  🎁 {customer.rewardLabel}
                </div>
              )}
            </button>
          );
        })}
      </div>

      {/* Active Order Card + Serving Counter */}
      <div className="w-full max-w-4xl flex flex-col md:flex-row items-center md:items-start justify-center gap-4">
        <IceCreamOrderCard
          title={`${selectedCustomer.name} Order`}
          constraints={selectedCustomer.constraints}
          targetSlots={config.targetSlots}
          currentCone={isSelectedServed ? null : cone}
          className="w-full md:w-auto"
        />

        <IceCreamCounter
          flavors={config.flavors}
          toppings={config.toppings}
          lockedFlavors={lockedFlavors}
          stock={stock}
          cone={cone}
          targetSlots={config.targetSlots}
          canServe={canServeSelected}
          serveLabel={isSelectedServed ? 'Served' : `Serve ${selectedCustomer.name}`}
          onAddScoop={handleAddScoop}
          onToggleTopping={handleToggleTopping}
          onUndoScoop={handleUndo}
          onClearCone={handleClear}
          onServe={handleServe}
          className="w-full md:flex-1"
        />
      </div>
    </div>
  );
}

export default IceCreamPlaytestSandbox;
