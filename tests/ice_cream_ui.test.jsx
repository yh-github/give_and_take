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
    expect(screen.getByText('Banana, Chocolate apart')).toBeTruthy();
    expect(screen.getByText('No Mint')).toBeTruthy();

    expect(screen.getByTestId('glyph-not-adjacent-banana-chocolate')).toBeTruthy();
    expect(screen.getByTestId('order-rule-0').getAttribute('data-status')).toBe('pass');
    expect(screen.getByTestId('order-rule-1').getAttribute('data-status')).toBe('fail');
    expect(screen.getByTestId('order-rule-2').getAttribute('data-status')).toBe('pass');
    expect(screen.getByTestId('order-rule-3').getAttribute('data-status')).toBe('pass');
  });

  it('plays through the full 3-scoop sandbox order chain (unlocking Blueberry & Cherry) to victory', () => {
    render(<IceCreamPlaytestSandbox />);

    // Blueberry starts locked; Water Alien is selected first
    expect(screen.getByTestId('tub-blueberry').disabled).toBe(true);
    expect(screen.getByTestId('tub-count-blueberry').textContent).toBe('🔒');

    // Serve Water Alien: [vanilla, mint, strawberry]
    fireEvent.click(screen.getByTestId('tub-vanilla'));
    fireEvent.click(screen.getByTestId('tub-mint'));
    fireEvent.click(screen.getByTestId('tub-strawberry'));
    expect(screen.getByTestId('cone-serve-btn').disabled).toBe(false);
    fireEvent.click(screen.getByTestId('cone-serve-btn'));
    expect(screen.getByTestId('topping-count-cherry').textContent).toBe('1');

    // Common Alien auto-selected: [chocolate, chocolate, strawberry]
    fireEvent.click(screen.getByTestId('tub-chocolate'));
    fireEvent.click(screen.getByTestId('tub-chocolate'));
    fireEvent.click(screen.getByTestId('tub-strawberry'));
    fireEvent.click(screen.getByTestId('cone-serve-btn'));
    // Blueberry unlocked!
    expect(screen.getByTestId('tub-blueberry').disabled).toBe(false);
    expect(screen.getByTestId('tub-count-blueberry').textContent).toBe('2');

    // Splitter Alien auto-selected: [mint, strawberry, blueberry] + cherry
    fireEvent.click(screen.getByTestId('tub-mint'));
    fireEvent.click(screen.getByTestId('tub-strawberry'));
    fireEvent.click(screen.getByTestId('tub-blueberry'));
    fireEvent.click(screen.getByTestId('topping-btn-cherry'));
    fireEvent.click(screen.getByTestId('cone-serve-btn'));

    expect(screen.getByTestId('sandbox-victory')).toBeTruthy();
  });

  it('switches to 5-Scoop Tower mode and verifies Spirits Alien winning tower', () => {
    render(<IceCreamPlaytestSandbox />);

    fireEvent.click(screen.getByTestId('mode-5tower-btn'));
    expect(screen.getByTestId('customer-spirits_alien')).toBeTruthy();

    // Build [vanilla, blueberry, chocolate, chocolate, strawberry] + drizzle
    fireEvent.click(screen.getByTestId('tub-vanilla'));
    fireEvent.click(screen.getByTestId('tub-blueberry'));
    fireEvent.click(screen.getByTestId('tub-chocolate'));
    fireEvent.click(screen.getByTestId('tub-chocolate'));
    fireEvent.click(screen.getByTestId('tub-strawberry'));
    fireEvent.click(screen.getByTestId('topping-btn-drizzle'));

    expect(screen.getByTestId('cone-serve-btn').disabled).toBe(false);
    fireEvent.click(screen.getByTestId('cone-serve-btn'));
    expect(screen.getByTestId('sandbox-victory')).toBeTruthy();
  });
});
