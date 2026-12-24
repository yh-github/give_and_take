import React from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import {
  ALL_FLAVORS,
  ALL_TOPPINGS
} from '../src/levels/sweet_alien_planet/iceCreamLogic.ts';
import {
  ConeStackSvg,
  ScoopSvg,
  ToppingSvg
} from '../src/levels/sweet_alien_planet/iceCreamArt.tsx';
import {
  IceCreamConstraintBubble,
  IceCreamOrderCard
} from '../src/levels/sweet_alien_planet/IceCreamOrderCard.tsx';
import { IceCreamPlaytestSandbox } from '../src/levels/sweet_alien_planet/IceCreamPlaytestSandbox.tsx';
import { generateIceCreamPuzzle } from '../src/levels/sweet_alien_planet/iceCreamGenerator.ts';

describe('iceCreamArt & IceCreamOrderCard — isolated UI blocks', () => {
  afterEach(cleanup);

  it('renders placeholder SVGs for all flavors, toppings, and wildcard slot', () => {
    render(
      <div>
        {ALL_FLAVORS.map((f) => (
          <ScoopSvg key={f} flavor={f} />
        ))}
        <ScoopSvg flavor="wildcard" />
        {ALL_TOPPINGS.map((t) => (
          <ToppingSvg key={t} topping={t} />
        ))}
      </div>
    );

    for (const f of ALL_FLAVORS) {
      expect(screen.getByTestId(`scoop-${f}`)).toBeTruthy();
    }
    expect(screen.getByTestId('scoop-wildcard')).toBeTruthy();
    for (const t of ALL_TOPPINGS) {
      expect(screen.getByTestId(`topping-${t}`)).toBeTruthy();
    }
  });

  it('renders 3-scoop and 5-scoop cone stacks with optional topping', () => {
    render(
      <div>
        <ConeStackSvg slots={['wildcard', 'wildcard', 'banana']} />
        <ConeStackSvg
          slots={['vanilla', 'blueberry', 'chocolate', 'chocolate', 'strawberry']}
          topping="cherry"
        />
      </div>
    );

    expect(screen.getByTestId('cone-stack-3')).toBeTruthy();
    expect(screen.getByTestId('cone-stack-5')).toBeTruthy();
    expect(screen.getByTestId('topping-cherry')).toBeTruthy();
  });

  it('renders positional rule on a cone and order-independent rule as a loose scoop in the compact bubble', () => {
    render(
      <IceCreamConstraintBubble
        constraints={[
          { type: 'exact_slot', slot: 'top', flavors: ['banana'] },
          { type: 'count_min', flavor: 'vanilla', count: 1 },
          { type: 'forbid_flavor', flavor: 'mint' }
        ]}
        targetSlots={3}
      />
    );

    expect(screen.getByTestId('ice-cream-constraint-bubble')).toBeTruthy();
    expect(screen.getByTestId('cone-stack-3')).toBeTruthy();
    expect(screen.getByTestId('glyph-count-min-vanilla')).toBeTruthy();
    expect(screen.getByTestId('glyph-forbid-mint')).toBeTruthy();
  });

  it('shows minimal-word captions and live pass/fail feedback on the expanded Order Card', () => {
    render(
      <IceCreamOrderCard
        title="Order"
        constraints={[
          { type: 'exact_slot', slot: 'top', flavors: ['banana'] },
          { type: 'count_min', flavor: 'chocolate', count: 2 },
          { type: 'not_adjacent', a: 'banana', b: 'chocolate' },
          { type: 'forbid_flavor', flavor: 'mint' }
        ]}
        targetSlots={3}
        currentCone={{ scoops: ['chocolate', 'vanilla', 'banana'] }}
      />
    );

    expect(screen.getByText('Top: Banana')).toBeTruthy();
    expect(screen.getByText('2+ Chocolate')).toBeTruthy();
    expect(screen.getByText('Never touching: Banana & Chocolate')).toBeTruthy();
    expect(screen.getByText('No Mint')).toBeTruthy();

    expect(screen.getByTestId('glyph-not-adjacent-banana-chocolate')).toBeTruthy();
    expect(screen.getByTestId('order-rule-0').getAttribute('data-status')).toBe('pass');
    expect(screen.getByTestId('order-rule-1').getAttribute('data-status')).toBe('fail');
    expect(screen.getByTestId('order-rule-2').getAttribute('data-status')).toBe('pass');
    expect(screen.getByTestId('order-rule-3').getAttribute('data-status')).toBe('pass');
  });

  it('plays through a generated normal puzzle including the 5-scoop Spirits Alien finale to victory', () => {
    const puzzle = generateIceCreamPuzzle('normal', 'ui-smoke-1');
    render(<IceCreamPlaytestSandbox initialDifficulty="normal" initialSeed="ui-smoke-1" />);

    expect(screen.getByTestId('sandbox-telemetry')).toBeTruthy();
    expect(screen.getByTestId('customer-spirits_alien')).toBeTruthy();

    for (const cid of puzzle.solutionOrder) {
      const customer = puzzle.customers.find((c) => c.id === cid);
      fireEvent.click(screen.getByTestId(`customer-${cid}`));
      for (const f of customer.sampleSolution.scoops) {
        fireEvent.click(screen.getByTestId(`tub-${f}`));
      }
      if (customer.sampleSolution.topping) {
        fireEvent.click(screen.getByTestId(`topping-btn-${customer.sampleSolution.topping}`));
      }
      expect(screen.getByTestId('cone-serve-btn').disabled).toBe(false);
      fireEvent.click(screen.getByTestId('cone-serve-btn'));
    }

    expect(screen.getByTestId('sandbox-victory')).toBeTruthy();
  });

  it('switches difficulty and regenerates a fresh seed cleanly', () => {
    render(<IceCreamPlaytestSandbox initialDifficulty="easy" initialSeed="seed-a" />);

    fireEvent.click(screen.getByTestId('diff-expert-btn'));
    expect(screen.getByTestId('customer-spirits_alien')).toBeTruthy();
    expect(screen.getByTestId('sandbox-telemetry').textContent).toContain('Flavors: 6');

    fireEvent.click(screen.getByTestId('sandbox-new-seed-btn'));
    expect(screen.getByTestId('sandbox-seed-input').value).toBe('sweet-cones-2');
  });
});
