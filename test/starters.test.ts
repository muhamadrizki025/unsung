import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { parse } from 'yaml';
import { FakeJira } from './fakeJira';
import { MemoryRepo } from '../src/core/repo';
import { UnsungService } from '../src/core/service';
import * as actions from '../src/core/actions';
import { newSeedState, runSeed } from '../src/core/demoSeed';
import { allowAll, buildContext, detectAll, DEMO_TEAMS, normalizeJiraIssue, type Person } from '../src/engine';

const root = path.resolve(__dirname, '..');
const manifest = parse(fs.readFileSync(path.join(root, 'manifest.yml'), 'utf8'));
const starters: string[] = manifest.modules['rovo:agent'][0].conversationStarters;
const now = () => new Date('2026-12-10T09:00:00Z');
const writer = { postIssueComment: async () => ({ id: 'c', url: 'u' }), createConfluenceDraft: async () => ({ id: 'p', url: 'u' }) };

/** How the agent answers each starter (prompts/agent.md, "Which action to use"). */
const PLAN: Record<string, (s: UnsungService) => Promise<unknown>> = {
  'Who are the go-to helpers here this quarter?': (s) => actions.goToHelpers(s, { window: 'quarter' }),
  "Who's the go-to person for refund or webhook problems?": (s) => actions.goToHelpers(s, { topic: 'refund webhook' }),
  'Who helped with sandbox keys, and how?': (s) => actions.goToHelpers(s, { topic: 'sandbox keys' }),
};

async function sampleSite(): Promise<UnsungService> {
  const repo = new MemoryRepo();
  const s = new UnsungService({ repo, checker: allowAll, viewer: { accountId: 'judge-admin', isAdmin: true }, writer, now });
  await s.loadSample();
  return s;
}

/** A judge's site after "Seed demo project": the admin is the only real user and is in none of the help. */
async function seededSite(): Promise<UnsungService> {
  const jira = new FakeJira({ canCreateProject: true, startAt: Date.parse('2026-12-08T02:00:00Z') });
  await runSeed(jira, newSeedState(), { budgetMs: 60_000 });
  const people: Person[] = [];
  const timelines = [...jira.issues.keys()].map((k) => {
    const { issue, comments } = jira.toJiraIssue(k);
    const n = normalizeJiraIssue(issue, { siteUrl: 'https://judge.atlassian.net', statusCategories: { 'to do': 'new', 'in progress': 'indeterminate', done: 'done' }, comments });
    people.push(...n.people);
    return n.timeline;
  });
  const events = detectAll(timelines, buildContext({ people, teams: DEMO_TEAMS, optedOut: [] }));
  const repo = new MemoryRepo();
  await repo.upsertPeople(people);
  await repo.setTeams(DEMO_TEAMS, 'demo');
  for (const e of events) await repo.replaceEventsForSource('jira', e.sourceId, events.filter((x) => x.sourceId === e.sourceId), false);
  return new UnsungService({ repo, checker: allowAll, viewer: { accountId: '557058:admin-1', isAdmin: true }, writer, now });
}

const receipts = (r: unknown): actions.Brief[] => ((r as { helpers?: { examples: actions.Brief[] }[] }).helpers ?? []).flatMap((h) => h.examples);

describe('Rovo conversation starters', () => {
  it('every starter has a planned action, and the agent prompt routes it', () => {
    expect(Object.keys(PLAN).sort()).toEqual([...starters].sort());
    expect(fs.readFileSync(path.join(root, 'prompts/agent.md'), 'utf8')).toMatch(/with no topic/);
  });

  for (const [name, site] of [
    ['labelled sample data', sampleSite],
    ['the seeded demo project (live data, admin not involved)', seededSite],
  ] as const) {
    it(`each starter returns at least one linked receipt on ${name}`, async () => {
      const s = await site();
      for (const q of starters) {
        const got = receipts(await PLAN[q](s));
        expect(got.length, q).toBeGreaterThan(0);
        for (const b of got) expect(b.link, q).toMatch(/^https:\/\//);
      }
    });
  }

  it('starters never assume a project key or a person the site may not have', () => {
    for (const q of starters) {
      expect(q).not.toMatch(/\b[A-Z]{2,10}\b(?!-)/); // no PAY, UNSUNG…
      expect(q).not.toMatch(/\b(me|my|I)\b/); // the admin is in none of the seeded help
    }
  });
});
