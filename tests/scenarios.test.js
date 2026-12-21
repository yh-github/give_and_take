// Phase 0 safety net (docs/HEADLESS_ENGINE_PLAN.md): characterization scenarios for today's rules.
// To retarget at the engine, add a driver next to `legacyDriver` and include it in DRIVERS; the scenario
// catalog (tests/scenarios/catalog/) must pass unchanged on every driver.
import { describe, it, expect } from 'vitest';
import { SCENARIO_GROUPS, ALL_SCENARIOS } from './scenarios/catalog/index.ts';
import { legacyDriver } from './scenarios/legacyDriver.ts';
import { runScenario } from './scenarios/runner.ts';

const DRIVERS = [legacyDriver];

for (const driver of DRIVERS) {
  describe(`Scenarios on ${driver.name}`, () => {
    for (const [group, scenarios] of Object.entries(SCENARIO_GROUPS)) {
      describe(group, () => {
        for (const scenario of scenarios) {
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
    expect(JSON.stringify(ALL_SCENARIOS)).toBe(before);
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
