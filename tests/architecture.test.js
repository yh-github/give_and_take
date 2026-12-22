// The border between the headless engine and React (AGENTS.md, "Architecture"; docs/HEADLESS_ENGINE_PLAN.md §2).
// These checks read the source text, so a new file or a new level is covered without anyone registering it here.
//
// The numbers below are ratchets: they say what is left over today. When one of them fails because the count went
// *up*, move the code to the right side of the border; when it went *down*, lower the number.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const SRC = path.resolve(import.meta.dirname, '..', 'src');

const listFiles = dir =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? listFiles(full) : /\.tsx?$/.test(entry.name) ? [full] : [];
  });

const stripComments = text => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1');

const sources = new Map(
  listFiles(SRC).map(file => [path.relative(SRC, file).split(path.sep).join('/'), stripComments(fs.readFileSync(file, 'utf8'))])
);

/** Runtime imports of `file` (type-only ones vanish at build time): `{ spec, target }`, `target` relative to src/. */
function importsOf(file) {
  const found = [];
  const re = /(?:^|\n)\s*(?:import|export)\s+(type\s+)?(?:[\w*{}\s,$]+?\s+from\s+)?['"]([^'"]+)['"]|\bimport\(\s*['"]([^'"]+)['"]\s*\)/g;
  for (const [, isType, fromSpec, dynamicSpec] of sources.get(file).matchAll(re)) {
    if (isType) continue;
    const spec = fromSpec ?? dynamicSpec;
    found.push({ spec, target: spec.startsWith('.') ? path.posix.join(path.posix.dirname(file), spec) : null });
  }
  return found;
}

const countMatches = (text, re) => (text.match(re) ?? []).length;

/** `{ file: count }` of the files where `re` matches. */
const countPerFile = (files, re) =>
  Object.fromEntries(files.map(file => [file, countMatches(sources.get(file), re)]).filter(([, count]) => count > 0));

// ─── Who is who ─────────────────────────────────────────────────────────────────

/** `.ts` files under `src/levels/` that belong to the View, and why. Everything else there is logic. */
const LEVEL_VIEW_FILES = {
  'levels/index.ts': 'the registry with components attached',
  'levels/ninja_garden/propLight.ts': 'draws the lantern light on canvases'
};
/** Browser services next to the logic: storage, the service worker, the generator worker. No game rules in them. */
const PLATFORM_FILES = {
  'logic/pwaUpdates.ts': 'service worker updates',
  'logic/saveState.ts': 'autosave in localStorage',
  'logic/campaign.ts': 'campaign progress in localStorage',
  'logic/levelSettings.ts': 'menu settings in localStorage',
  'levels/deep_cave/workerClient.ts': 'runs the generator in a Web Worker with a timeout'
};

