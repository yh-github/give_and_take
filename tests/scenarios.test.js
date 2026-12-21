// Characterization scenarios (docs/HEADLESS_ENGINE_PLAN.md, Phase 0) run on every driver: the legacy driver
// (today's rules from the pure helpers) and the engine driver (src/engine step). The scenario catalog
// (tests/scenarios/catalog/) must pass unchanged on both. Scenarios that need a mechanic the engine does not
// model yet are legacy-only (engineDriver.supports); that list may only shrink.
import { describe, it, expect } from 'vitest';
import { SCENARIO_GROUPS, ALL_SCENARIOS } from './scenarios/catalog/index.ts';
import { legacyDriver } from './scenarios/legacyDriver.ts';
import { engineDriver } from './scenarios/engineDriver.ts';
import { runScenario } from './scenarios/runner.ts';

const DRIVERS = [legacyDriver, engineDriver];

/**
 * Scenarios the engine cannot run yet (26 after Phase 1; 12 after Phase 2: only air). Lower it as phases land.
 */
const ENGINE_LEGACY_ONLY_MAX = 12;

for (const driver of DRIVERS) {
  describe(`Scenarios on ${driver.name}`, () => {
    for (const [group, scenarios] of Object.entries(SCENARIO_GROUPS)) {
      describe(group, () => {
        for (const scenario of scenarios) {
          const unsupported = driver.supports?.(scenario) ?? null;
          if (unsupported) {
            it.skip(`${scenario.name} [legacy-only: ${unsupported}]`, () => {});
            continue;
          }
          it(scenario.name, () => {
            expect(runScenario(scenario, driver).failures).toEqual([]);
          });
        }
      });
    }
  });
}

describe('Scenario catalog hygiene', () => {
  it('has unique names and never mutates its fixtures', () => {
    const names = ALL_SCENARIOS.map(s => s.name);
    expect(new Set(names).size).toBe(names.length);
    const before = JSON.stringify(ALL_SCENARIOS);
    for (const scenario of ALL_SCENARIOS) runScenario(scenario, legacyDriver);
    for (const scenario of ALL_SCENARIOS) if (!engineDriver.supports(scenario)) runScenario(scenario, engineDriver);
    expect(JSON.stringify(ALL_SCENARIOS)).toBe(before);
  });

  it('the legacy-only list only shrinks', () => {
    const legacyOnly = ALL_SCENARIOS.filter(s => engineDriver.supports(s));
    expect(legacyOnly.length).toBeLessThanOrEqual(ENGINE_LEGACY_ONLY_MAX);
    if (legacyOnly.length < ENGINE_LEGACY_ONLY_MAX) {
      expect.fail(`engine now runs more scenarios: lower ENGINE_LEGACY_ONLY_MAX to ${legacyOnly.length}`);
    }
  });

  it('detects a wrong expectation (the runner is not vacuous)', () => {
    const [first] = ALL_SCENARIOS;
    const broken = { ...first, expect: { ...first.expect, historyDepth: 999 } };
    expect(runScenario(broken, legacyDriver).failures.length).toBeGreaterThan(0);
    const unexpectedReject = {
      ...first,
      actions: [{ type: 'undo' }],
      expect: {}
    };
    expect(runScenario(unexpectedReject, legacyDriver).failures).toEqual([
      `[${first.name}] step 0 (undo): unexpectedly rejected (nothing_to_undo)`
    ]);
  });
});
