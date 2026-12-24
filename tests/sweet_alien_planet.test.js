// Candy Meadow (src/levels/sweet_alien_planet): the rules and the generator, without a screen.
import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { createGameState, findEngineEvent, getLevelRules, legalActions, planWalkthrough, step, tick } from '../src/engine/index.ts';
import LEVEL_REGISTRY from '../src/levels/logicRegistry.ts';
import { coneFitsOrder, coneId, scoopsOf, toppingOf } from '../src/levels/sweet_alien_planet/cones.ts';
import { ALIEN_SPRITE_CONFIGS } from '../src/levels/sweet_alien_planet/data.ts';
import { hasValidSolution } from '../src/levels/sweet_alien_planet/iceCreamLogic.ts';
import { SWEET_ALIEN_PRESETS } from '../src/levels/sweet_alien_planet/presets.ts';
import {
  createScoopShuffle,
  HOUSE_BUCKET,
  LIDS_CLOSE_MS,
  PAID_BUCKET,
  shuffleOf
} from '../src/levels/sweet_alien_planet/scoopShuffleEngine.ts';
import { recipesFor } from '../src/levels/sweet_alien_planet/recipes.ts';
import { countLostPlays, findPlan, tradeGameOf } from '../src/levels/sweet_alien_planet/tradePlan.ts';
import { createRngState } from '../src/engine/rng.ts';
import { createRNG } from '../src/logic/rng.ts';
import { CAMPAIGN_NODES } from '../src/logic/campaign.ts';
import { generateLevelPuzzle } from '../src/logic/generator.ts';

const level = LEVEL_REGISTRY.sweet_alien_planet;
const puzzleOf = (preset = 'easy', seed = 'meadow') =>
  generateLevelPuzzle(level, SWEET_ALIEN_PRESETS[preset].targetSteps, 0, seed);
const newGame = (inventory = [], init = {}) => createGameState(level, puzzleOf(), { inventory, ...init });
const use = (state, entityId, offer = []) => step(state, { type: 'interact', entityId, offer }, level);
/** Plays accepted actions. */
const play = (state, ...actions) =>
  actions.reduce((s, action) => {
    const result = step(s, action, level);
    expect(result.rejected, JSON.stringify(action)).toBeUndefined();
    return result.state;
  }, state);
const pay = (state, ...offer) => play(state, { type: 'interact', entityId: 'ice_cream_girl', offer });
const pick = (bucketId = PAID_BUCKET) => ({ type: 'pickScoop', bucketId });
const SKIP = { type: 'skipMix' };
const LEAVE = { type: 'leaveShuffle' };

describe('Sweet Alien Planet: the level', () => {
  it('is registered, allows free movement, and is not part of the main campaign', () => {
    expect(level.mechanics).toMatchObject({ screens: 2, hasWalls: false, allowFreeMovement: true });
    expect(CAMPAIGN_NODES.map(n => n.levelId)).not.toContain('sweet_alien_planet');
  });

  it('has a sprite file for every alien', () => {
    for (const cfg of Object.values(ALIEN_SPRITE_CONFIGS)) {
      expect(fs.existsSync(path.resolve(process.cwd(), 'public', cfg.spriteSrc)), cfg.spriteSrc).toBe(true);
    }
  });

  it('Easy: every order needs the flavor opened just before it, and the plan wins', () => {
    for (let i = 0; i < 25; i++) {
      const puzzle = puzzleOf('easy', `orders-${i}`);
      const customers = puzzle.puzzleEntities.filter(e => e.order);
      expect(customers.map(c => c.id)).toEqual(['common_alien', 'water_alien_2', 'spirits_alien']);
      const open = ['vanilla', 'strawberry'];
      for (const { id, order } of customers) {
        expect(hasValidSolution(order.rules, order.slots, open), `${id} can be fed`).toBe(true);
        expect(hasValidSolution(order.rules, order.slots, open.slice(0, -1)), `${id} needs ${open.at(-1)}`).toBe(false);
        const next = puzzle.puzzleEntities.find(e => e.guardedBy === id);
        if (next) open.push(next.reward);
      }
      expect(planWalkthrough(level, puzzle)).not.toBeNull();
    }
  });

  it.each(['normal', 'hard', 'expert'])('%s: a trade puzzle that takes a plan, and the plan wins', preset => {
    const { minTrades, lostShare: [atLeast] } = SWEET_ALIEN_PRESETS[preset].trades;
    for (let i = 0; i < 4; i++) {
      const puzzle = puzzleOf(preset, `trades-${i}`);
      const plan = planWalkthrough(level, puzzle);
      expect(plan).not.toBeNull();
      const isTrader = id => puzzle.puzzleEntities.some(e => e.id === id && (e.order || e.requires));
      expect(plan.filter(a => a.type === 'interact' && isTrader(a.entityId)).length).toBeGreaterThanOrEqual(minTrades - 1);
      const game = tradeGameOf(puzzle.puzzleEntities, puzzle.goalEntityId);
      expect(countLostPlays(game, createRNG('careless'), 200) / 200).toBeGreaterThan(atLeast - 0.25);
    }
  });
});

