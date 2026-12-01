/** Scores the detectors against the labelled cases in ./cases.ts. Pure: no I/O. */
import { buildContext, detectAll, normalizeConfluencePage, normalizeJiraIssue, type HelpEvent, type Person, type SignalKind, type SignalTag } from '../src/engine';
import { ANCHOR, BOT, CAST, buildCases, type EvalCase, type Expected } from './cases';
import type { Persona } from '../src/sample/builders';

const SITE = 'https://eval.example.atlassian.net';
const CATS = { 'to do': 'new', 'in progress': 'indeterminate', blocked: 'indeterminate', 'waiting for support': 'indeterminate', diblokir: 'indeterminate', done: 'done' };

export interface Counts {
  tp: number;
  fp: number;
  fn: number;
  precision: number | null;
  recall: number | null;
}
export interface CaseResult {
  id: string;
  note: string;
  trap: boolean;
  expected: string[];
  predicted: string[];
  falsePositives: string[];
  missed: string[];
}
export interface EvalReport {
  cases: number;
  positives: number;
  traps: number;
  bySignal: Record<SignalKind | SignalTag | 'all credits', Counts>;
  trapCasesWithAnyCredit: number;
  /** Total credits handed out on trap (noise-only) threads. */
  trapCredits: number;
  results: CaseResult[];
}

/** The people a set of cases is written with, keyed by the slug the labels use. */
export interface Cast {
  people: Record<string, Persona>;
  bot: Persona;
  anchor: Date;
}
const HAND_CAST: Cast = { people: CAST, bot: BOT, anchor: ANCHOR };
const label = (kind: string, helper: string, helped: string) => `${kind}:${helper}→${helped}`;

function ratio(n: number, d: number): number | null {
  return d === 0 ? null : Math.round((n / d) * 1000) / 1000;
}
function counts(tp: number, fp: number, fn: number): Counts {
  return { tp, fp, fn, precision: ratio(tp, tp + fp), recall: ratio(tp, tp + fn) };
}

export function detectCase(cs: EvalCase<string>, cast: Cast = HAND_CAST): HelpEvent[] {
  const people: Person[] = [...Object.values(cast.people), cast.bot].map((p) => ({
    accountId: p.id,
    displayName: p.displayName,
    accountType: p.accountType ?? 'atlassian',
    firstSeenAt: new Date(cast.anchor.getTime() - p.joinedDaysAgo * 86_400_000).toISOString(),
  }));
  const teams = Object.fromEntries(Object.values(cast.people).map((p) => [p.id, p.team]));
  const names = Object.fromEntries(people.map((p) => [p.accountId, p.displayName]));
  const timelines = [];
  if (cs.jira) {
    const n = normalizeJiraIssue(cs.jira, { siteUrl: SITE, statusCategories: CATS });
    timelines.push(n.timeline);
    people.push(...n.people);
  }
  if (cs.page) {
    const n = normalizeConfluencePage({ siteUrl: SITE, displayNames: names, ...cs.page });
    timelines.push(n.timeline);
    people.push(...n.people);
  }
  return detectAll(timelines, buildContext({ people, teams }));
}

/** Multiset match of (kind, helper, helped); tags are scored on matched credits only. */
export function evaluate(cases: EvalCase<string>[] = buildCases(), cast: Cast = HAND_CAST): EvalReport {
  const slugOf = new Map<string, string>([...Object.entries(cast.people).map(([k, p]) => [p.id, k] as const), [cast.bot.id, 'bot']]);
  const kinds: SignalKind[] = ['unblock', 'answer', 'doc-care'];
  const tags: SignalTag[] = ['newcomer', 'cross-team'];
  const k = Object.fromEntries([...kinds, ...tags].map((x) => [x, { tp: 0, fp: 0, fn: 0 }])) as Record<string, { tp: number; fp: number; fn: number }>;
  const results: CaseResult[] = [];
  let trapHits = 0;
  let trapCredits = 0;

  for (const cs of cases) {
    const got = detectCase(cs, cast).map((e) => ({ kind: e.kind, helper: slugOf.get(e.helperId) ?? e.helperId, helped: slugOf.get(e.helpedId) ?? e.helpedId, tags: e.tags }));
    const open: (Expected<string> | undefined)[] = [...cs.expect];
    const fps: string[] = [];
    for (const g of got) {
      const i = open.findIndex((x) => x && x.kind === g.kind && x.helper === g.helper && x.helped === g.helped);
      if (i < 0) {
        k[g.kind].fp++;
        fps.push(label(g.kind, g.helper, g.helped));
        for (const t of g.tags) k[t].fp++;
        continue;
      }
      const want = open[i]!;
      open[i] = undefined;
      k[g.kind].tp++;
      const wantTags = new Set(want.tags ?? []);
      for (const t of tags) {
        const has = g.tags.includes(t);
        if (has && wantTags.has(t)) k[t].tp++;
        else if (has) k[t].fp++;
        else if (wantTags.has(t)) k[t].fn++;
      }
    }
    const missed = open.filter((x): x is Expected<string> => !!x);
    for (const x of missed) {
      k[x.kind].fn++;
      for (const t of x.tags ?? []) k[t].fn++;
    }
    if (cs.trap && got.length) trapHits++;
    if (cs.trap) trapCredits += got.length;
    results.push({
      id: cs.id,
      note: cs.note,
      trap: !!cs.trap,
      expected: cs.expect.map((x) => label(x.kind, x.helper, x.helped)),
      predicted: got.map((g) => label(g.kind, g.helper, g.helped)),
      falsePositives: fps,
      missed: missed.map((x) => label(x.kind, x.helper, x.helped)),
    });
  }
  const all = kinds.reduce((a, x) => ({ tp: a.tp + k[x].tp, fp: a.fp + k[x].fp, fn: a.fn + k[x].fn }), { tp: 0, fp: 0, fn: 0 });
  return {
    cases: cases.length,
    positives: cases.filter((x) => x.expect.length).length,
    traps: cases.filter((x) => x.trap).length,
    bySignal: {
      unblock: counts(k.unblock.tp, k.unblock.fp, k.unblock.fn),
      answer: counts(k.answer.tp, k.answer.fp, k.answer.fn),
      'doc-care': counts(k['doc-care'].tp, k['doc-care'].fp, k['doc-care'].fn),
      newcomer: counts(k.newcomer.tp, k.newcomer.fp, k.newcomer.fn),
      'cross-team': counts(k['cross-team'].tp, k['cross-team'].fp, k['cross-team'].fn),
      'all credits': counts(all.tp, all.fp, all.fn),
    },
    trapCasesWithAnyCredit: trapHits,
    trapCredits,
    results,
  };
}

