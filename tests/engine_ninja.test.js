// Ninja Garden engine module (docs/HEADLESS_ENGINE_PLAN.md Phase 5): purity, hiding/glints/adaptation,
// lantern toggle & light-flee, gong scatter, quick light sweep, critters, passive adaptation, storm lightning,
// dark-step clamping, settings parity, and save/restore round-trip.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  createGameState,
  getLevelDefinition,
  getLevelRules,
  restoreGameState,
  serializeGameState,
  step,
  tick
} from '../src/engine/index.ts';
import {
  DEFAULT_LIT_BRAZIERS,
  GARDEN_BRAZIERS,
  GARDEN_SCREENS,
  HIDING_SPOTS,
  getNinjaGardenObstacleSegments
} from '../src/levels/ninja_garden/data.ts';
import {
  SWEEP_COOLDOWN_MS,
  SWEEP_DURATION_MS,
  computeBrazierLightPolygons,
  getNinjaPeekPhase,
  isPointInBrazierLight
} from '../src/levels/ninja_garden/logic.ts';
import {
  normalizeNinjaGardenSettings,
  resolveNinjaGardenSettings
} from '../src/levels/ninja_garden/presets.ts';
import { ninjaGardenRules } from '../src/levels/ninja_garden/rules.ts';
import {
  adaptationMovesOf,
  crittersOf,
  getGardenSettings,
  gongOf,
  hideUntilOf,
  hidingSlotsOf,
  isGongCoolingDownAt,
  isSweepActiveAt,
  isSweepCoolingDownAt,
  lightningIntensityAt,
  lightningOf,
  litBraziersOf,
  selectNinjaGlints,
  sweepOf
} from '../src/levels/ninja_garden/time.ts';
import { NINJA_GARDEN_CONFIG } from '../src/levels/ninja_garden/config.ts';
import { loadFrozenPuzzle } from './fixtures/puzzleFixtures.ts';

const deepFreeze = obj => {
  if (obj && typeof obj === 'object' && !Object.isFrozen(obj)) {
    Object.freeze(obj);
    for (const v of Object.values(obj)) deepFreeze(v);
  }
  return obj;
};

const garden = (init = {}) => {
  const level = getLevelDefinition('ninja_garden');
  const puzzle = loadFrozenPuzzle('ninja_garden');
  return createGameState(level, puzzle, init);
};

