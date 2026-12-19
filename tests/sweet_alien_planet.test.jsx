// @vitest-environment happy-dom
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import LEVEL_REGISTRY from '../src/levels/index.ts';
import { CAMPAIGN_NODES } from '../src/logic/campaign.ts';
import { generateLevelPuzzle } from '../src/logic/generator.ts';
import { solvePuzzle } from '../src/logic/solver.ts';
import { ALIEN_SPRITE_CONFIGS } from '../src/levels/sweet_alien_planet/data.ts';
import {
  SweetAlienPlanetBackground,
  SweetAlienSprite
} from '../src/levels/sweet_alien_planet/components.tsx';

afterEach(() => {
  cleanup();
});

describe('Sweet Alien Planet (first pass)', () => {
  it('is registered in LEVEL_REGISTRY and not part of the main campaign', () => {
    const level = LEVEL_REGISTRY.sweet_alien_planet;
    expect(level).toBeDefined();
    expect(level.name).toBe('Sweet Alien Planet');
    expect(level.mechanics.screens).toBe(1);
    expect(level.mechanics.hasWalls).toBe(false);

    const campaignLevelIds = CAMPAIGN_NODES.map((n) => n.levelId);
    expect(campaignLevelIds).not.toContain('sweet_alien_planet');
  });

  it('has all 5 alien sprite files staged under public/sprites/alien_planet', () => {
    const expectedIds = [
      'common_alien',
      'water_alien',
      'spirits_alien',
      'ice_cream_girl',
      'splitter'
    ];
    expect(Object.keys(ALIEN_SPRITE_CONFIGS).sort()).toEqual(expectedIds.sort());

    for (const cfg of Object.values(ALIEN_SPRITE_CONFIGS)) {
      const rel = cfg.spriteSrc.replace(/^\.\//, '');
      const fullPath = path.resolve(process.cwd(), 'public', rel);
      expect(fs.existsSync(fullPath), `Missing sprite: ${fullPath}`).toBe(true);
    }

    // spirits_alien is the longest/tallest alien
    const maxOtherHeight = Math.max(
      ...Object.values(ALIEN_SPRITE_CONFIGS)
        .filter((c) => c.id !== 'spirits_alien')
        .map((c) => c.heightPx)
    );
    expect(ALIEN_SPRITE_CONFIGS.spirits_alien.heightPx).toBeGreaterThan(maxOtherHeight);
  });

  it('generates a solvable single-screen puzzle featuring all 5 aliens', () => {
    const level = LEVEL_REGISTRY.sweet_alien_planet;
    const puzzle = generateLevelPuzzle(level, 4, 0, 'test-seed');
    expect(puzzle).toBeDefined();
    expect(puzzle.goalEntityId).toBe('spirits_alien');
    expect(puzzle.puzzleEntities).toHaveLength(5);

    const solved = solvePuzzle(puzzle.startItems, puzzle.puzzleEntities, puzzle.goalEntityId, level);
    expect(solved).not.toBeNull();
    expect(solved.steps).toBeGreaterThan(0);
    expect(puzzle.solution.length).toBeGreaterThan(0);
  });

  it('renders static alien sprites without bobbing animation and renders the backdrop', () => {
    const { container, getByTestId } = render(
      <div>
        <SweetAlienPlanetBackground />
        {Object.keys(ALIEN_SPRITE_CONFIGS).map((id) => (
          <SweetAlienSprite key={id} entityId={id} isGoal={id === 'spirits_alien'} />
        ))}
      </div>
    );

    expect(getByTestId('sweet-alien-planet-bg')).toBeDefined();
    for (const id of Object.keys(ALIEN_SPRITE_CONFIGS)) {
      const el = getByTestId(`sweet-alien-sprite-${id}`);
      expect(el.className).not.toContain('animate-bob');
    }
    expect(container.querySelectorAll('img')).toHaveLength(5);
  });
});
