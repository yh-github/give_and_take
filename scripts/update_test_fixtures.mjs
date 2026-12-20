import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const outDir = path.join(repoRoot, 'tests', 'fixtures', 'puzzles');
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gt-fixtures-'));
const entryPath = path.join(tmpDir, 'entry.ts');
const bundlePath = path.join(tmpDir, 'bundle.mjs');

const specs = [
  { levelId: 'home_village', targetSteps: 4, numDiggers: 0, seed: 'fixture-home-village-v1' },
  { levelId: 'underground', targetSteps: 7, numDiggers: 0, seed: 'fixture-underground-v1' },
  { levelId: 'underwater', targetSteps: 4, numDiggers: 0, seed: 'fixture-underwater-v1' },
  { levelId: 'deep_cave', targetSteps: 3, numDiggers: 0, seed: 'fixture-deep-cave-v1' },
  { levelId: 'shipwreck', targetSteps: 3, numDiggers: 0, seed: 'fixture-shipwreck-v1' },
  { levelId: 'ninja_garden', targetSteps: 3, numDiggers: 0, seed: 'fixture-ninja-garden-v1' }
];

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
