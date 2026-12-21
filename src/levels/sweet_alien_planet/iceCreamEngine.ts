/**
 * Pure, deterministic, serializable engine for Sweet Alien Planet's Ice Cream Shop mini-game.
 * Zero React/DOM/timers/`Date.now()`/`Math.random()` imports.
 */
import {
  generateIceCreamPuzzle,
  type GeneratedIceCreamCustomer,
  type GeneratedIceCreamPuzzle,
  type IceCreamDifficulty
} from './iceCreamGenerator.ts';
import {
  canAffordCone,
  evaluateCone,
  spendStock,
  type ConeEvaluationResult,
  type ConeState,
  type FlavorId,
  type SupplyStock,
  type ToppingId
} from './iceCreamLogic.ts';

function cloneStock(stock: SupplyStock): SupplyStock {
  return {
    flavors: { ...stock.flavors },
    toppings: { ...(stock.toppings ?? {}) }
  };
}

export interface IceCreamGameState {
  difficulty: IceCreamDifficulty;
  seed: string;
  puzzle: GeneratedIceCreamPuzzle;
  stock: SupplyStock;
  lockedFlavors: FlavorId[];
  servedIds: string[];
  selectedCustomerId: string;
  cone: ConeState;
  status: 'playing' | 'won';
}

export type IceCreamAction =
  | { type: 'selectCustomer'; customerId: string }
  | { type: 'addScoop'; flavor: FlavorId }
  | { type: 'toggleTopping'; topping: ToppingId }
  | { type: 'undoScoop' }
  | { type: 'clearCone' }
  | { type: 'serve' }
  | { type: 'reset'; difficulty?: IceCreamDifficulty; seed?: string; puzzle?: GeneratedIceCreamPuzzle };

export type IceCreamEvent =
  | { type: 'CustomerSelected'; customerId: string }
  | { type: 'ScoopAdded'; flavor: FlavorId }
  | { type: 'ToppingChanged'; topping: ToppingId | null }
  | { type: 'ConeCleared' }
  | { type: 'ConeServed'; customerId: string; customerName: string; rewardLabel: string }
  | { type: 'Victory' };

export type IceCreamRejectReason =
  | 'game_over'
  | 'unknown_customer'
  | 'already_served'
  | 'cone_full'
  | 'flavor_locked'
  | 'out_of_stock'
  | 'order_unmet';

export interface IceCreamStepResult {
  state: IceCreamGameState;
  events: IceCreamEvent[];
  rejected?: IceCreamRejectReason;
}

export interface CreateIceCreamOptions {
  difficulty?: IceCreamDifficulty;
  seed?: string;
  puzzle?: GeneratedIceCreamPuzzle;
}

export function createIceCreamGameState(options: CreateIceCreamOptions = {}): IceCreamGameState {
  const difficulty: IceCreamDifficulty = options.difficulty ?? 'normal';
  const seed = (options.seed ?? 'sweet-cones-1').trim() || 'sweet-cones-1';
  const puzzle = options.puzzle ?? generateIceCreamPuzzle(difficulty, seed);
  return {
    difficulty,
    seed: puzzle.seed,
    puzzle,
    stock: cloneStock(puzzle.initialStock),
    lockedFlavors: [...puzzle.initialLockedFlavors],
    servedIds: [],
    selectedCustomerId: puzzle.customers[0].id,
    cone: { scoops: [], topping: null },
    status: 'playing'
  };
}

export function selectSelectedCustomer(state: IceCreamGameState): GeneratedIceCreamCustomer {
  return state.puzzle.customers.find(c => c.id === state.selectedCustomerId) ?? state.puzzle.customers[0];
}

export function selectConeEvaluation(state: IceCreamGameState): ConeEvaluationResult {
  const customer = selectSelectedCustomer(state);
  return evaluateCone(state.cone, customer.constraints, customer.targetSlots);
}

export function canServeSelectedCustomer(state: IceCreamGameState): boolean {
  if (state.status !== 'playing') return false;
  const customer = selectSelectedCustomer(state);
  if (state.servedIds.includes(customer.id)) return false;
  return selectConeEvaluation(state).ok && canAffordCone(state.stock, state.cone);
}

