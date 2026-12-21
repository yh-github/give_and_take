// @vitest-environment happy-dom
import React from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import { ALIEN_SPRITE_CONFIGS } from '../src/levels/sweet_alien_planet/data.ts';
import {
  SweetAlienPlanetBackground,
  SweetAlienSprite
} from '../src/levels/sweet_alien_planet/components.tsx';

afterEach(() => {
  cleanup();
});

describe('Sweet Alien Planet rendering', () => {
  it('renders a clean text-free pink/purple gradient bg and bobs only water_alien', () => {
    const { container, getByTestId } = render(
      <div>
        <SweetAlienPlanetBackground />
        {Object.keys(ALIEN_SPRITE_CONFIGS).map((id) => (
          <SweetAlienSprite key={id} entityId={id} isGoal={id === 'spirits_alien'} />
        ))}
      </div>
    );

    const bg = getByTestId('sweet-alien-planet-bg');
    expect(bg.textContent).toBe('');
    expect(bg.style.background).toContain('linear-gradient');

    for (const id of Object.keys(ALIEN_SPRITE_CONFIGS)) {
      const el = getByTestId(`sweet-alien-sprite-${id}`);
      const img = el.querySelector('img');
      if (id === 'water_alien') {
        expect(img.className).toContain('animate-bob');
      } else {
        expect(img.className).not.toContain('animate-bob');
      }
    }
    expect(container.querySelectorAll('img')).toHaveLength(5);
  });
});
