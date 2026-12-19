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
  it('is registered in LEVEL_REGISTRY, allows free movement, and is not part of the main campaign', () => {
    const level = LEVEL_REGISTRY.sweet_alien_planet;
    expect(level).toBeDefined();
    expect(level.name).toBe('Sweet Alien Planet');
    expect(level.mechanics.screens).toBe(1);
    expect(level.mechanics.hasWalls).toBe(false);
    expect(level.mechanics.allowFreeMovement).toBe(true);

    const campaignLevelIds = CAMPAIGN_NODES.map((n) => n.levelId);
    expect(campaignLevelIds).not.toContain('sweet_alien_planet');
  });

  it('has all 5 alien sprite files staged and keeps ice_cream_girl & spirits_alien largest', () => {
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
    expect(ALIEN_SPRITE_CONFIGS.spirits_alien.heightPx).toBeGreaterThan(
      ALIEN_SPRITE_CONFIGS.ice_cream_girl.heightPx
    );
    // common_alien, water_alien, and splitter are smaller than ice_cream_girl and spirits_alien
    for (const smallerId of ['common_alien', 'water_alien', 'splitter']) {
      expect(ALIEN_SPRITE_CONFIGS[smallerId].heightPx).toBeLessThan(
        ALIEN_SPRITE_CONFIGS.ice_cream_girl.heightPx
      );
    }
  });

  it('generates a solvable single-screen puzzle where spirits_alien is the non-hole goal requiring 4 items', () => {
    const level = LEVEL_REGISTRY.sweet_alien_planet;
    const puzzle = generateLevelPuzzle(level, 4, 0, 'test-seed');
    expect(puzzle).toBeDefined();
    expect(puzzle.goalEntityId).toBe('spirits_alien');
    expect(puzzle.puzzleEntities).toHaveLength(5);

    const spirits = puzzle.puzzleEntities.find((e) => e.id === 'spirits_alien');
    expect(spirits.isGoal).toBe(true);
    expect(spirits.isExit).toBe(false);
    expect(spirits.reqType).toBe('AND');
    expect(spirits.requires).toHaveLength(4);

    const solved = solvePuzzle(puzzle.startItems, puzzle.puzzleEntities, puzzle.goalEntityId, level);
    expect(solved).not.toBeNull();
    expect(solved.steps).toBeGreaterThan(0);
    expect(puzzle.solution.length).toBeGreaterThan(0);
  });

  it('renders static alien sprites without bobbing animation and a repeating non-stretched background', () => {
    const { container, getByTestId } = render(
      <div>
        <SweetAlienPlanetBackground />
        {Object.keys(ALIEN_SPRITE_CONFIGS).map((id) => (
          <SweetAlienSprite key={id} entityId={id} isGoal={id === 'spirits_alien'} />
        ))}
      </div>
    );

    const bg = getByTestId('sweet-alien-planet-bg');
    expect(bg.style.backgroundRepeat).toBe('repeat');
    for (const id of Object.keys(ALIEN_SPRITE_CONFIGS)) {
      const el = getByTestId(`sweet-alien-sprite-${id}`);
      expect(el.className).not.toContain('animate-bob');
    }
    expect(container.querySelectorAll('img')).toHaveLength(5);
  });
});