export function stepIceCreamGame(state: IceCreamGameState, action: IceCreamAction): IceCreamStepResult {
  if (action.type === 'reset') {
    return {
      state: createIceCreamGameState({
        difficulty: action.difficulty ?? state.difficulty,
        seed: action.seed ?? state.seed,
        puzzle: action.puzzle
      }),
      events: []
    };
  }

  if (action.type === 'selectCustomer') {
    const nextCustomer = state.puzzle.customers.find(c => c.id === action.customerId);
    if (!nextCustomer) return { state, events: [], rejected: 'unknown_customer' };
    return {
      state: {
        ...state,
        selectedCustomerId: nextCustomer.id,
        cone: {
          ...state.cone,
          scoops: state.cone.scoops.slice(0, nextCustomer.targetSlots)
        }
      },
      events: [{ type: 'CustomerSelected', customerId: nextCustomer.id }]
    };
  }

  if (state.status !== 'playing') {
    return { state, events: [], rejected: 'game_over' };
  }

  const selected = selectSelectedCustomer(state);

  switch (action.type) {
    case 'addScoop': {
      if (state.cone.scoops.length >= selected.targetSlots) {
        return { state, events: [], rejected: 'cone_full' };
      }
      if (state.lockedFlavors.includes(action.flavor)) {
        return { state, events: [], rejected: 'flavor_locked' };
      }
      const stagedCount = state.cone.scoops.filter(f => f === action.flavor).length;
      if (stagedCount >= (state.stock.flavors[action.flavor] ?? 0)) {
        return { state, events: [], rejected: 'out_of_stock' };
      }
      return {
        state: {
          ...state,
          cone: {
            ...state.cone,
            scoops: [...state.cone.scoops, action.flavor]
          }
        },
        events: [{ type: 'ScoopAdded', flavor: action.flavor }]
      };
    }

    case 'toggleTopping': {
      if (state.cone.topping === action.topping) {
        return {
          state: { ...state, cone: { ...state.cone, topping: null } },
          events: [{ type: 'ToppingChanged', topping: null }]
        };
      }
      if ((state.stock.toppings?.[action.topping] ?? 0) <= 0) {
        return { state, events: [], rejected: 'out_of_stock' };
      }
      return {
        state: { ...state, cone: { ...state.cone, topping: action.topping } },
        events: [{ type: 'ToppingChanged', topping: action.topping }]
      };
    }

    case 'undoScoop': {
      if (state.cone.scoops.length > 0) {
        return {
          state: { ...state, cone: { ...state.cone, scoops: state.cone.scoops.slice(0, -1) } },
          events: []
        };
      }
      if (state.cone.topping !== null && state.cone.topping !== undefined) {
        return {
          state: { ...state, cone: { ...state.cone, topping: null } },
          events: [{ type: 'ToppingChanged', topping: null }]
        };
      }
      return { state, events: [] };
    }

    case 'clearCone': {
      return {
        state: { ...state, cone: { scoops: [], topping: null } },
        events: [{ type: 'ConeCleared' }]
      };
    }

    case 'serve': {
      if (state.servedIds.includes(selected.id)) {
        return { state, events: [], rejected: 'already_served' };
      }
      const evaluation = evaluateCone(state.cone, selected.constraints, selected.targetSlots);
      if (!evaluation.ok) {
        return { state, events: [], rejected: 'order_unmet' };
      }
      if (!canAffordCone(state.stock, state.cone)) {
        return { state, events: [], rejected: 'out_of_stock' };
      }

      const afterSpend = spendStock(state.stock, state.cone);
      const nextFlavors = { ...afterSpend.flavors };
      const nextToppings = { ...(afterSpend.toppings ?? {}) };
      for (const [f, count] of Object.entries(selected.grantFlavors)) {
        const fid = f as FlavorId;
        nextFlavors[fid] = (nextFlavors[fid] ?? 0) + (count ?? 0);
      }
      for (const [t, count] of Object.entries(selected.grantToppings)) {
        const tid = t as ToppingId;
        nextToppings[tid] = (nextToppings[tid] ?? 0) + (count ?? 0);
      }
      const nextLocked = selected.unlockFlavors.length > 0
        ? state.lockedFlavors.filter(f => !selected.unlockFlavors.includes(f))
        : state.lockedFlavors;
      const nextServed = [...state.servedIds, selected.id];
      const nextCustomer = state.puzzle.customers.find(c => !nextServed.includes(c.id));
      const isWon = nextServed.length === state.puzzle.customers.length;

      const events: IceCreamEvent[] = [
        {
          type: 'ConeServed',
          customerId: selected.id,
          customerName: selected.name,
          rewardLabel: selected.rewardLabel
        }
      ];
      if (isWon) events.push({ type: 'Victory' });

      return {
        state: {
          ...state,
          stock: { flavors: nextFlavors, toppings: nextToppings },
          lockedFlavors: nextLocked,
          servedIds: nextServed,
          selectedCustomerId: nextCustomer ? nextCustomer.id : state.selectedCustomerId,
          cone: { scoops: [], topping: null },
          status: isWon ? 'won' : 'playing'
        },
        events
      };
    }
  }
}