const NAMES: Record<string, string> = { unblock: 'Unblocked', answer: 'Answered', 'doc-care': 'Cared for docs', newcomer: 'New joiner (tag)', 'cross-team': 'Cross-team (tag)', 'all credits': 'All credits' };
const pct = (x: number | null) => (x === null ? 'n/a' : x.toFixed(2));

export function formatReport(r: EvalReport): string {
  const rows = Object.entries(r.bySignal).map(([key, c]) => `| ${NAMES[key]} | ${pct(c.precision)} | ${pct(c.recall)} | ${c.tp} | ${c.fp} | ${c.fn} |`);
  const errors = r.results.filter((x) => x.falsePositives.length || x.missed.length);
  return [
    `Unsung precision eval: ${r.cases} labelled cases (${r.positives} with real help, ${r.traps} traps), default settings.`,
    '',
    '| Signal | Precision | Recall | TP | FP | FN |',
    '|---|---|---|---|---|---|',
    ...rows,
    '',
    `Traps that earned any credit: ${r.trapCasesWithAnyCredit} of ${r.traps}.`,
    '',
    'Errors (case · false positives · missed):',
    ...(errors.length ? errors.map((x) => `- ${x.id}${x.trap ? ' (trap)' : ''}: ${x.note}${x.falsePositives.length ? ` · FP ${x.falsePositives.join(', ')}` : ''}${x.missed.length ? ` · missed ${x.missed.join(', ')}` : ''}`) : ['- none']),
  ].join('\n');
}

/** Scale-set report: per-signal table, noise-only threads, and a per-scenario breakdown. */
export function formatSynth(title: string, cases: { id: string; scenario: string; trap?: boolean }[], r: EvalReport, showErrors: boolean): string {
  const rows = Object.entries(r.bySignal).map(([key, c]) => `| ${NAMES[key]} | ${pct(c.precision)} | ${pct(c.recall)} | ${c.tp} | ${c.fp} | ${c.fn} |`);
  const scen = new Map<string, { n: number; trap: boolean; exp: number; fp: number; fn: number }>();
  cases.forEach((cs, i) => {
    const res = r.results[i];
    const s = scen.get(cs.scenario) ?? { n: 0, trap: !!cs.trap, exp: 0, fp: 0, fn: 0 };
    s.n++;
    s.exp += res.expected.length;
    s.fp += res.falsePositives.length;
    s.fn += res.missed.length;
    scen.set(cs.scenario, s);
  });
  const lines = [
    `## ${title}`,
    '',
    `${r.cases} threads: ${r.positives} with real help (${r.bySignal['all credits'].tp + r.bySignal['all credits'].fn} credits expected), ${r.traps} noise-only.`,
    '',
    '| Signal | Precision | Recall | TP | FP | FN |',
    '|---|---|---|---|---|---|',
    ...rows,
    '',
    `False credits on noise-only threads: **${r.trapCredits}** credits on ${r.trapCasesWithAnyCredit} of ${r.traps} threads.`,
    '',
    '| Scenario | Threads | Noise? | Expected credits | False credits | Missed |',
    '|---|---|---|---|---|---|',
    ...[...scen.entries()].sort((a, b) => Number(a[1].trap) - Number(b[1].trap) || a[0].localeCompare(b[0])).map(([k, s]) => `| ${k} | ${s.n} | ${s.trap ? 'yes' : ''} | ${s.exp} | ${s.fp} | ${s.fn} |`),
  ];
  if (showErrors) {
    const errs = r.results.filter((x) => x.falsePositives.length || x.missed.length);
    lines.push('', `Errors (${errs.length}, first 40):`, ...errs.slice(0, 40).map((x) => `- ${x.id}: ${x.note}${x.falsePositives.length ? ` · FP ${x.falsePositives.join(', ')}` : ''}${x.missed.length ? ` · missed ${x.missed.join(', ')}` : ''}`));
  }
  return lines.join('\n');
}
