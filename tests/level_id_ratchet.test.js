// Phase 0 ratchet (docs/HEADLESS_ENGINE_PLAN.md §2.4): `level.id` branches outside `src/levels/` may only go down.
// When you remove branches, lower the numbers below to the new counts in the same commit.
// Never raise them: move level-specific rules into the level's module instead.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const SRC = path.resolve(import.meta.dirname, '..', 'src');
const LEVELS_DIR = path.join(SRC, 'levels');
/** Every `level.id ===`, `level.id !==`, `level?.id ===`, `level?.id !==`. */
const BRANCH_RE = /\blevel\??\.id\s*[!=]==/g;

/** Occurrences per file (paths relative to `src/`), measured 2026-12-21 (Phase 0: GameInstance 171; Phase 1: 153; Phase 2: 150; Phase 3: 134; Phase 4: 60; Phase 5: 7; Phase 6: solver 0; Phase 7a: GameInstance 0). */
const BASELINE = {
  'components/AirIndicator.tsx': 2,
  'components/GameEntity.tsx': 46,
  'components/Hero.tsx': 4,
  'components/InventoryBar.tsx': 9,
  'components/OutOfAirModal.tsx': 3,
  'components/WorldViewport.tsx': 29,
  'logic/campChest.ts': 1,
  'logic/generator.ts': 3,
  'logic/navigation.ts': 4,
  'logic/underwater.ts': 15
};

/** The plan's headline metric: `level.id ===` occurrences in GameInstance.tsx. */
const GAME_INSTANCE_EQ_BASELINE = 0;

/** Levels whose rules live entirely in their modules (no id checks in GameInstance), per finished phase. */
const MIGRATED_LEVEL_IDS = [
  // Phase 3: caves
  'underground',
  'deep_cave',
  // Phase 4: sea levels
  'underwater',
  'shipwreck',
  'shipwreck_v2',
  // Phase 5: Ninja Garden
  'ninja_garden',
  // Phase 7a: river & rapids
  'home_village',
  'waterfall_cove'
];

function listSourceFiles(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (full !== LEVELS_DIR) out.push(...listSourceFiles(full));
    } else if (/\.(ts|tsx)$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

function countBranches() {
  const counts = {};
  for (const file of listSourceFiles(SRC)) {
    const n = (fs.readFileSync(file, 'utf8').match(BRANCH_RE) || []).length;
    if (n > 0) counts[path.relative(SRC, file).split(path.sep).join('/')] = n;
  }
  return counts;
}

describe('level.id branch ratchet', () => {
  it('no file outside src/levels gains level.id branches (and the baseline is kept tight)', () => {
    const current = countBranches();
    const grew = Object.entries(current)
      .filter(([file, n]) => n > (BASELINE[file] ?? 0))
      .map(([file, n]) => `${file}: ${BASELINE[file] ?? 0} → ${n}`);
    expect(grew, 'level.id branches added outside src/levels; move them into the level module').toEqual([]);

    const shrank = Object.entries(BASELINE)
      .filter(([file, n]) => (current[file] ?? 0) < n)
      .map(([file, n]) => `${file}: ${n} → ${current[file] ?? 0}`);
    expect(shrank, 'branches were removed: lower BASELINE in tests/level_id_ratchet.test.js').toEqual([]);
  });

  it('GameInstance.tsx `level.id ===` count only goes down', () => {
    const text = fs.readFileSync(path.join(SRC, 'components', 'GameInstance.tsx'), 'utf8');
    const n = (text.match(/\blevel\.id\s*===/g) || []).length;
    expect(n).toBeLessThanOrEqual(GAME_INSTANCE_EQ_BASELINE);
    if (n < GAME_INSTANCE_EQ_BASELINE) {
      expect.fail(`GameInstance.tsx level.id === went ${GAME_INSTANCE_EQ_BASELINE} → ${n}: lower GAME_INSTANCE_EQ_BASELINE`);
    }
  });

  it('GameInstance.tsx names no migrated level (Phase 3: the caves; Phase 4: the sea levels)', () => {
    const text = fs.readFileSync(path.join(SRC, 'components', 'GameInstance.tsx'), 'utf8');
    const found = MIGRATED_LEVEL_IDS.filter(id => text.includes(`'${id}'`));
    expect(found, 'move the branch into the level rules module (src/levels/<id>/rules.ts)').toEqual([]);
  });
});