describe('Sweet Alien Planet: what a cone costs', () => {
  const costs = rules => recipesFor({ slots: 3, rules }).map(r => r.cost.join('+')).sort();

  it('two scoops a visit with vanilla, one without', () => {
    expect(costs([{ type: 'exact_slot', slot: 'top', flavors: ['mint'] }, { type: 'count_exact', flavor: 'vanilla', count: 1 }]))
      .toContain('mint+mint');
    const dear = costs([{ type: 'forbid_flavor', flavor: 'vanilla' }]);
    expect(dear.every(cost => cost.split('+').length === 3)).toBe(true);
    expect(costs([{ type: 'require_topping', topping: 'cherry' }]).every(cost => cost.includes('cherry'))).toBe(true);
  });

  it('every recipe, played out, gives a cone that fits', () => {
    const order = { slots: 3, rules: [{ type: 'above', top: 'mint', bottom: 'vanilla' }, { type: 'require_topping', topping: 'cherry' }] };
    for (const { scoops, topping, visits, cost } of recipesFor(order)) {
      let state = newGame([...cost].reverse());
      for (const { pay: item, picks } of visits) state = play(pay(state, item), SKIP, ...picks.map(pick), LEAVE);
      state = pay(state, 'cherry');
      expect(state.inventory).toEqual([coneId(scoops, topping)]);
      expect(coneFitsOrder(state.inventory[0], order)).toBe(true);
    }
  });

  it('finds the plan with the fewest trades, and knows when there is none', () => {
    const entities = [
      { id: 'mint_1', isPreset: 'mint', reward: 'mint' },
      { id: 'detour', requires: ['mint'], reward: 'chocolate', rewardCount: 3 },
      { id: 'exit', order: { slots: 3, rules: [{ type: 'count_exact', flavor: 'chocolate', count: 1 }] } }
    ];
    expect(findPlan(tradeGameOf(entities, 'exit')).map(m => m.entityId)).toEqual(['mint_1', 'detour', 'exit']);
    expect(findPlan(tradeGameOf(entities.filter(e => e.id !== 'detour'), 'exit'))).toBeNull();
  });
});

