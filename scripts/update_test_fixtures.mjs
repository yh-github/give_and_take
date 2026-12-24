import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const outDir = path.join(repoRoot, 'tests', 'fixtures', 'puzzles');

/**
 * The frozen puzzles of tests/fixtures/puzzles/. Writing one again brings in everything its generator changed since,
 * and many tests depend on them, so name the levels you want: `npm run update-fixtures -- my_level`.
 */
const allSpecs = [
  { levelId: 'home_village', targetSteps: 4, numDiggers: 0, seed: 'fixture-home-village-v1' },
  { levelId: 'home_island', targetSteps: 7, numDiggers: 0, seed: 'fixture-home-island-v1' },
  { levelId: 'river_ride', targetSteps: 14, numDiggers: 1, seed: 'fixture-river-ride-v1' },
  { levelId: 'underground', targetSteps: 7, numDiggers: 0, seed: 'fixture-underground-v1' },
  { levelId: 'underwater', targetSteps: 4, numDiggers: 0, seed: 'fixture-underwater-v1' },
  { levelId: 'deep_cave', targetSteps: 3, numDiggers: 0, seed: 'fixture-deep-cave-v1' },
  { levelId: 'shipwreck', targetSteps: 3, numDiggers: 0, seed: 'fixture-shipwreck-v1' },
  { levelId: 'ninja_garden', targetSteps: 3, numDiggers: 0, seed: 'fixture-ninja-garden-v1' },
  { levelId: 'waterfall_cove', targetSteps: 4, numDiggers: 0, seed: 'fixture-waterfall-cove-v1' },
  { levelId: 'shipwreck_v2', targetSteps: 4, numDiggers: 0, seed: 'fixture-shipwreck-v2-v1' },
  { levelId: 'sweet_alien_planet', targetSteps: 3, numDiggers: 0, seed: 'fixture-sweet-alien-planet-v1' }
];
const args = process.argv.slice(2);
const unknown = args.filter(arg => arg !== '--all' && !allSpecs.some(s => s.levelId === arg));
if (args.length === 0 || unknown.length > 0) {
  if (unknown.length > 0) console.error(`No fixture spec for: ${unknown.join(', ')} (add it to allSpecs)`);
  console.error(`Usage: npm run update-fixtures -- <level id>... | --all\nLevels: ${allSpecs.map(s => s.levelId).join(', ')}`);
  process.exit(1);
}
const specs = args.includes('--all') ? allSpecs : allSpecs.filter(s => args.includes(s.levelId));

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gt-fixtures-'));
const entryPath = path.join(tmpDir, 'entry.ts');
const bundlePath = path.join(tmpDir, 'bundle.mjs');

const entrySource = `
import fs from 'node:fs';
import path from 'node:path';
import LEVEL_LOGIC_REGISTRY from ${JSON.stringify(path.join(repoRoot, 'src/levels/logicRegistry.ts'))};
import { generateLevelPuzzle } from ${JSON.stringify(path.join(repoRoot, 'src/logic/generator.ts'))};

const outDir = ${JSON.stringify(outDir)};
const specs = ${JSON.stringify(specs)};
fs.mkdirSync(outDir, { recursive: true });

for (const spec of specs) {
  const level = LEVEL_LOGIC_REGISTRY[spec.levelId];
  if (!level) throw new Error('Unknown level: ' + spec.levelId);
  const puzzle = generateLevelPuzzle(level, spec.targetSteps, spec.numDiggers, spec.seed);
  if (!puzzle) throw new Error('Failed to generate fixture for ' + spec.levelId);
  const payload = {
    fixtureVersion: 1,
    levelId: spec.levelId,
    targetSteps: spec.targetSteps,
    numDiggers: spec.numDiggers,
    seed: spec.seed,
    puzzle
  };
  const outFile = path.join(outDir, spec.levelId + '.json');
  fs.writeFileSync(outFile, JSON.stringify(payload, null, 2) + '\\n');
  console.log('Wrote', path.relative(${JSON.stringify(repoRoot)}, outFile), 'entities:', puzzle.puzzleEntities.length, 'startItems:', puzzle.startItems.length);
}
`;

try {
  fs.writeFileSync(entryPath, entrySource);
  execFileSync(
    path.join(repoRoot, 'node_modules', '.bin', 'rolldown'),
    [entryPath, '--platform', 'node', '--format', 'esm', '-o', bundlePath],
    { cwd: repoRoot, stdio: 'inherit' }
  );
  execFileSync(process.execPath, [bundlePath], { cwd: repoRoot, stdio: 'inherit' });
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