const isLevelView = file => file.endsWith('.tsx') || /^levels\/[^/]+\/index\.ts$/.test(file) || file in LEVEL_VIEW_FILES;
const allFiles = [...sources.keys()];
const headless = allFiles.filter(f => /^(engine|logic|levels)\//.test(f) && !isLevelView(f));
const levelViews = allFiles.filter(f => f.startsWith('levels/') && f.endsWith('.tsx'));
const sharedUi = allFiles.filter(f => f.startsWith('components/'));

describe('the engine and the level logic are headless', () => {
  it('finds the sources', () => {
    expect(headless.length).toBeGreaterThan(80);
    expect(sharedUi.length).toBeGreaterThan(30);
    expect(headless).toContain('levels/rulesRegistry.ts');
    expect(headless).toContain('levels/sea_shared/fish.ts');
    for (const file of [...Object.keys(LEVEL_VIEW_FILES), ...Object.keys(PLATFORM_FILES)]) expect(allFiles).toContain(file);
    // The import scan sees single-line, multi-line and side-effect imports.
    expect(importsOf('engine/kernel.ts').map(i => i.target)).toContain('logic/rules.ts');
  });

  it('imports no package, no component and no View file', () => {
    const found = headless.flatMap(file =>
      importsOf(file)
        .filter(({ target }) => target === null || target.startsWith('components/') || isLevelView(target))
        .map(({ spec }) => `${file} -> ${spec}`)
    );
    expect(found, 'engine, logic and level rules must run without React').toEqual([]);
  });

  it('src/engine uses no clock, timer, browser or unseeded randomness, not even in the platform files it could reach', () => {
    const IMPURE = /\bDate\.now\b|\bnew Date\b|\bMath\.random\b|\bperformance\.|\bset(?:Timeout|Interval)\b|\brequestAnimationFrame\b|\b(?:window|document|navigator|localStorage)\b\s*[.?[]/g;
    expect(countPerFile(headless.filter(f => f.startsWith('engine/')), IMPURE)).toEqual({});
  });

  it('the rest of the logic only has the known fallbacks for callers that pass no seed or time', () => {
    const IMPURE = /\bDate\.now\b|\bnew Date\b|\bMath\.random\b|\bperformance\.|\bset(?:Timeout|Interval)\b|\brequestAnimationFrame\b|\b(?:window|document|navigator|localStorage)\b\s*[.?[]/g;
    const files = headless.filter(f => !f.startsWith('engine/') && !(f in PLATFORM_FILES));
    expect(countPerFile(files, IMPURE), 'use the clock and the random stream in GameState').toEqual({
      // `createRNG(null)`, and the `rng` defaults of the shuffles
      'logic/rng.ts': 3,
      // unique ids for callers that pass none
      'logic/campChest.ts': 2,
      'logic/underwater.ts': 1,
      // a random seed when none is given
      'levels/home_village/generator.ts': 2,
      'levels/waterfall_cove/generator.ts': 2,
      'levels/underground/generator.ts': 2,
      'levels/deep_cave/generator.ts': 2,
      'levels/shipwreck_v2/generator.ts': 2,
      // parameter defaults; the engine always passes its own
      'levels/deep_cave/slotGrid.ts': 2,
      'levels/ninja_garden/logic.ts': 5
    });
  });
});

describe('React asks the engine instead of deciding', () => {
  /** Functions that decide what happens in the game. The engine calls them; the View reads the `StepResult`. */
  const RULE_DECISIONS = [
    'evaluateEntityTrade', 'isValidEntityTrade', 'canFitInInventory', 'isUnderwaterBackpackFull', 'consumeRequiredItems',
    'computeUnlockedZones', 'isSectionedPortalComplete', 'storeItemInCampChest', 'takeItemFromCampChest',
    'resolveOutOfAirDrop', 'shouldRefillAirOnTrade', 'getDivingAirCost', 'getUnderwaterAirCost', 'chargeAir',
    'canDirectGrabFish', 'findInterceptedFish', 'createSpookedFishState', 'shouldSpookFishFromPoint', 'evaluateFishingCatch',
    'getBoatReqFishForTrinket', 'hopCritters', 'fleeNinjasFromLight', 'isNinjaCatchableAtSpot', 'evaluateCatchNow',
    'stepWithLevel', 'nextRandom', 'createRNG'
  ];
  const DECIDES = new RegExp(`\\b(?:${RULE_DECISIONS.join('|')})\\(`, 'g');

  it('every rule function in the list still exists', () => {
    const logic = headless.map(f => sources.get(f)).join('\n');
    expect(RULE_DECISIONS.filter(name => !new RegExp(`\\bexport (?:function|const) ${name}\\b`).test(logic))).toEqual([]);
  });

  it('components and hooks decide no rule themselves', () => {
    expect(countPerFile([...sharedUi, ...levelViews], DECIDES), 'dispatch an action, or `prepare` it to know the answer first').toEqual({
      // the hint ring around a fish within reach
      'components/WorldViewport.tsx': 2,
      // the needle of the timing-ring game, whose result goes into `catchFish`
      'components/FishingCatchOverlay.tsx': 1,
      // the price shown next to the air gauge
      'components/game/GameWorldShell.tsx': 1,
      // where to walk for a catch; `settleCatchAttempt` decides it
      'components/game/useNinjaGardenRuntime.ts': 1
    });
  });

  it('only useGameEngine runs the engine, and nobody in the View writes its state', () => {
    const view = [...sharedUi, ...levelViews];
    const runsEngine = view.filter(file =>
      /import\s*\{[^}]*\b(?:step|tick)\b(?!\w)[^}]*\}\s*from\s*['"][^'"]*engine\/(?:index|step)\.ts['"]/.test(sources.get(file))
    );
    expect(runsEngine).toEqual(['components/useGameEngine.ts']);
    const WRITES = /\blevelState(?:\.\w+|\[[^\]]+\])\s*=(?!=)|\bstate\.(?:inventory|defeated|campItems|unlockedZones)\.(?:push|splice)\(/g;
    expect(countPerFile(view, WRITES)).toEqual({
      // fills in the state of saves from before the engine
      'components/game/useGamePersistence.ts': 1
    });
  });

  it('a mini-game component plays an engine file of its own', () => {
    const minigames = levelViews.filter(f => /(?:Game|Sandbox)\.tsx$/.test(f));
    expect(minigames.length).toBeGreaterThanOrEqual(3);
    const withoutEngine = minigames.filter(f => !importsOf(f).some(({ target }) => target && /Engine\.ts$/.test(target)));
    // The rapids are to be replaced in the Waterfall Cove rewrite. No new exceptions.
    expect(withoutEngine).toEqual(['levels/waterfall_cove/WaterfallRapidsMiniGame.tsx']);
  });

  it('the shared UI imports no more from single levels than it does today', () => {
    const counts = Object.fromEntries(
      sharedUi
        .map(file => [file, importsOf(file).filter(({ target }) => target?.startsWith('levels/')).length])
        .filter(([, count]) => count > 0)
    );
    expect(counts, 'add what the UI needs to LevelRules, the definition or the settings').toEqual({
      'components/DifficultyControls.tsx': 2,
      'components/GameEntity.tsx': 3,
      'components/GameInstance.tsx': 8,
      'components/GameMenu.tsx': 2,
      'components/WorldViewport.tsx': 13,
      'components/game/GameWorldShell.tsx': 3,
      'components/game/useEntityInteraction.ts': 4,
      'components/game/useGamePersistence.ts': 5,
      'components/game/useHeroMovement.ts': 3,
      'components/game/useLightingAndVisibility.ts': 3,
      'components/game/useNinjaGardenRuntime.ts': 6,
      'components/game/usePuzzleLifecycle.ts': 1,
      'components/game/useSeaActions.ts': 4,
      'components/game/useSeaEnvironment.ts': 1,
      'components/game/useSolutionDemo.ts': 3,
      'components/game/useWorldNavigation.ts': 4
    });
  });
});
