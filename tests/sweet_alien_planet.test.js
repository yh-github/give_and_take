// Candy Meadow (src/levels/sweet_alien_planet): the rules and the generator, without a screen.
import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { createGameState, findEngineEvent, getLevelRules, legalActions, planWalkthrough, step, tick } from '../src/engine/index.ts';
import LEVEL_REGISTRY from '../src/levels/logicRegistry.ts';
import { coneId, scoopsOf } from '../src/levels/sweet_alien_planet/cones.ts';
import { ALIEN_SPRITE_CONFIGS } from '../src/levels/sweet_alien_planet/data.ts';
import { hasValidSolution } from '../src/levels/sweet_alien_planet/iceCreamLogic.ts';
import { SWEET_ALIEN_PRESETS } from '../src/levels/sweet_alien_planet/presets.ts';
import {
  createScoopShuffle,
  LIDS_CLOSE_MS,
  PAID_BUCKET,
  shuffleOf
} from '../src/levels/sweet_alien_planet/scoopShuffleEngine.ts';
import { createRngState } from '../src/engine/rng.ts';
import { CAMPAIGN_NODES } from '../src/logic/campaign.ts';
import { generateLevelPuzzle } from '../src/logic/generator.ts';

const level = LEVEL_REGISTRY.sweet_alien_planet;
const puzzleOf = (preset = 'normal', seed = 'meadow') =>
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
    expect(level.mechanics).toMatchObject({ screens: 1, hasWalls: false, allowFreeMovement: true });
    expect(CAMPAIGN_NODES.map(n => n.levelId)).not.toContain('sweet_alien_planet');
  });

  it('has a sprite file for every alien', () => {
    for (const cfg of Object.values(ALIEN_SPRITE_CONFIGS)) {
      expect(fs.existsSync(path.resolve(process.cwd(), 'public', cfg.spriteSrc)), cfg.spriteSrc).toBe(true);
    }
  });

  it.each(Object.keys(SWEET_ALIEN_PRESETS))('%s: every order needs the flavor opened just before it, and the plan wins', preset => {
    for (let i = 0; i < 25; i++) {
      const puzzle = puzzleOf(preset, `orders-${i}`);
      const { rulesPerOrder } = SWEET_ALIEN_PRESETS[preset];
      const customers = puzzle.puzzleEntities.filter(e => e.order);
      expect(customers.map(c => c.id)).toEqual(['common_alien', 'water_alien', 'spirits_alien']);
      const open = puzzle.puzzleEntities.filter(e => e.role === 'patch' && !e.guardedBy).map(e => e.reward);
      expect(open).toHaveLength(2);
      let newest = null;
      customers.forEach(({ id, order }, n) => {
        expect(order.rules.length).toBeGreaterThan(0);
        expect(order.rules.length).toBeLessThanOrEqual(rulesPerOrder[n]);
        expect(hasValidSolution(order.rules, order.slots, open), `${id} can be fed`).toBe(true);
        if (newest) expect(hasValidSolution(order.rules, order.slots, open.filter(f => f !== newest)), `${id} needs ${newest}`).toBe(false);
        newest = puzzle.puzzleEntities.find(e => e.guardedBy === id)?.reward ?? null;
        if (newest) open.push(newest);
      });
      expect(planWalkthrough(level, puzzle)).not.toBeNull();
    }
  });
});

describe('Sweet Alien Planet: patches, orders and the trash can', () => {
  it('a patch regrows, and a guarded one opens when its alien is fed', () => {
    const twice = play(newGame(), ...Array(2).fill({ type: 'interact', entityId: 'patch_vanilla', offer: [] }));
    expect(twice.inventory).toEqual(['vanilla', 'vanilla']);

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
      puzzleEntities: base.puzzle.puzzleEntities.map(e => (e.order ? { ...e, order } : e))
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
    // Offered both, it takes the one it likes.
    expect(use(state, 'spirits_alien', [wrong, good]).state).toMatchObject({ inventory: [unfinished, wrong], status: 'won' });
  });

  it('an order can be read from anywhere, also when no cone will do', () => {
    const { state, events, rejected } = use(newGame(), 'spirits_alien');
    expect(rejected).toBeUndefined();
    expect(events).toEqual([{ type: 'EntityInspected', entityId: 'spirits_alien', walked: false }]);
    expect(state.hero).toEqual(newGame().hero);
  });

  it('the Splitter eats anything, one at a time, and can be undone', () => {
    const cone = coneId(['mint']);
    const result = use(newGame(['mint', 'mint', cone]), 'splitter', [cone]);
    expect(result.state.inventory).toEqual(['mint', 'mint']);
    expect(result.undoable).toBe(true);
    expect(use(result.state, 'splitter', ['mint']).state.inventory).toEqual(['mint']);
  });
});

