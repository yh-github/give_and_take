// @vitest-environment happy-dom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import GameInstance from '../src/components/GameInstance.tsx';
import LEVEL_REGISTRY from '../src/levels/index.ts';
import { AUTOSAVE_STORAGE_KEY } from '../src/logic/saveState.ts';
import { GARDEN_BRAZIERS, GARDEN_SCREENS, HIDING_SPOTS, getNinjaGardenObstacleSegments } from '../src/levels/ninja_garden/data.ts';
import { computeBrazierLightPolygons, isPointInBrazierLight } from '../src/levels/ninja_garden/logic.ts';
import { generateLevelPuzzle } from '../src/logic/generator.ts';
import { GroundShadowLayer } from '../src/levels/ninja_garden/LightingLayers.tsx';
import { ToroBraziersLayer } from '../src/levels/ninja_garden/SceneryLayers.tsx';

// No random storm lightning during these tests: a flash in the dark knocks the eyes' adaptation down a step,
// which made the adaptation checks below depend on when the (random) next strike happened to be scheduled.
vi.mock('../src/levels/ninja_garden/logic.ts', async (importOriginal) => ({
  ...(await importOriginal()),
  computeNextLightningDelayMs: () => 10 * 60 * 1000
}));

function startGarden(savedState) {
  const level = LEVEL_REGISTRY.ninja_garden;
  return render(
    <GameInstance
      level={level}
      targetSteps={3}
      numDiggers={1}
      savedState={savedState}
      onGenerateNew={() => {}}
      onLoadState={() => {}}
      lang="en"
      setLang={() => {}}
    />
  );
}

const advance = (ms) => act(async () => { vi.advanceTimersByTime(ms); });

async function hold(el, ms = 500) {
  await act(async () => { fireEvent.pointerDown(el, { button: 0, pointerType: 'touch' }); });
  await advance(ms);
  await act(async () => { fireEvent.pointerUp(el, { button: 0, pointerType: 'touch' }); });
}

describe('Ninja Stone Garden darkness layers', () => {
  it('does not depend on the hero position for ground shadows unless the light sweep is on', () => {
    const { container, rerender } = render(
      <GroundShadowLayer moonlightPointsStr="" brazierPolygons={[]} sweepPointsStr="" sweepOrigin={null} lightningActive={false} />
    );
    expect(container.querySelector('#ng-g-sweep-grad')).toBeNull();
    rerender(
      <GroundShadowLayer moonlightPointsStr="" brazierPolygons={[]} sweepPointsStr="0,0 1,0 1,1" sweepOrigin={{ x: 30, y: 50 }} lightningActive={false} />
    );
    expect(container.querySelector('#ng-g-sweep-grad').getAttribute('cx')).toBe('30');
    cleanup();
  });
});

