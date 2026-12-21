/**
 * Driver-agnostic scenario runner. Pure: returns failures as strings, so it works under any test framework
 * and can be reused by fuzzers / the Level Checker.
 */
import type {
  ObservedState,
  RejectReason,
  Scenario,
  ScenarioAction,
  ScenarioDriver,
  ScenarioStep,
  StateExpectation,
  StepExpectation
} from './types.ts';

export interface ScenarioTraceEntry {
  index: number;
  action: ScenarioAction;
  rejected: RejectReason | null;
  observed: ObservedState;
}

export interface ScenarioRunResult {
  failures: string[];
  trace: ScenarioTraceEntry[];
  final: ObservedState;
}

const sortedCopy = <T>(arr: readonly T[]): T[] =>
  [...arr].sort((a, b) => String(a).localeCompare(String(b)));

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

/** Returns a list of human-readable mismatches between `observed` and `exp` (empty = match). */
export function checkState(observed: ObservedState, exp: StateExpectation, where: string): string[] {
  const out: string[] = [];
  const fail = (field: string, expected: unknown, actual: unknown) =>
    out.push(`${where}: ${field} expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);

  if (exp.inventory !== undefined && !same(observed.inventory, exp.inventory)) {
    fail('inventory', exp.inventory, observed.inventory);
  }
  if (exp.inventorySorted !== undefined && !same(sortedCopy(observed.inventory), sortedCopy(exp.inventorySorted))) {
    fail('inventorySorted', sortedCopy(exp.inventorySorted), sortedCopy(observed.inventory));
  }
  for (const id of exp.inventoryIncludes ?? []) {
    if (!observed.inventory.includes(id)) fail(`inventoryIncludes(${id})`, true, observed.inventory);
  }
  for (const id of exp.inventoryExcludes ?? []) {
    if (observed.inventory.includes(id)) fail(`inventoryExcludes(${id})`, true, observed.inventory);
  }
  if (exp.defeated !== undefined && !same(sortedCopy(observed.defeated), sortedCopy(exp.defeated))) {
    fail('defeated', sortedCopy(exp.defeated), sortedCopy(observed.defeated));
  }
  for (const id of exp.defeatedIncludes ?? []) {
    if (!observed.defeated.includes(id)) fail(`defeatedIncludes(${id})`, true, observed.defeated);
  }
  for (const id of exp.defeatedExcludes ?? []) {
    if (observed.defeated.includes(id)) fail(`defeatedExcludes(${id})`, true, observed.defeated);
  }
  if (exp.unlockedZones !== undefined) {
    const a = [...new Set(observed.unlockedZones)].sort((x, y) => x - y);
    const e = [...new Set(exp.unlockedZones)].sort((x, y) => x - y);
    if (!same(a, e)) fail('unlockedZones', e, a);
  }
  if (exp.chest !== undefined && !same(sortedCopy(observed.chest), sortedCopy(exp.chest))) {
    fail('chest', sortedCopy(exp.chest), sortedCopy(observed.chest));
  }
  if (exp.worldItems !== undefined && !same(sortedCopy(observed.worldItems), sortedCopy(exp.worldItems))) {
    fail('worldItems', sortedCopy(exp.worldItems), sortedCopy(observed.worldItems));
  }
  const scalarFields = [
    'air',
    'isTransformed',
    'hasUnlockedMerman',
    'status',
    'outOfAir',
    'atCamp',
    'historyDepth'
  ] as const;
  for (const f of scalarFields) {
    if (exp[f] !== undefined && observed[f] !== exp[f]) fail(f, exp[f], observed[f]);
  }
  if (exp.heroZone !== undefined && observed.hero.zone !== exp.heroZone) {
    fail('heroZone', exp.heroZone, observed.hero.zone);
  }
  if (exp.ninjaFoundIds !== undefined && !same(sortedCopy(observed.ninjaFoundIds), sortedCopy(exp.ninjaFoundIds))) {
    fail('ninjaFoundIds', exp.ninjaFoundIds, observed.ninjaFoundIds);
  }
  if (exp.portalPlaced !== undefined && !same(observed.portalPlaced, exp.portalPlaced)) {
    fail('portalPlaced', exp.portalPlaced, observed.portalPlaced);
  }
  return out;
}

function splitStep(step: ScenarioStep): { action: ScenarioAction; then?: StepExpectation } {
  const { then, ...action } = step;
  return { action: action as ScenarioAction, then };
}

/** Runs `scenario` on `driver` and collects every mismatch (it never throws on a mismatch). */
export function runScenario<S>(scenario: Scenario, driver: ScenarioDriver<S>): ScenarioRunResult {
  const failures: string[] = [];
  const trace: ScenarioTraceEntry[] = [];
  const strict = scenario.strictRejections !== false;
  let state = driver.init(scenario.fixture, scenario.settings ?? {});

  scenario.actions.forEach((step, index) => {
    const { action, then } = splitStep(step);
    const outcome = driver.step(state, action);
    state = outcome.state;
    const rejected = outcome.rejected ?? null;
    const observed = driver.observe(state);
    trace.push({ index, action, rejected, observed });
    const where = `[${scenario.name}] step ${index} (${action.type}${'entityId' in action ? ` ${action.entityId}` : ''})`;

    if (then && then.rejected !== undefined) {
      if (rejected !== then.rejected) {
        failures.push(`${where}: rejected expected ${JSON.stringify(then.rejected)}, got ${JSON.stringify(rejected)}`);
      }
    } else if (strict && rejected !== null) {
      failures.push(`${where}: unexpectedly rejected (${rejected})`);
    }
    if (then) failures.push(...checkState(observed, then, where));
  });

  const final = driver.observe(state);
  failures.push(...checkState(final, scenario.expect, `[${scenario.name}] final`));
  return { failures, trace, final };
}
