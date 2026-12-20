import React from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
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
          { type: 'forbid_flavor', flavor: 'mint' }
        ]}
        targetSlots={3}
        currentCone={{ scoops: ['chocolate', 'vanilla', 'banana'] }}
      />
    );

    expect(screen.getByText('Top: Banana')).toBeTruthy();
    expect(screen.getByText('2+ Chocolate')).toBeTruthy();
    expect(screen.getByText('No Mint')).toBeTruthy();

    expect(screen.getByTestId('order-rule-0').getAttribute('data-status')).toBe('pass');
    expect(screen.getByTestId('order-rule-1').getAttribute('data-status')).toBe('fail');
    expect(screen.getByTestId('order-rule-2').getAttribute('data-status')).toBe('pass');
  });
});