describe('Sweet Alien Planet: the shuffle', () => {
  it('takes one ingredient and hides it in a bucket; everything else waits', () => {
    const state = pay(newGame(['vanilla', 'vanilla']), 'vanilla');
    expect(state.inventory).toEqual(['vanilla']);
    const shuffle = shuffleOf(state);
    expect(shuffle.phase).toBe('peek');
    expect(shuffle.buckets.find(b => b.id === PAID_BUCKET).flavor).toBe('vanilla');
    expect(use(state, 'patch_strawberry').rejected?.reason).toBe('on_cooldown');
    expect(legalActions(state, level).map(a => a.type)).toEqual(['startMix', 'skipMix']);
    expect(step(state, pick(), level).rejected).toBeDefined();
  });

  it('holds the paid flavor and one other open flavor, and the rest are empty', () => {
    for (let i = 0; i < 40; i++) {
      const { buckets } = shuffleOf(pay(newGame(['vanilla'], { seed: `buckets-${i}` }), 'vanilla'));
      expect(buckets.map(b => b.flavor)).toEqual(['vanilla', 'strawberry', null]);
    }
    const others = new Set();
    for (let i = 0; i < 40; i++) {
      const { shuffle } = createScoopShuffle(createRngState(`late-${i}`), {
        paid: 'mint',
        flavors: ['strawberry', 'vanilla', 'chocolate', 'mint'],
        settings: SWEET_ALIEN_PRESETS.expert.shuffle,
        coneId: null
      });
      const [paid, other, ...rest] = shuffle.buckets.map(b => b.flavor);
      expect(paid).toBe('mint');
      expect(rest).toEqual([null, null, null]);
      others.add(other);
    }
    expect([...others].sort()).toEqual(['chocolate', 'strawberry', 'vanilla']);
  });

  it('an empty bucket uses up a pick and leaves the cone alone', () => {
    const picking = play(pay(newGame(['vanilla', coneId(['mint'])]), 'vanilla'), SKIP);
    const result = step(picking, pick('b2'), level);
    expect(result.rejected).toBeUndefined();
    expect(result.undoable).toBe(false);
    expect(result.state.inventory).toEqual([coneId(['mint'])]);
    expect(shuffleOf(result.state)).toMatchObject({ picksLeft: 1, opened: ['b2'], coneId: coneId(['mint']) });
    expect(play(result.state, pick()).inventory).toEqual([coneId(['mint', 'vanilla'])]);
  });

  it('mixes with the clock, and skipping ends in the same order', () => {
    const { swaps, swapMs } = SWEET_ALIEN_PRESETS.normal.shuffle;
    const peek = pay(newGame(['vanilla']), 'vanilla');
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
      flavors: ['mint', 'vanilla'],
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
    const picking = play(pay(newGame(['vanilla']), 'vanilla'), SKIP);
    const first = play(picking, pick('b1'));
    expect(step(first, pick('b1'), level).rejected).toBeDefined();
    const done = play(first, pick(PAID_BUCKET));
    expect(done.inventory).toEqual([coneId(['strawberry', 'vanilla'])]);
    expect(shuffleOf(done).picksLeft).toBe(0);
    expect(legalActions(done, level)).toEqual([LEAVE]);
    const left = play(done, LEAVE);
    expect(shuffleOf(left)).toBeNull();
    expect(use(left, 'patch_vanilla').rejected).toBeUndefined();
  });

  it('goes on with the unfinished cone, the one held out, or a new one', () => {
    const [mint, vanilla] = [coneId(['mint']), coneId(['vanilla'])];
    const bag = [mint, vanilla, 'strawberry'];
    expect(shuffleOf(pay(newGame(bag), 'strawberry')).coneId).toBe(mint);
    const chosen = play(pay(newGame(bag), 'strawberry', vanilla), SKIP);
    expect(shuffleOf(chosen).coneId).toBe(vanilla);
    expect(play(chosen, pick()).inventory).toEqual([mint, coneId(['vanilla', 'strawberry'])]);
    const fresh = play(chosen, { type: 'chooseCone', coneId: null }, pick());
    expect(fresh.inventory).toEqual([mint, vanilla, coneId(['strawberry'])]);
  });

  it('never takes payment for a scoop that has nowhere to go', () => {
    const full = ['mint', 'mint'].map((f, i) => coneId([f, 'vanilla', i ? 'mint' : 'vanilla']));
    const noRoom = newGame([...full, 'strawberry', 'vanilla', 'vanilla']);
    expect(use(noRoom, 'ice_cream_girl', ['vanilla']).rejected?.reason).toBe('inventory_full');
    expect(legalActions(noRoom, level)).not.toContainEqual(expect.objectContaining({ entityId: 'ice_cream_girl', offer: ['vanilla'] }));
    // The last strawberry leaves a free slot behind.
    expect(use(noRoom, 'ice_cream_girl', ['strawberry']).rejected).toBeUndefined();
  });

  it('after an undo the buckets are new ones, and opening a bucket is no undo step', () => {
    const before = newGame(['vanilla']);
    const paid = use(before, 'ice_cream_girl', ['vanilla']);
    expect(paid.undoable).toBe(true);
    const opened = step(play(paid.state, SKIP), pick(), level);
    expect(opened.undoable).toBe(false);
    expect(findEngineEvent(opened, 'ItemsGranted').item).toBe(coneId(['vanilla']));
    const undone = getLevelRules(level.id).resumeUndone(before, opened.state);
    expect(undone.inventory).toEqual(['vanilla']);
    const again = shuffleOf(pay(undone, 'vanilla'));
    const { slotOrder, swaps } = shuffleOf(paid.state);
    expect({ slotOrder: again.slotOrder, swaps: again.swaps }).not.toEqual({ slotOrder, swaps });
  });

  it('reads cones back from their item ids', () => {
    expect(scoopsOf(coneId(['mint', 'vanilla']))).toEqual(['mint', 'vanilla']);
    expect(scoopsOf('vanilla')).toBeNull();
  });
});
