// Sweet Alien Planet mini-game engines (docs/HEADLESS_ENGINE_PLAN.md Phase 5): purity, determinism,
// non-mutation, JSON serializability, and full play-throughs for Bucket Shuffle and Ice Cream Shop.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  createBucketShuffleState,
  nextBucketShuffleDelayMs,
  stepBucketShuffle,
  tickBucketShuffle
} from '../src/levels/sweet_alien_planet/bucketShuffleEngine.ts';
import { findTargetFinalSlot } from '../src/levels/sweet_alien_planet/bucketShuffleLogic.ts';
import {
  canServeSelectedCustomer,
  createIceCreamGameState,
  stepIceCreamGame
} from '../src/levels/sweet_alien_planet/iceCreamEngine.ts';

const deepFreeze = obj => {
  if (obj && typeof obj === 'object' && !Object.isFrozen(obj)) {
    Object.freeze(obj);
    for (const v of Object.values(obj)) deepFreeze(v);
  }
  return obj;
};

describe('Sweet Alien mini-game engine purity', () => {
  it('bucketShuffleEngine.ts and iceCreamEngine.ts use no React, DOM, timers, Date.now or Math.random', () => {
    const dir = path.resolve(import.meta.dirname, '..', 'src', 'levels', 'sweet_alien_planet');
    const forbidden = /\b(react|document|window|setTimeout|setInterval|requestAnimationFrame|Date\.now|Math\.random)\b/;
    for (const file of ['bucketShuffleEngine.ts', 'iceCreamEngine.ts']) {
      const code = fs.readFileSync(path.join(dir, file), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
      expect(code, file).not.toMatch(forbidden);
    }
  });
});

describe('Bucket Shuffle engine', () => {
  it('runs deterministic peek → close → swaps → pick → reveal → victory across all rounds', () => {
    let state = deepFreeze(createBucketShuffleState({ difficulty: 'easy', seed: 'eng-bucket-1' }));
    expect(JSON.parse(JSON.stringify(state))).toEqual(state);
    expect(stepBucketShuffle(state, { type: 'pickBucket', bucketId: state.round.buckets[0].id }).rejected).toBe('invalid_phase');
    expect(stepBucketShuffle(state, { type: 'nextRound' }).rejected).toBe('invalid_phase');

    for (let r = 0; r < state.roundCount; r++) {
      const start = stepBucketShuffle(state, { type: 'startShuffle' });
      expect(start.rejected).toBeUndefined();
      state = deepFreeze(start.state);
      expect(state.phase).toBe('closing');
      expect(stepBucketShuffle(state, { type: 'startShuffle' }).rejected).toBe('invalid_phase');

      let guard = 0;
      while (state.phase === 'closing' || state.phase === 'shuffling') {
        const delay = nextBucketShuffleDelayMs(state);
        expect(delay).not.toBeNull();
        const ticked = tickBucketShuffle(state, delay);
        state = deepFreeze(ticked.state);
        expect(++guard).toBeLessThan(30);
      }
      expect(state.phase).toBe('pick');
      expect(nextBucketShuffleDelayMs(state)).toBeNull();

      const winningSlot = findTargetFinalSlot(state.round);
      const winningBucketId = state.slotOrder[winningSlot];
      expect(stepBucketShuffle(state, { type: 'pickBucket', bucketId: 'nope' }).rejected).toBe('unknown_bucket');

      const picked = stepBucketShuffle(state, { type: 'pickBucket', bucketId: winningBucketId });
      expect(picked.rejected).toBeUndefined();
      expect(picked.events).toEqual([{ type: 'BucketPicked', bucketId: winningBucketId, correct: true }]);
      state = deepFreeze(picked.state);
      expect(state.phase).toBe('reveal');

      const next = stepBucketShuffle(state, { type: 'nextRound' });
      expect(next.rejected).toBeUndefined();
      state = deepFreeze(next.state);
    }

    expect(state.phase).toBe('victory');
    expect(state.score).toBe(state.roundCount);
  });

  it('handles wrong pick and retryRound cleanly', () => {
    let state = createBucketShuffleState({ difficulty: 'easy', seed: 'eng-bucket-retry' });
    state = stepBucketShuffle(state, { type: 'startShuffle' }).state;
    state = tickBucketShuffle(state, 10000).state;
    expect(state.phase).toBe('pick');
    const wrongBucket = state.round.buckets.find(b => b.flavor !== state.round.targetFlavor);
    const picked = stepBucketShuffle(state, { type: 'pickBucket', bucketId: wrongBucket.id });
    expect(picked.state.lastCorrect).toBe(false);
    expect(picked.state.score).toBe(0);
    const retried = stepBucketShuffle(picked.state, { type: 'retryRound' });
    expect(retried.state.phase).toBe('peek');
    expect(retried.state.pickedBucketId).toBeNull();
    expect(retried.state.swapProgress).toBe(0);
  });
});

describe('Ice Cream Shop engine', () => {
  for (const difficulty of ['easy', 'normal', 'hard', 'expert']) {
    it(`plays through a generated ${difficulty} puzzle to victory without mutating state`, () => {
      let state = deepFreeze(createIceCreamGameState({ difficulty, seed: `eng-ic-${difficulty}` }));
      expect(JSON.parse(JSON.stringify(state))).toEqual(state);

      for (const cid of state.puzzle.solutionOrder) {
        const customer = state.puzzle.customers.find(c => c.id === cid);
        state = deepFreeze(stepIceCreamGame(state, { type: 'selectCustomer', customerId: cid }).state);
        for (const f of customer.sampleSolution.scoops) {
          const added = stepIceCreamGame(state, { type: 'addScoop', flavor: f });
          expect(added.rejected).toBeUndefined();
          state = deepFreeze(added.state);
        }
        if (customer.sampleSolution.topping) {
          const topped = stepIceCreamGame(state, { type: 'toggleTopping', topping: customer.sampleSolution.topping });
          expect(topped.rejected).toBeUndefined();
          state = deepFreeze(topped.state);
        }
        expect(canServeSelectedCustomer(state)).toBe(true);
        const served = stepIceCreamGame(state, { type: 'serve' });
        expect(served.rejected).toBeUndefined();
        expect(served.events.some(e => e.type === 'ConeServed' && e.customerId === cid)).toBe(true);
        state = deepFreeze(served.state);
      }

      expect(state.status).toBe('won');
      expect(stepIceCreamGame(state, { type: 'clearCone' }).rejected).toBe('game_over');
    });
  }

  it('enforces cone_full, flavor_locked, out_of_stock, order_unmet, already_served, and trims on customer switch', () => {
    let state = createIceCreamGameState({ difficulty: 'normal', seed: 'eng-ic-rules' });
    // Serve nothing yet: order_unmet
    expect(stepIceCreamGame(state, { type: 'serve' }).rejected).toBe('order_unmet');

    // Locked flavor rejected
    if (state.lockedFlavors.length > 0) {
      expect(stepIceCreamGame(state, { type: 'addScoop', flavor: state.lockedFlavors[0] }).rejected).toBe('flavor_locked');
    }

    // Select 5-scoop finale and trim back to 3-scoop customer
    const first = state.puzzle.customers[0];
    const finale = state.puzzle.customers.find(c => c.isFinale);
    state = stepIceCreamGame(state, { type: 'selectCustomer', customerId: finale.id }).state;
    const avail = state.puzzle.flavors.filter(f => !state.lockedFlavors.includes(f));
    while (state.cone.scoops.length < finale.targetSlots) {
      const f = avail.find(fl => state.cone.scoops.filter(s => s === fl).length < (state.stock.flavors[fl] ?? 0));
      if (!f) break;
      state = stepIceCreamGame(state, { type: 'addScoop', flavor: f }).state;
    }
    if (state.cone.scoops.length === finale.targetSlots) {
      expect(stepIceCreamGame(state, { type: 'addScoop', flavor: avail[0] }).rejected).toBe('cone_full');
    }
    state = stepIceCreamGame(state, { type: 'selectCustomer', customerId: first.id }).state;
    expect(state.cone.scoops.length).toBeLessThanOrEqual(first.targetSlots);

    // Clear and undo
    state = stepIceCreamGame(state, { type: 'clearCone' }).state;
    expect(state.cone).toEqual({ scoops: [], topping: null });

    // Unknown customer rejected
    expect(stepIceCreamGame(state, { type: 'selectCustomer', customerId: 'nobody' }).rejected).toBe('unknown_customer');

    // Exhausted stock rejected
    const outOfStockState = { ...state, stock: { flavors: { vanilla: 0 }, toppings: { cherry: 0 } }, lockedFlavors: [] };
    expect(stepIceCreamGame(outOfStockState, { type: 'addScoop', flavor: 'vanilla' }).rejected).toBe('out_of_stock');
    expect(stepIceCreamGame(outOfStockState, { type: 'toggleTopping', topping: 'cherry' }).rejected).toBe('out_of_stock');

    // Already served rejected
    const alreadyServedState = { ...state, servedIds: [first.id] };
    expect(stepIceCreamGame(alreadyServedState, { type: 'serve' }).rejected).toBe('already_served');
  });
});