describe('Sweet Alien Planet: patches and orders', () => {
  it('a patch regrows, and a guarded one opens when its alien is fed', () => {
    const twice = play(newGame(), ...Array(2).fill({ type: 'interact', entityId: 'patch_strawberry', offer: [] }));
    expect(twice.inventory).toEqual(['strawberry', 'strawberry']);

    const guarded = twice.puzzle.puzzleEntities.find(e => e.guardedBy === 'common_alien');
    expect(use(twice, guarded.id).rejected).toEqual({ reason: 'zone_locked', entityId: 'common_alien' });
    const fed = newGame([], { defeated: ['common_alien'] });
    expect(use(fed, guarded.id).state.inventory).toEqual([guarded.reward]);
  });

  it('an alien takes only a finished cone that keeps its rules, and the Spirits Alien is the way out', () => {
    const base = newGame();
    const rules = [{ type: 'exact_slot', slot: 'top', flavors: ['mint'] }];
    const puzzle = {
      ...base.puzzle,
      puzzleEntities: base.puzzle.puzzleEntities.map(e => (e.order ? { ...e, order: { slots: 3, rules } } : e))
    };
    const good = coneId(['vanilla', 'vanilla', 'mint']);
    const upsideDown = coneId(['mint', 'vanilla', 'vanilla']);
    const unfinished = coneId(['vanilla', 'mint']);
    const state = createGameState(level, puzzle, { inventory: ['mint', unfinished, upsideDown, good] });
    for (const refused of ['mint', unfinished, upsideDown]) {
      const result = use(state, 'spirits_alien', [refused]);
      expect(result.rejected?.reason, refused).toBe('requirements_unmet');
      expect(result.state.inventory).toEqual(state.inventory);
    }
    const result = use(state, 'spirits_alien', [good]);
    expect(result.rejected).toBeUndefined();
    expect(result.state.inventory).toEqual(['mint', unfinished, upsideDown]);
    expect(result.state.status).toBe('won');
  });

  it('judges by difficulty: Easy refuses a wrong cone, the others eat it, 3+ stars also hide the verdict', () => {
    const judging = preset => {
      const { eatsWrongCones, hidesVerdict } = puzzleOf(preset).puzzleEntities.find(e => e.id === 'spirits_alien').order;
      return [eatsWrongCones, hidesVerdict];
    };
    expect(Object.keys(SWEET_ALIEN_PRESETS).map(judging)).toEqual([[false, false], [true, false], [true, true], [true, true]]);
  });

  it('a wrong finished cone is eaten for nothing, and the alien waits for the right one', () => {
    const base = newGame();
    const order = { slots: 3, rules: [{ type: 'forbid_flavor', flavor: 'mint' }], eatsWrongCones: true };
    const puzzle = {
      ...base.puzzle,
      puzzleEntities: base.puzzle.puzzleEntities.map(e =>
        (e.order ? { ...e, order, ...(e.isGoal ? {} : { reward: 'mint', rewardCount: 2 }) } : e))
    };
    const wrong = coneId(['mint', 'vanilla', 'vanilla']);
    const good = coneId(['vanilla', 'vanilla', 'vanilla']);
    const unfinished = coneId(['vanilla']);
    const rules = getLevelRules(level.id);
    const alien = puzzle.puzzleEntities.find(e => e.id === 'spirits_alien');
    const state = createGameState(level, puzzle, { inventory: [unfinished, wrong, good] });
    expect(use(state, 'spirits_alien', [unfinished]).rejected?.reason).toBe('requirements_unmet');

    const eaten = use(state, 'spirits_alien', [wrong]);
    expect(eaten.rejected).toBeUndefined();
    expect(eaten.undoable).toBe(true);
    expect(eaten.state).toMatchObject({ inventory: [unfinished, good], defeated: [], status: 'playing' });
    expect(rules.dislikedItem(eaten.state, alien)).toBe(wrong);

    const fed = use(eaten.state, 'spirits_alien', [good]);
    expect(fed.state).toMatchObject({ inventory: [unfinished], defeated: ['spirits_alien'], status: 'won' });
    expect(rules.dislikedItem(fed.state, alien)).toBeNull();
    // The payment is for the right cone only.
    const unpaid = use(state, 'common_alien', [wrong]).state;
    expect(unpaid.inventory).toEqual([unfinished, good]);
    expect(use(unpaid, 'common_alien', [good]).state.inventory).toEqual([unfinished, 'mint', 'mint']);
    // Offered both, it takes the one it likes.
    expect(use(state, 'spirits_alien', [wrong, good]).state).toMatchObject({ inventory: [unfinished, wrong], status: 'won' });
  });

  it('an order can be read from anywhere, also when no cone will do', () => {
    const { state, events, rejected } = use(newGame(), 'spirits_alien');
    expect(rejected).toBeUndefined();
    expect(events).toEqual([{ type: 'EntityInspected', entityId: 'spirits_alien', walked: false }]);
    expect(state.hero).toEqual(newGame().hero);
  });

  it('the Ice Cream Girl eats finished cones, but not one that can still be built on', () => {
    const [finished, unfinished] = [coneId(['mint', 'mint', 'mint']), coneId(['mint'])];
    const result = use(newGame([finished, unfinished]), 'ice_cream_girl', [finished]);
    expect(result.state.inventory).toEqual([unfinished]);
    expect(shuffleOf(result.state)).toBeNull();
    expect(result.undoable).toBe(true);
    expect(use(result.state, 'ice_cream_girl', [unfinished]).rejected?.reason).toBe('requirements_unmet');
  });

  it('a topping goes on a finished cone: the one held out, once', () => {
    const [a, b] = [coneId(['mint', 'mint', 'mint']), coneId(['vanilla', 'mint', 'mint'])];
    const state = pay(newGame(['cherry', a, b, 'cherry']), 'cherry', b);
    expect(state.inventory).toEqual([a, 'cherry', coneId(['vanilla', 'mint', 'mint'], 'cherry')]);
    expect(toppingOf(state.inventory[2])).toBe('cherry');
    expect(use(newGame(['cherry', state.inventory[2]]), 'ice_cream_girl', ['cherry']).rejected?.reason).toBe('requirements_unmet');
  });
});

