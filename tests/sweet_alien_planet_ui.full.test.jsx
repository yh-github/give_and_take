// @vitest-environment happy-dom
// How Sweet Alien Planet is drawn. Winning it through the UI is covered by ui_engine_parity.full.test.jsx.
import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import GameInstance from '../src/components/GameInstance.tsx';
import LEVEL_REGISTRY from '../src/levels/index.ts';
import { SweetAlienPlanetBackground, SweetAlienSprite } from '../src/levels/sweet_alien_planet/components.tsx';
import { coneFitsOrder, coneId, isFinishedCone } from '../src/levels/sweet_alien_planet/cones.ts';
import { ALIEN_SPRITE_CONFIGS } from '../src/levels/sweet_alien_planet/data.ts';
import { shuffleOf } from '../src/levels/sweet_alien_planet/scoopShuffleEngine.ts';
import { generateLevelPuzzle } from '../src/logic/generator.ts';
import { createSavePayload } from '../src/logic/saveState.ts';
import { createGameState, planWalkthrough } from '../src/engine/index.ts';
import { stateOf, useEngineParity } from './helpers/engineParity.js';

const level = LEVEL_REGISTRY.sweet_alien_planet;

afterEach(cleanup);

describe('Sweet Alien Planet rendering', () => {
  it('has a text-free background, and only the water alien moves before it is fed', () => {
    render(
      <div>
        <SweetAlienPlanetBackground />
        {Object.keys(ALIEN_SPRITE_CONFIGS).map(id => <SweetAlienSprite key={id} entityId={id} />)}
      </div>
    );
    const bg = screen.getByTestId('sweet-alien-planet-bg');
    expect(bg.textContent).toBe('');
    expect(bg.style.background).toContain('linear-gradient');
    for (const id of Object.keys(ALIEN_SPRITE_CONFIGS)) {
      const { className } = screen.getByTestId(`sweet-alien-sprite-${id}`).querySelector('img');
      expect(className.includes('animate-'), id).toBe(id === 'water_alien');
    }
  });

  it('every cone in the backpack has its own picture', () => {
    const cones = level.items.filter(i => i.id.startsWith('cone:'));
    expect(cones).toHaveLength(155 + 250);
    expect(new Set(cones.map(c => c.spriteSrc)).size).toBe(cones.length);
  });
});