describe('Ninja Garden engine purity and init', () => {
  it('config, time, and rules modules use no React, DOM, timers, Date.now or Math.random', () => {
    const dir = path.resolve(import.meta.dirname, '..', 'src', 'levels', 'ninja_garden');
    const forbidden = /\b(react|document|window|setTimeout|setInterval|requestAnimationFrame|Date\.now|Math\.random)\b/;
    for (const file of ['config.ts', 'time.ts', 'rules.ts']) {
      const code = fs.readFileSync(path.join(dir, file), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
      expect(code, file).not.toMatch(forbidden);
    }
  });

  it('initializes lit braziers, hiding slots, critters, and JSON-serializable state', () => {
    const state = garden();
    expect(litBraziersOf(state)).toEqual([...DEFAULT_LIT_BRAZIERS]);
    const ninjas = state.puzzle.puzzleEntities.filter(e => e.id.startsWith('ninja_'));
    const slots = hidingSlotsOf(state);
    for (const n of ninjas) {
      expect(typeof slots[n.id]).toBe('string');
      expect(HIDING_SPOTS.some(s => s.id === slots[n.id])).toBe(true);
    }
    expect(crittersOf(state).length).toBe(getGardenSettings(state).critterCount);
    expect(JSON.parse(JSON.stringify(state.levelState))).toEqual(state.levelState);
  });

  it('settings hooks match presets helpers', () => {
    expect(
      ninjaGardenRules.resolveSettings({ saved: null, explicit: null, targetSteps: 7, numDiggers: 2 })
    ).toEqual(resolveNinjaGardenSettings(7, null));
    const custom = { portalSections: 4, ninjaCount: 5, critterCount: 2 };
    expect(ninjaGardenRules.normalizeSettings(custom)).toEqual(normalizeNinjaGardenSettings(custom));
  });

  it('save/restore preserves Ninja Garden levelState', () => {
    let s = garden();
    s = step(s, { type: 'triggerSweep' }).state;
    s = tick(s, 500).state;
    const saved = serializeGameState(s);
    const restored = restoreGameState(getLevelDefinition('ninja_garden'), s.puzzle, saved, {
      seed: s.seed,
      settings: s.settings
    });
    expect(restored.clockMs).toBe(s.clockMs);
    expect(sweepOf(restored)).toEqual(sweepOf(s));
    expect(hidingSlotsOf(restored)).toEqual(hidingSlotsOf(s));
    expect(crittersOf(restored)).toEqual(crittersOf(s));
  });
});

describe('Ninja Garden actions', () => {
  it('toggleBrazier lights a lantern, flushes exposed ninjas into dark spots, and resets adaptation in light', () => {
    const segs = getNinjaGardenObstacleSegments(GARDEN_SCREENS);
    const target = GARDEN_BRAZIERS.flatMap(b => {
      const polys = computeBrazierLightPolygons([b.id], segs, GARDEN_SCREENS);
      return HIDING_SPOTS
        .filter(s => isPointInBrazierLight(s, polys, GARDEN_SCREENS))
        .map(s => ({ brazier: b, spot: s }));
    })[0];
    expect(target).toBeTruthy();

    const base = garden();
    const firstNinja = base.puzzle.puzzleEntities.find(e => e.id.startsWith('ninja_'));
    const start = deepFreeze(garden({
      levelState: {
        litBraziers: [],
        adaptationMoves: 3,
        hidingSlots: { ...hidingSlotsOf(base), [firstNinja.id]: target.spot.id }
      }
    }));

    const r = step(start, { type: 'toggleBrazier', brazierId: target.brazier.id });
    expect(r.rejected).toBeUndefined();
    expect(r.undoable).toBe(true);
    expect(litBraziersOf(r.state)).toContain(target.brazier.id);
    expect(adaptationMovesOf(r.state)).toBe(0);
    expect(hidingSlotsOf(r.state)[firstNinja.id]).not.toBe(target.spot.id);
    expect(hideUntilOf(r.state)[firstNinja.id]).toBe(start.clockMs + NINJA_GARDEN_CONFIG.lightFleeHideMs);
    const fleeEv = r.events.find(e => e.type === 'LevelEvent' && e.name === 'ninjasFledLight');
    expect(fleeEv).toBeTruthy();
    expect(fleeEv.data.fledIds).toContain(firstNinja.id);

    // Extinguishing leaves the hero dazzled at 0; subsequent dark moves advance toward adaptMoves.
    const ext = step(r.state, { type: 'toggleBrazier', brazierId: target.brazier.id });
    expect(litBraziersOf(ext.state)).not.toContain(target.brazier.id);
    expect(adaptationMovesOf(ext.state)).toBe(0);
    const walkDark = step(ext.state, { type: 'moveTo', x: 18, y: 80 });
    expect(walkDark.rejected).toBeUndefined();
    expect(adaptationMovesOf(walkDark.state)).toBe(1);
  });

  it('moveTo rejects walls/pond, clamps long dark steps, and hops a critter every 3rd walk', () => {
    const start = deepFreeze(garden({
      hero: { x: 20, y: 88, zone: 1 },
      levelState: {
        litBraziers: [],
        adaptationMoves: 0,
        critters: [{ id: 'critter_1', kind: 'frog', perchId: 'perch_pond_rock' }]
      }
    }));
    expect(step(start, { type: 'moveTo', x: 2, y: 50 }).rejected?.reason).toBe('impassable');
    expect(step(start, { type: 'moveTo', x: 50, y: 2 }).rejected?.reason).toBe('impassable');

    const clamped = step(start, { type: 'moveTo', x: 85, y: 20 });
    expect(clamped.rejected).toBeUndefined();
    expect(clamped.events.some(e => e.type === 'LevelEvent' && e.name === 'darkStepClamped')).toBe(true);
    expect(adaptationMovesOf(clamped.state)).toBe(1);

    const w2 = step(clamped.state, { type: 'moveTo', x: 22, y: 88 });
    const w3 = step(w2.state, { type: 'moveTo', x: 24, y: 88 });
    expect(w3.events.some(e => e.type === 'LevelEvent' && e.name === 'critterHopped')).toBe(true);
  });

  it('triggerSweep and tick enforce active and cooldown windows', () => {
    let s = garden();
    const first = step(s, { type: 'triggerSweep' });
    expect(first.rejected).toBeUndefined();
    expect(first.undoable).toBe(false);
    expect(isSweepActiveAt(sweepOf(first.state), first.state.clockMs)).toBe(true);
    expect(step(first.state, { type: 'triggerSweep' }).rejected?.reason).toBe('on_cooldown');

    const ended = tick(first.state, SWEEP_DURATION_MS);
    expect(ended.events.some(e => e.type === 'LevelEvent' && e.name === 'sweepEnded')).toBe(true);
    expect(isSweepActiveAt(sweepOf(ended.state), ended.state.clockMs)).toBe(false);
    expect(isSweepCoolingDownAt(sweepOf(ended.state), ended.state.clockMs)).toBe(true);
    expect(step(ended.state, { type: 'triggerSweep' }).rejected?.reason).toBe('on_cooldown');

    const ready = tick(ended.state, SWEEP_COOLDOWN_MS);
    expect(ready.events.some(e => e.type === 'LevelEvent' && e.name === 'sweepReady')).toBe(true);
    expect(isSweepCoolingDownAt(sweepOf(ready.state), ready.state.clockMs)).toBe(false);
    expect(step(ready.state, { type: 'triggerSweep' }).rejected).toBeUndefined();
  });

  it('ringGong scatters unfound ninjas, enforces cooldown, and recovers on tick', () => {
    const start = deepFreeze(garden({ levelState: { litBraziers: [] } }));
    const r = step(start, { type: 'ringGong' });
    expect(r.rejected).toBeUndefined();
    expect(r.undoable).toBe(true);
    expect(r.events.some(e => e.type === 'LevelEvent' && e.name === 'gongRung')).toBe(true);
    expect(isGongCoolingDownAt(gongOf(r.state), r.state.clockMs)).toBe(true);
    expect(step(r.state, { type: 'ringGong' }).rejected?.reason).toBe('on_cooldown');

    const after = tick(r.state, NINJA_GARDEN_CONFIG.gongCooldownMs);
    expect(after.events.some(e => e.type === 'LevelEvent' && e.name === 'gongReady')).toBe(true);
    expect(isGongCoolingDownAt(gongOf(after.state), after.state.clockMs)).toBe(false);
  });

  it('clickCritter startles immediately and tick hops critters autonomously', () => {
    const start = deepFreeze(garden({
      levelState: {
        litBraziers: [],
        critters: [{ id: 'critter_1', kind: 'frog', perchId: 'perch_pond_rock' }]
      }
    }));
    const clicked = step(start, { type: 'clickCritter', critterId: 'critter_1' });
    expect(clicked.rejected).toBeUndefined();
    expect(crittersOf(clicked.state)[0].isStartled).toBe(true);
    expect(crittersOf(clicked.state)[0].perchId).not.toBe('perch_pond_rock');

    const hopped = tick(clicked.state, NINJA_GARDEN_CONFIG.critterAutoHopIntervalMs);
    expect(hopped.events.some(e => e.type === 'LevelEvent' && e.name === 'critterHopped' && e.data?.startled === false)).toBe(true);
    expect(crittersOf(hopped.state)[0].isStartled).toBe(false);
  });

  it('tick passively adapts eyes in darkness and runs deterministic storm lightning photostress', () => {
    const start = deepFreeze(garden({
      hero: { x: 20, y: 88, zone: 1 },
      levelState: {
        litBraziers: [],
        adaptationMoves: 0,
        lightning: { nextStrikeMs: 10000, startedAtMs: null, activeUntilMs: null, profile: null }
      }
    }));
    const adapted = tick(start, NINJA_GARDEN_CONFIG.passiveAdaptIntervalMs);
    expect(adaptationMovesOf(adapted.state)).toBe(1);
    expect(adapted.events.some(e => e.type === 'LevelEvent' && e.name === 'adaptationChanged')).toBe(true);

    // Trigger storm lightning at t = 10000ms (photostress reduces adaptation 1 -> 0).
    const remainingToStrike = 10000 - adapted.state.clockMs;
    const flash = tick(adapted.state, remainingToStrike);
    expect(flash.events.some(e => e.type === 'LevelEvent' && e.name === 'lightningStarted')).toBe(true);
    expect(lightningIntensityAt(lightningOf(flash.state), flash.state.clockMs)).toBeGreaterThan(0);
    expect(adaptationMovesOf(flash.state)).toBe(0);

    const endFlash = tick(flash.state, lightningOf(flash.state).profile.totalDurationMs);
    expect(endFlash.events.some(e => e.type === 'LevelEvent' && e.name === 'lightningEnded')).toBe(true);
    expect(lightningIntensityAt(lightningOf(endFlash.state), endFlash.state.clockMs)).toBe(0);
    expect(lightningOf(endFlash.state).nextStrikeMs).toBeGreaterThan(endFlash.state.clockMs);
  });

  it('arrive settles a walk the View animated: eyes adapt, and only floor walks rustle the critters', () => {
    const start = deepFreeze(garden({
      hero: { x: 20, y: 88, zone: 1 },
      levelState: { litBraziers: [], adaptationMoves: 0, scatterNonce: 2, passiveAdaptNextMs: 5000 }
    }));
    const toLantern = step(start, { type: 'arrive', x: 30, y: 88 });
    expect(toLantern.undoable).toBe(false);
    expect(toLantern.state.hero).toMatchObject({ x: 30, y: 88 });
    expect(adaptationMovesOf(toLantern.state)).toBe(1);
    expect(toLantern.state.levelState.passiveAdaptNextMs).toBeNull();
    expect(crittersOf(toLantern.state)).toBe(crittersOf(start));

    const acrossFloor = step(start, { type: 'arrive', x: 30, y: 88, rustle: true });
    expect(acrossFloor.events.some(e => e.type === 'LevelEvent' && e.name === 'critterHopped')).toBe(true);
    expect(step(start, { type: 'arrive', x: 'nowhere' }).rejected?.reason).toBe('impassable');
  });

  it('settleCatchAttempt takes the adaptation decided at the tap and hides an unseen ninja', () => {
    const start = deepFreeze(garden({ clockMs: 3000 }));
    const id = start.puzzle.puzzleEntities.find(e => e.id.startsWith('ninja_')).id;
    const hid = step(start, { type: 'settleCatchAttempt', entityId: id, adaptationMoves: 2, hideMs: 1500 });
    expect(hid.undoable).toBe(false);
    expect(adaptationMovesOf(hid.state)).toBe(2);
    expect(hideUntilOf(hid.state)[id]).toBe(4500);
    const seen = step(start, { type: 'settleCatchAttempt', entityId: id, adaptationMoves: 0 });
    expect(hideUntilOf(seen.state)[id]).toBeUndefined();
  });

  it('eyes do not adapt by themselves while the hero walks, and a quiet tick changes no entry', () => {
    const dark = garden({ hero: { x: 20, y: 88, zone: 1 }, levelState: { litBraziers: [], adaptationMoves: 0 } });
    // The View's sync sets `heroWalking` on the running game.
    const walking = { ...dark, levelState: { ...dark.levelState, heroWalking: true } };
    expect(adaptationMovesOf(tick(walking, NINJA_GARDEN_CONFIG.passiveAdaptIntervalMs).state)).toBe(0);
    expect(adaptationMovesOf(tick(dark, NINJA_GARDEN_CONFIG.passiveAdaptIntervalMs).state)).toBe(1);

    const { state } = tick(dark, 50);
    const quiet = tick(state, 50);
    expect(quiet.events).toEqual([]);
    for (const key of Object.keys(state.levelState)) expect(quiet.state.levelState[key]).toBe(state.levelState[key]);
  });

  it('a reopened save starts a new clock; an undo keeps the clock and the storm', () => {
    const rules = getLevelRules('ninja_garden');
    const start = garden({ levelState: { litBraziers: [], adaptationMoves: 2 } });
    const rung = tick(step(start, { type: 'ringGong' }).state, 100).state;

    const resumed = rules.resumeSaved(rung);
    expect(resumed.clockMs).toBe(0);
    expect(adaptationMovesOf(resumed)).toBe(adaptationMovesOf(rung));
    expect(resumed.levelState.litBraziers).toEqual([]);
    expect(gongOf(resumed)).toEqual({ rippleUntilMs: null, cooldownUntilMs: null });

    const undone = rules.resumeUndone(start, rung);
    expect(undone.clockMs).toBe(rung.clockMs);
    expect(hidingSlotsOf(undone)).toBe(hidingSlotsOf(start));
    expect(lightningOf(undone)).toEqual(lightningOf(rung));
    expect(isGongCoolingDownAt(gongOf(undone), undone.clockMs)).toBe(false);
  });

  it('attemptCatchNinja handles bright/hidden/adapting spooks and catches when dark-adapted & peeking', () => {
    const base = garden();
    const ninja = base.puzzle.puzzleEntities.find(e => e.id.startsWith('ninja_'));
    const segs = getNinjaGardenObstacleSegments(GARDEN_SCREENS);

    // 1. Bright spook when standing behind cover in a lit lantern cone.
    const litScene = GARDEN_BRAZIERS.flatMap(b => {
      const polys = computeBrazierLightPolygons([b.id], segs, GARDEN_SCREENS);
      return HIDING_SPOTS
        .filter(sp => sp.kind === 'behind' && isPointInBrazierLight(sp, polys, GARDEN_SCREENS))
        .map(sp => ({ brazierId: b.id, spot: sp }));
    })[0];
    expect(litScene).toBeTruthy();
    const brightState = garden({
      levelState: {
        litBraziers: [litScene.brazierId],
        adaptationMoves: 4,
        hidingSlots: { ...hidingSlotsOf(base), [ninja.id]: litScene.spot.id }
      }
    });
    const brightRes = step(brightState, { type: 'attemptCatchNinja', entityId: ninja.id });
    expect(brightRes.rejected).toEqual({ reason: 'hidden', entityId: ninja.id });
    expect(brightRes.events.find(e => e.type === 'LevelEvent' && e.name === 'ninjaSpooked')?.data?.reason).toBe('bright');

    // 2. Find a timestamp where the ninja is peeking in darkness (far from hero).
    const darkSpot = HIDING_SPOTS[0];
    const settings = getGardenSettings(base);
    const peekDurMs = settings.glintDurationMs + 1450;
    let peekTime = -1;
    for (let t = 0; t < 15000; t += 100) {
      if (getNinjaPeekPhase(ninja.id, darkSpot, t, 0, false, peekDurMs, settings.glintIntervalMs, false, false).state === 'peeking') {
        peekTime = t;
        break;
      }
    }
    expect(peekTime).toBeGreaterThanOrEqual(0);

    // 2a. Adapting spook sets hideUntil.
    const adaptingState = garden({
      clockMs: peekTime,
      hero: { x: 10, y: 10, zone: 1 },
      levelState: {
        litBraziers: [],
        adaptationMoves: 0,
        hidingSlots: { ...hidingSlotsOf(base), [ninja.id]: darkSpot.id },
        lightning: { nextStrikeMs: 999999, startedAtMs: null, activeUntilMs: null, profile: null }
      }
    });
    const adaptRes = step(adaptingState, { type: 'attemptCatchNinja', entityId: ninja.id });
    expect(adaptRes.rejected).toEqual({ reason: 'hidden', entityId: ninja.id });
    expect(adaptRes.events.find(e => e.type === 'LevelEvent' && e.name === 'ninjaSpooked')?.data?.reason).toBe('adapting');
    expect(hideUntilOf(adaptRes.state)[ninja.id]).toBe(peekTime + NINJA_GARDEN_CONFIG.adaptSpookHideMs);

    // 2b. Full adaptation catches the peeking ninja.
    const catchState = garden({
      clockMs: peekTime,
      hero: { x: 10, y: 10, zone: 1 },
      levelState: {
        litBraziers: [],
        adaptationMoves: settings.adaptMoves,
        hidingSlots: { ...hidingSlotsOf(base), [ninja.id]: darkSpot.id },
        lightning: { nextStrikeMs: 999999, startedAtMs: null, activeUntilMs: null, profile: null }
      }
    });
    const glints = selectNinjaGlints(catchState);
    expect(glints.find(g => g.ninjaId === ninja.id)?.catchable).toBe(true);
    const caughtRes = step(catchState, { type: 'attemptCatchNinja', entityId: ninja.id });
    expect(caughtRes.rejected).toBeUndefined();
    expect(caughtRes.state.levelState.ninjaFoundIds).toContain(ninja.id);
    expect(caughtRes.events.some(e => e.type === 'LevelEvent' && e.name === 'ninjaCaught')).toBe(true);
  });
});