describe('Sweet Alien Planet: the shuffle', () => {
  it('takes one ingredient and hides it in a bucket; everything else waits', () => {
    const state = pay(newGame(['strawberry', 'strawberry']), 'strawberry');
    expect(state.inventory).toEqual(['strawberry']);
    const shuffle = shuffleOf(state);
    expect(shuffle.phase).toBe('peek');
    expect(shuffle.buckets.find(b => b.id === PAID_BUCKET).flavor).toBe('strawberry');
    expect(use(state, 'patch_strawberry').rejected?.reason).toBe('on_cooldown');
    expect(legalActions(state, level).map(a => a.type)).toEqual(['startMix', 'skipMix']);
    expect(step(state, pick(), level).rejected).toBeDefined();
  });

  it('holds the paid flavor and vanilla, and the rest are empty', () => {
    const { shuffle } = createScoopShuffle(createRngState('late'), {
      paid: 'mint', settings: SWEET_ALIEN_PRESETS.expert.shuffle, coneId: null
    });
    expect(shuffle.buckets.map(bucket => bucket.flavor)).toEqual(['mint', 'vanilla', null, null, null]);
    expect(use(newGame(['cherry']), 'ice_cream_girl', ['cherry']).rejected?.reason).toBe('requirements_unmet');
  });

  it('an empty bucket uses up a pick and leaves the cone alone', () => {
    const picking = play(pay(newGame(['strawberry', coneId(['mint'])]), 'strawberry'), SKIP);
    const result = step(picking, pick('b2'), level);
    expect(result.rejected).toBeUndefined();
    expect(result.undoable).toBe(false);
    expect(result.state.inventory).toEqual([coneId(['mint'])]);
    expect(shuffleOf(result.state)).toMatchObject({ picksLeft: 1, opened: ['b2'], coneId: coneId(['mint']) });
    expect(play(result.state, pick()).inventory).toEqual([coneId(['mint', 'strawberry'])]);
  });

  it('mixes with the clock, and skipping ends in the same order', () => {
    const { swaps, swapMs } = SWEET_ALIEN_PRESETS.easy.shuffle;
    const peek = pay(newGame(['strawberry']), 'strawberry');
    let state = play(peek, { type: 'startMix' });
    state = tick(state, LIDS_CLOSE_MS - 1, level).state;
    expect(shuffleOf(state).swapsDone).toBe(0);
    state = tick(state, 1, level).state;
    expect(shuffleOf(state).swapsDone).toBe(1);
    const waiting = tick(state, 10, level).state;
    expect(shuffleOf(waiting)).toBe(shuffleOf(state));
    state = tick(state, swapMs, level).state;
    expect(shuffleOf(state).swapsDone).toBe(2);
    state = tick(state, swaps * swapMs, level).state;
    expect(shuffleOf(state).phase).toBe('pick');
    expect(shuffleOf(state).slotOrder).toEqual(shuffleOf(play(peek, SKIP)).slotOrder);
  });

  it('really moves the buckets: every swap changes two places', () => {
    const { shuffle } = createScoopShuffle(createRngState('swaps'), {
      paid: 'mint',
      settings: SWEET_ALIEN_PRESETS.expert.shuffle,
      coneId: null
    });
    expect(shuffle.swaps).toHaveLength(SWEET_ALIEN_PRESETS.expert.shuffle.swaps);
    for (const [a, b] of shuffle.swaps) {
      expect(a).not.toBe(b);
      expect(Math.max(a, b)).toBeLessThan(5);
    }
  });

  it('stacks both picks on one cone, in the order they were opened', () => {
    const picking = play(pay(newGame(['strawberry']), 'strawberry'), SKIP);
    const first = play(picking, pick(HOUSE_BUCKET));
    expect(step(first, pick(HOUSE_BUCKET), level).rejected).toBeDefined();
    const done = play(first, pick(PAID_BUCKET));
    expect(done.inventory).toEqual([coneId(['vanilla', 'strawberry'])]);
    expect(shuffleOf(done).picksLeft).toBe(0);
    expect(legalActions(done, level)).toEqual([LEAVE]);
    const left = play(done, LEAVE);
    expect(shuffleOf(left)).toBeNull();
    expect(use(left, 'patch_strawberry').rejected).toBeUndefined();
  });

  it('goes on with the unfinished cone, the one held out, or a new one', () => {
    const [mint, vanilla] = [coneId(['mint']), coneId(['strawberry'])];
    const bag = [mint, vanilla, 'strawberry'];
    expect(shuffleOf(pay(newGame(bag), 'strawberry')).coneId).toBe(mint);
    const chosen = play(pay(newGame(bag), 'strawberry', vanilla), SKIP);
    expect(shuffleOf(chosen).coneId).toBe(vanilla);
    expect(play(chosen, pick()).inventory).toEqual([mint, coneId(['strawberry', 'strawberry'])]);
    const fresh = play(chosen, { type: 'chooseCone', coneId: null }, pick());
    expect(fresh.inventory).toEqual([mint, vanilla, coneId(['strawberry'])]);
  });

  it('never takes payment for a scoop that has nowhere to go', () => {
    const full = ['mint', 'mint'].map((f, i) => coneId([f, 'strawberry', i ? 'mint' : 'strawberry']));
    const noRoom = newGame([...full, 'mint', 'mint', 'strawberry']);
    expect(use(noRoom, 'ice_cream_girl', ['mint']).rejected?.reason).toBe('inventory_full');
    expect(legalActions(noRoom, level)).not.toContainEqual(expect.objectContaining({ entityId: 'ice_cream_girl', offer: ['mint'] }));
    // The last strawberry leaves a free slot behind.
    expect(use(noRoom, 'ice_cream_girl', ['strawberry']).rejected).toBeUndefined();
  });

  it('after an undo the buckets are new ones, and opening a bucket is no undo step', () => {
    const before = newGame(['strawberry']);
    const paid = use(before, 'ice_cream_girl', ['strawberry']);
    expect(paid.undoable).toBe(true);
    const opened = step(play(paid.state, SKIP), pick(), level);
    expect(opened.undoable).toBe(false);
    expect(findEngineEvent(opened, 'ItemsGranted').item).toBe(coneId(['strawberry']));
    const undone = getLevelRules(level.id).resumeUndone(before, opened.state);
    expect(undone.inventory).toEqual(['strawberry']);
    const again = shuffleOf(pay(undone, 'strawberry'));
    const { slotOrder, swaps } = shuffleOf(paid.state);
    expect({ slotOrder: again.slotOrder, swaps: again.swaps }).not.toEqual({ slotOrder, swaps });
  });

  it('reads cones back from their item ids', () => {
    expect(scoopsOf(coneId(['mint', 'strawberry']))).toEqual(['mint', 'strawberry']);
    expect(scoopsOf('strawberry')).toBeNull();
  });
});
