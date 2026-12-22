/** Formats Level Checker sweeps as the Markdown report `level-check-report.md`. */
import { LEVEL_CONSTRAINTS } from '../../src/logic/constraints.ts';
import type { DifficultyMetrics } from '../../src/logic/difficultyMetrics.ts';
import type { GenerationDiagnostics } from '../../src/types/index.ts';
import { isMapDataContradiction, type SweepRow } from './sweep.ts';

const MAX_CONTRADICTIONS_PER_ROW = 8;

const sum = (xs: readonly number[]): number => xs.reduce((a, b) => a + b, 0);
const avg = (xs: readonly number[]): number => sum(xs) / Math.max(1, xs.length);
const max = (xs: readonly number[]): number => (xs.length ? Math.max(...xs) : 0);
const median = (xs: readonly number[]): number =>
  xs.length ? [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)] : 0;
const bold = (text: string | number, when: boolean): string => (when ? `**${text}**` : String(text));

function formatRepairs(generation: readonly GenerationDiagnostics[]): string {
  const totals = new Map<string, number>();
  for (const { repairs } of generation) {
    for (const { id, count } of repairs) totals.set(id, (totals.get(id) ?? 0) + count);
  }
  return [...totals].map(([id, count]) => `${id} ×${count}`).join(', ') || '—';
}

function formatGenerationRow(r: SweepRow): string {
  const retries = r.generation.map(g => g.wrapperRetries);
  const attempts = r.generation.map(g => g.attempts);
  const calls = r.generation.map(g => g.solverCalls);
  const rejected = sum(r.generation.map(g => g.rejectedSolves));
  const regenSeeds = retries.filter(n => n > 0).length;
  const cells = [
    r.levelId,
    r.call.presetId,
    `${r.call.targetSteps} / ${r.call.numDiggers}`,
    r.steps.length ? `${Math.min(...r.steps)} / ${median(r.steps)} / ${max(r.steps)}` : '—',
    bold(r.nulls + r.failures.length, r.nulls + r.failures.length > 0),
    regenSeeds ? `**${regenSeeds}/${r.seeds}** / ${max(retries)}` : `0/${r.seeds}`,
    `${avg(attempts).toFixed(1)} / ${max(attempts)}`,
    `${avg(calls).toFixed(1)} / ${max(calls)}`,
    bold(rejected, rejected > 0),
    formatRepairs(r.generation),
    `${avg(r.ms).toFixed(0)} / ${max(r.ms).toFixed(0)}`
  ];
  return `| ${cells.join(' | ')} |`;
}

function formatConstraintRow(r: SweepRow): string {
  const cells = LEVEL_CONSTRAINTS.map(({ id }) => {
    const tally = r.constraints.get(id);
    if (!tally) return 'exempt';
    if (!tally.firstPassSeeds && !tally.finalSeeds) return '·';
    return `${tally.firstPassSeeds} / ${bold(tally.finalSeeds, tally.finalSeeds > 0)}`;
  });
  return `| ${r.levelId} | ${r.call.presetId} | ${r.seeds} | ${cells.join(' | ')} |`;
}

/** Exemptions grouped by constraint and reason, so each reason is listed once with the rows it covers. */
function formatExemptions(rows: readonly SweepRow[]): string[] {
  return LEVEL_CONSTRAINTS.flatMap(({ id }) => {
    const byReason = new Map<string, Map<string, string[]>>();
    for (const r of rows) {
      const reason = r.exemptions.get(id);
      if (!reason) continue;
      const levels = byReason.get(reason) ?? new Map<string, string[]>();
      byReason.set(reason, levels);
      levels.set(r.levelId, [...(levels.get(r.levelId) ?? []), r.call.presetId]);
    }
    return [...byReason].map(([reason, levels]) => {
      const covered = [...levels].map(([levelId, presets]) => `${levelId} (${presets.join(', ')})`).join('; ');
      return `- \`${id}\`: ${reason} — ${covered}`;
    });
  });
}

function formatContradictions(rows: readonly SweepRow[]): string[] {
  const lines: string[] = [];
  for (const r of rows) {
    const groups = r.coordinateGroups.filter(g => isMapDataContradiction(g, r.seeds));
    if (groups.length === 0) continue;
    lines.push(`**${r.levelId} / ${r.call.presetId}**`, '');
    for (const g of groups.slice(0, MAX_CONTRADICTIONS_PER_ROW)) {
      const status = g.finalSeeds ? `**${g.finalSeeds} shipped**` : 'all repaired';
      lines.push(`- \`${g.constraint}\` ${g.coordinates} — ${g.seeds}/${r.seeds} seeds, ${status}; e.g. ${g.example}`);
    }
    const hidden = groups.length - MAX_CONTRADICTIONS_PER_ROW;
    if (hidden > 0) lines.push(`- …and ${hidden} more`);
    lines.push('');
  }
  return lines.length ? lines : ['None found.', ''];
}

function formatShippedViolations(rows: readonly SweepRow[]): string[] {
  const lines = rows.flatMap(r => [
    ...r.failures.map(message => `- ${r.levelId} / ${r.call.presetId}: generation failed: ${message}`),
    ...[...r.constraints]
      .filter(([, tally]) => tally.finalSeeds > 0)
      .map(([id, tally]) =>
        `- ${r.levelId} / ${r.call.presetId}: \`${id}\` on ${tally.finalSeeds}/${r.seeds} seeds; e.g. ${tally.example}`)
  ]);
  return lines.length ? lines : ['None.'];
}

