// Ratchet (docs/HEADLESS_ENGINE_PLAN.md §2.4): code outside `src/levels/` never asks which level it is on.
// Level-specific behaviour belongs in the level's module: its rules, settings, sea profile or definition.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const SRC = path.resolve(import.meta.dirname, '..', 'src');
const LEVELS_DIR = path.join(SRC, 'levels');
const LEVEL_IDS = fs.readdirSync(LEVELS_DIR, { withFileTypes: true })
  .filter(entry => entry.isDirectory() && fs.existsSync(path.join(LEVELS_DIR, entry.name, 'definition.ts')))
  .map(entry => entry.name);

/** `level.id === …`, and any level id (`levelId`, `activeLevelId`, `node.levelId`) compared to a level's name. */
const BRANCH_RES = [
  /\blevel\??\.id\s*[!=]==/g,
  new RegExp(`\\b\\w*[lL]evelId\\b\\)*\\s*[!=]==\\s*['"\`](${LEVEL_IDS.join('|')})\\b`, 'g')
];

/** The only files outside `src/levels/` that may name a level at all, and why. */
const MAY_NAME_LEVELS = {
  'types/level.ts': 'the LevelId type',
  'types/campaign.ts': 'the CampaignNodeId type',
  'logic/campaign.ts': 'the campaign map: which node leads where',
  'components/CampaignMap.tsx': 'the campaign map',
  'components/WorldViewport.tsx': "the Sea Witch's drawing variant",
  'logic/constraints.ts': 'the Level Checker exemptions, each with its reason'
};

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

const sources = listSourceFiles(SRC).map(file => ({
  file: path.relative(SRC, file).split(path.sep).join('/'),
  text: fs.readFileSync(file, 'utf8')
}));

describe('level id ratchet', () => {
  it('finds the levels and the sources', () => {
    expect(LEVEL_IDS.length).toBeGreaterThanOrEqual(9);
    expect(sources.length).toBeGreaterThan(50);
  });

  it('no file outside src/levels compares a level id', () => {
    const found = sources.flatMap(({ file, text }) =>
      BRANCH_RES.flatMap(re => (text.match(re) ?? []).map(match => `${file}: ${match}`))
    );
    expect(found, 'move the branch into the level module').toEqual([]);
  });

  it('no file outside src/levels names a level, apart from the campaign, the types and the Level Checker', () => {
    // `'underwater'` is also a campaign map layer (`layer === 'underwater'`), only used in the campaign files.
    const found = sources
      .filter(({ file }) => !(file in MAY_NAME_LEVELS))
      .flatMap(({ file, text }) => LEVEL_IDS.filter(id => new RegExp(`['"]${id}['"]`).test(text)).map(id => `${file}: ${id}`));
    expect(found, 'move what is specific to this level into its module').toEqual([]);
  });
});