describe('Sweet Alien Planet in play', () => {
  const log = useEngineParity();
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => {
    cleanup();
    vi.clearAllTimers();
    vi.useRealTimers();
    localStorage.clear();
  });

  const pass = ms => act(async () => { vi.advanceTimersByTime(ms); });
  const click = el => act(async () => { fireEvent.click(el); });
  const clickId = async (testId, ms = 0) => {
    await click(screen.getByTestId(testId));
    await pass(ms);
  };
  const slots = () =>
    [...screen.getByTestId('inventory-backpack-dock').querySelectorAll('button')].filter(b => b.className.includes('w-[14cqw]'));

  async function start(inventory, targetSteps = 4) {
    const puzzle = generateLevelPuzzle(level, targetSteps, 0, 'candy-ui');
    const savedState = createSavePayload({
      levelId: level.id, targetSteps, numDiggers: 0, puzzle, inventory, pathHistory: [{ ...level.campPos, zone: 1 }]
    });
    render(
      <GameInstance
        level={level} targetSteps={targetSteps} numDiggers={0} savedState={savedState} lang="en"
        onGenerateNew={() => {}} onLoadState={() => {}} setLang={() => {}}
      />
    );
    await pass(300);
  }

  it('mixes by itself after "Mix!", builds on the chosen cone, and undo closes the shuffle', async () => {
    const begun = coneId(['mint']);
    await start(['strawberry', begun]);
    await click(slots()[0]);
    await clickId('entity-ice_cream_girl', 3000);
    expect(screen.getByTestId('scoop-shuffle')).toBeDefined();
    expect(screen.getByTestId('shuffle-bucket-paid').textContent).not.toContain('⭐');

    await clickId('shuffle-mix', 500);
    expect(screen.queryByTestId('shuffle-leave')).toBeNull();
    await pass(6000);
    expect(shuffleOf(stateOf(log)).phase).toBe('pick');

    await clickId('shuffle-cone-new');
    await clickId('shuffle-bucket-paid');
    expect(stateOf(log).inventory).toEqual([begun, coneId(['strawberry'])]);
    expect(screen.getByTestId('shuffle-picks').dataset.left).toBe('1');
    expect(screen.getByTestId('shuffle-leave').textContent).toContain('Save for later');
    await clickId('shuffle-bucket-b2');
    expect(screen.getByTestId('shuffle-bucket-b2').getAttribute('aria-label')).toBe('Empty');

    await click(screen.getByTitle('Undo'));
    await pass(300);
    expect(screen.queryByTestId('scoop-shuffle')).toBeNull();
    expect(stateOf(log).inventory).toEqual(['strawberry', begun]);
  });

  it('Easy marks the bucket that was paid for', async () => {
    await start(['strawberry'], 3);
    await click(slots()[0]);
    await clickId('entity-ice_cream_girl', 3000);
    await clickId('shuffle-mix', 700);
    expect(screen.getByTestId('shuffle-bucket-paid').textContent).toContain('⭐');
    expect(screen.getByTestId('shuffle-bucket-house').textContent).not.toContain('⭐');
  });

  it('3+ stars: the bubble gives no verdict, and a wrong cone is eaten by an unhappy alien', async () => {
    const puzzle = generateLevelPuzzle(level, 5, 0, 'candy-ui');
    const { id: alien, order } = puzzle.puzzleEntities.find(e => e.order && e.reward);
    const wrong = level.items.map(i => i.id).find(id => isFinishedCone(id) && !coneFitsOrder(id, order));
    await start([wrong], 5);
    await clickId(`entity-${alien}`, 300);
    expect(screen.getByTestId('ice-cream-constraint-bubble')).toBeDefined();
    expect(screen.queryByTestId('cone-verdict')).toBeNull();
    expect(screen.queryByTestId('unhappy-alien')).toBeNull();

    await click(slots()[0]);
    await clickId(`entity-${alien}`);
    // Eaten for nothing: no payment, and none flies to the backpack either.
    for (let ms = 0; ms < 4000; ms += 100) {
      await pass(100);
      expect(screen.queryByTestId('flying-loot-item')).toBeNull();
    }
    expect(stateOf(log).inventory).toEqual([]);
    expect(stateOf(log).defeated).toEqual([]);
    expect(screen.getByTestId('unhappy-alien')).toBeDefined();
    await clickId(`entity-${alien}`, 300);
    expect(screen.getByTestId('disliked-cone')).toBeDefined();
  });

  it('Normal is won by clicking through the plan: free items, trades, cones and the topping', async () => {
    const puzzle = generateLevelPuzzle(level, 4, 0, 'candy-ui');
    await start([]);
    const stackOf = item => {
      const { inventory } = stateOf(log) ?? createGameState(puzzle, level);
      return slots()[[...new Set(inventory)].indexOf(item)];
    };
    for (const action of planWalkthrough(level, puzzle)) {
      if (action.type === 'interact') {
        // Taps from the last trade may have left something held out.
        for (const item of new Set(action.offer ?? [])) await click(stackOf(item));
        await clickId(`entity-${action.entityId}`, 4000);
      } else if (action.type === 'skipMix') {
        await clickId('shuffle-mix', 7000);
      } else if (action.type === 'pickScoop') {
        await clickId(`shuffle-bucket-${action.bucketId}`, 300);
      } else {
        await clickId('shuffle-leave', 300);
      }
    }
    expect(stateOf(log).status).toBe('won');
  });

  it('an order shows which finished cones fit and how far the others are, and guarded patches are locked', async () => {
    await start([coneId(['mint']), coneId(['mint', 'mint', 'mint'])], 3);
    await clickId('entity-common_alien', 300);
    expect(screen.getByTestId('ice-cream-constraint-bubble')).toBeDefined();
    expect(screen.getAllByTestId('cone-verdict')).toHaveLength(1);
    expect(screen.getByTestId('cone-progress').textContent).toBe('1/3');
    expect(screen.getAllByTestId('ingredient-patch').map(p => p.dataset.guarded).sort()).toEqual(['false', 'true', 'true']);
  });
});