const METRICS: ReadonlyArray<{ id: Exclude<keyof DifficultyMetrics, 'undecided'>; label: string }> = [
  { id: 'decisionPoints', label: 'decision points' },
  { id: 'branchingFactor', label: 'trades on offer' },
  { id: 'deadEnds', label: 'dead ends' },
  { id: 'traps', label: 'traps' },
  { id: 'itemsInFlight', label: 'items in flight' }
];

function formatDifficultyRow(r: SweepRow): string {
  const cells = METRICS.map(({ id }) => {
    const values = r.difficulty.map(d => d[id]);
    const [low, high] = [Math.min(...values), Math.max(...values)];
    const range = low === high ? '' : ` (${Number(low.toFixed(1))}–${Number(high.toFixed(1))})`;
    return `${avg(values).toFixed(1)}${range}`;
  });
  const undecided = sum(r.difficulty.map(d => d.undecided));
  return `| ${[r.levelId, r.call.presetId, r.difficulty.length, avg(r.steps).toFixed(1), ...cells, bold(undecided, undecided > 0)].join(' | ')} |`;
}

/** Per level and pair of neighbouring presets: the metrics that go down or stay the same. */
export function formatLadder(rows: readonly SweepRow[]): string[] {
  const lines: string[] = [];
  for (let i = 1; i < rows.length; i++) {
    const [easier, harder] = [rows[i - 1], rows[i]];
    if (easier.levelId !== harder.levelId || !easier.difficulty.length || !harder.difficulty.length) continue;
    const metrics = [
      { label: 'steps', before: avg(easier.steps), after: avg(harder.steps) },
      ...METRICS.map(({ id, label }) => ({
        label, before: avg(easier.difficulty.map(d => d[id])), after: avg(harder.difficulty.map(d => d[id]))
      }))
    ].map(m => ({ ...m, before: m.before.toFixed(1), after: m.after.toFixed(1) }));
    const down = metrics.filter(m => Number(m.after) < Number(m.before));
    const same = metrics.filter(m => m.after === m.before);
    if (!down.length && !same.length) continue;
    lines.push(`- ${harder.levelId}, ${easier.call.presetId} → ${harder.call.presetId}: ${[
      down.length ? `**down**: ${down.map(m => `${m.label} ${m.before} → ${m.after}`).join(', ')}` : '',
      same.length ? `same: ${same.map(m => `${m.label} ${m.after}`).join(', ')}` : ''
    ].filter(Boolean).join('; ')}`);
  }
  return lines.length ? lines : ['Every metric rises with every preset.'];
}

export function formatReport(rows: readonly SweepRow[], seedInfo: string): string {
  return [
    '# Level Check Report',
    '',
    `Generated ${new Date().toISOString()} · ${seedInfo}`,
    '',
    '## Generation effort',
    '',
    'From `diagnostics.generation`. Goal: failed 0, regen 0, rejected 0. **failed** = no puzzle, or one that did not',
    'win its engine replay. **regen** = whole puzzles replaced by `generateLevelPuzzle` (seeds needing any / max).',
    '**attempts** = candidates the level generator started. **rejected** = solver calls that found no solution.',
    '**repairs** = deterministic fixes, summed over all seeds and attempts (discarded candidates included).',
    '',
    '| level | preset | knob (steps/diggers) | actual steps (min/med/max) | failed | regen (seeds / max) | attempts avg / max | solver avg / max | rejected total | repairs | ms avg / max |',
    '|---|---|---|---|---|---|---|---|---|---|---|',
    ...rows.map(formatGenerationRow),
    '',
    '## Constraints',
    '',
    'Seeds violating each constraint: first generated puzzle / shipped puzzle. `·` = none.',
    '',
    `| level | preset | seeds | ${LEVEL_CONSTRAINTS.map(c => c.id).join(' | ')} |`,
    `|---|---|---|${LEVEL_CONSTRAINTS.map(() => '---').join('|')}|`,
    ...rows.map(formatConstraintRow),
    '',
    ...LEVEL_CONSTRAINTS.map(c => `- \`${c.id}\`: ${c.description}`),
    '',
    '### Exemptions',
    '',
    ...formatExemptions(rows),
    '',
    '## Difficulty',
    '',
    'Measured along the solution, average (min–max), with every free item at hand (`src/logic/difficultyMetrics.ts`).',
    '**decision points** = moments with two or more trades on offer. **dead ends** = trades on offer, over all moments,',
    'that make the goal unreachable. **traps** = the different trades among them. **items in flight** = most kinds of',
    'trade goods carried towards a later trade. **undecided** = trades the search gave up on (not counted as dead ends).',
    '',
    `| level | preset | seeds | steps | ${METRICS.map(m => m.label).join(' | ')} | undecided |`,
    `|---|---|---|---|${METRICS.map(() => '---').join('|')}|---|`,
    ...rows.filter(r => r.difficulty.length > 0).map(formatDifficultyRow),
    '',
    '### Where the ladder does not rise',
    '',
    ...formatLadder(rows),
    '',
    '## Map-data contradictions',
    '',
    'The same coordinates violate a constraint on at least 2 seeds and 10% of them: a design bug in the map data or',
    'the generator rules, not bad luck.',
    '',
    ...formatContradictions(rows),
    '## Violations in shipped puzzles',
    '',
    ...formatShippedViolations(rows)
  ].join('\n') + '\n';
}