describe('Ninja Stone Garden interactions', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers({ shouldAdvanceTime: true });
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllEnvs();
    vi.useRealTimers();
    localStorage.clear();
  });

  it('lets the gong be rung again after undoing during its cooldown', async () => {
    startGarden();
    await advance(100);
    await hold(screen.getByTestId('garden-temple-gong'));
    for (let i = 0; i < 60 && !screen.getByTestId('garden-temple-gong').disabled; i++) await advance(100);
    expect(screen.getByTestId('garden-temple-gong').disabled).toBe(true);
    await act(async () => { fireEvent.click(screen.getByTitle('Undo')); });
    await advance(5000);
    expect(screen.getByTestId('garden-temple-gong').disabled).toBe(false);
    expect(screen.queryByTestId('ninja-bell-ripple')).toBeNull();
  });

  it('does not write an autosave before the player has done anything', async () => {
    startGarden();
    await advance(1000);
    expect(localStorage.getItem(AUTOSAVE_STORAGE_KEY)).toBeNull();
  });

  it('keeps the halo on its moving layers only around a walk', async () => {
    const { container } = startGarden();
    await advance(100);
    const gliding = () => container.querySelectorAll('[data-halo-gliding="true"]').length;
    expect(gliding()).toBe(0);
    await act(async () => {
      const toro = screen.getByTestId('garden-brazier-toro_gate_east');
      fireEvent.pointerDown(toro, { button: 0, pointerType: 'touch' });
      fireEvent.pointerUp(toro, { button: 0, pointerType: 'touch' });
    });
    await advance(60);
    expect(gliding()).toBe(2);
    // In steps, so every leg of the walk renders before the next one starts.
    for (let i = 0; i < 100 && gliding() > 0; i++) await advance(100);
    expect(gliding()).toBe(0);
  });

  it('adapts to the dark again after a walk that a second tap cut short', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    startGarden();
    await advance(100);
    const lit = screen.getByTestId('garden-brazier-toro_gate_east');
    await hold(lit);
    for (let i = 0; i < 60 && lit.getAttribute('data-lit') !== 'false'; i++) await advance(100);
    expect(lit.getAttribute('data-lit')).toBe('false');

    const quickTap = async () => {
      const toro = screen.getByTestId('garden-brazier-toro_gallery_mid');
      await act(async () => {
        fireEvent.pointerDown(toro, { button: 0, pointerType: 'touch' });
        fireEvent.pointerUp(toro, { button: 0, pointerType: 'touch' });
      });
    };
    const heroStyle = () => screen.getByTestId('hero-sprite').closest('[style*="left"]').getAttribute('style');
    const heroPlace = () => heroStyle().match(/left: [^;]+; top: [^;]+/)[0];
    const haloRadius = () => Number(screen.getByTestId('ninja-close-proximity-halo').getAttribute('r'));

    // Dry run to learn where this walk ends, then undo so that the next one is identical.
    await quickTap();
    for (let i = 0; i < 80; i++) await advance(100);
    const destination = heroPlace();
    await act(async () => { fireEvent.click(screen.getByTitle('Undo')); });
    await advance(100);
    expect(heroPlace()).not.toBe(destination);

    // Walk again and, on the last leg, tap the lantern once more at the moment the hero is due to arrive.
    await quickTap();
    for (let i = 0; i < 400 && heroPlace() !== destination; i++) await advance(20);
    expect(heroPlace()).toBe(destination);
    // Past the arrival, but short of the 6.5 s after which resting eyes adapt a step on the same clock.
    vi.setSystemTime(Date.now() + 3000);
    await quickTap();
    await advance(100);

    const before = haloRadius();
    expect(before).toBeLessThan(22);
    let widest = before;
    for (let i = 0; i < 80; i++) {
      await advance(100);
      widest = Math.max(widest, haloRadius());
    }
    expect(widest).toBeGreaterThan(before);
  });

  it('keeps the "too bright" cue up for its full time when a lit ninja is tapped again', async () => {
    const segs = getNinjaGardenObstacleSegments(GARDEN_SCREENS);
    const scene = GARDEN_BRAZIERS.flatMap(b => {
      const polys = computeBrazierLightPolygons([b.id], segs, GARDEN_SCREENS);
      return HIDING_SPOTS
        .filter(s => s.kind === 'behind' && s.terrace === 1 && isPointInBrazierLight(s, polys, GARDEN_SCREENS))
        .map(s => ({ brazierId: b.id, spot: s }));
    })[0];
    expect(scene).toBeTruthy();
    const level = LEVEL_REGISTRY.ninja_garden;
    const puzzle = generateLevelPuzzle(level, 3, 1, 'ng-spook');
    puzzle.puzzleEntities = puzzle.puzzleEntities.map(e => (e.id === 'ninja_1' ? { ...e, hidingSpotId: scene.spot.id } : e));
    startGarden({ puzzle, litBraziers: [scene.brazierId], pathHistory: [{ ...level.campPos, zone: 1 }] });
    await advance(100);

    const tapNinja = async () => {
      for (let i = 0; i < 100 && screen.getByTestId('hidden-ninja-ninja_1').disabled; i++) await advance(100);
      await act(async () => { fireEvent.click(screen.getByTestId('hidden-ninja-ninja_1')); });
    };
    const cue = () => screen.queryByTestId('ninja-spook-bright');
    await tapNinja();
    for (let i = 0; i < 100 && !cue(); i++) await advance(100);
    expect(cue()).toBeTruthy();
    await advance(700);
    await tapNinja();
    await advance(600);
    expect(cue()).toBeTruthy();
    await advance(700);
    expect(cue()).toBeNull();
  });

  it('still accepts a keyboard press on a lantern after a hold that slid off it', async () => {
    const onToggleBrazier = vi.fn();
    render(
      <ToroBraziersLayer
        litBraziers={[]}
        brazierPolygons={[]}
        spookedSpotId={null}
        spookReason={null}
        onToggleBrazier={onToggleBrazier}
      />
    );
    const toro = screen.getByTestId('garden-brazier-toro_gate_east');
    await act(async () => { fireEvent.pointerDown(toro, { button: 0, pointerType: 'mouse' }); });
    await advance(500);
    expect(onToggleBrazier).toHaveBeenCalledTimes(1);
    await act(async () => { fireEvent.pointerLeave(toro); });
    await act(async () => { fireEvent.click(toro, { detail: 0 }); });
    expect(onToggleBrazier).toHaveBeenCalledTimes(2);
    // The click a browser sends right after a completed hold is released must not toggle again.
    await hold(toro);
    expect(onToggleBrazier).toHaveBeenCalledTimes(3);
    await act(async () => { fireEvent.click(toro, { detail: 1 }); });
    expect(onToggleBrazier).toHaveBeenCalledTimes(3);
  });

  it('restarts the hold hint timer when a lantern is tapped again', async () => {
    render(
      <ToroBraziersLayer litBraziers={[]} brazierPolygons={[]} spookedSpotId={null} spookReason={null} onToggleBrazier={() => {}} />
    );
    const toro = screen.getByTestId('garden-brazier-toro_gate_east');
    await hold(toro, 50);
    await advance(500);
    await hold(toro, 50);
    await advance(300);
    expect(screen.queryByTestId('lantern-hold-hint-toro_gate_east')).toBeTruthy();
    await advance(500);
    expect(screen.queryByTestId('lantern-hold-hint-toro_gate_east')).toBeNull();
  });
});
