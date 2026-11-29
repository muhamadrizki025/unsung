import { describe, expect, it } from 'vitest';
import { FakeJira } from './fakeJira';
import { SEED_PLAN, describeSeed, newSeedState, removeSeed, runSeed } from '../src/core/demoSeed';
import { buildContext, demoId, detectAll, DEMO_LABEL, DEMO_TEAMS, isDemoId, normalizeJiraIssue, type HelpEvent, type Person } from '../src/engine';

const CATS = { 'to do': 'new', 'in progress': 'indeterminate', done: 'done' };

async function seed(jira: FakeJira, projectKey?: string) {
  return runSeed(jira, newSeedState(), { projectKey, budgetMs: 60_000 });
}

/** Feed every seeded issue back through the live pipeline: normaliser → detectors. */
function detect(jira: FakeJira, opts: { dropLabels?: boolean } = {}): HelpEvent[] {
  const people: Person[] = [];
  const timelines = [...jira.issues.keys()].map((k) => {
    const { issue, comments } = jira.toJiraIssue(k, opts);
    const n = normalizeJiraIssue(issue, { siteUrl: 'https://judge.atlassian.net', statusCategories: CATS, comments });
    people.push(...n.people);
    return n.timeline;
  });
  return detectAll(timelines, buildContext({ people, teams: DEMO_TEAMS, optedOut: [] }));
}

const pair = (e: HelpEvent) => `${e.kind}:${e.helperId.replace('unsung-demo:', '')}→${e.helpedId.replace('unsung-demo:', '')}`;

describe('demo seed plan', () => {
  it('describes what it will create, for the confirm dialog', () => {
    expect(describeSeed()).toEqual({ issues: 7, comments: 14, links: 2, transitions: 6, label: DEMO_LABEL });
  });
});

describe('runSeed against a fake Jira', () => {
  it('creates a labelled project, issues and comments when the admin may create projects', async () => {
    const jira = new FakeJira({ canCreateProject: true });
    const st = await seed(jira);
    expect(st.status).toBe('done');
    expect(st).toMatchObject({ projectKey: 'UNSUNG', createdProject: true, cursor: SEED_PLAN.length });
    expect(jira.issues.size).toBe(7);
    for (const i of jira.issues.values()) {
      expect(i.summary.startsWith('[Unsung demo] ')).toBe(true);
      expect(i.labels).toContain(DEMO_LABEL);
      for (const c of i.comments) expect(JSON.stringify(c.body)).toMatch(/\[Unsung demo · \p{L}+\]/u);
    }
    expect(jira.links).toHaveLength(0); // both blockers were linked, then resolved
    expect(st.warnings).toEqual([]);
  });

  it('skips a project key that already exists instead of writing into it', async () => {
    const jira = new FakeJira({ canCreateProject: true, existingProjects: ['UNSUNG'] });
    const st = await seed(jira);
    expect(st.projectKey).toBe('UNSD');
  });

  it('asks for an existing project when it may not create one, then seeds into it', async () => {
    const jira = new FakeJira({ canCreateProject: false, existingProjects: ['OPS'] });
    const failed = await seed(jira);
    expect(failed).toMatchObject({ status: 'error', errorCode: 'needs-project', cursor: 0 });
    expect(jira.issues.size).toBe(0);
    const st = await runSeed(jira, failed, { projectKey: 'ops', budgetMs: 60_000 });
    expect(st).toMatchObject({ status: 'done', projectKey: 'OPS', createdProject: false });
    expect(jira.issues.size).toBe(7);
  });

  it('rejects a project key the admin cannot open', async () => {
    const st = await runSeed(new FakeJira(), newSeedState(), { projectKey: 'NOPE' });
    expect(st).toMatchObject({ status: 'error', errorCode: 'needs-project' });
  });

  it('corrects the link direction when Jira reads the link the other way round', async () => {
    const jira = new FakeJira({ canCreateProject: true, reversedLinks: true });
    const st = await seed(jira);
    expect(st.status).toBe('done');
    expect(detect(jira).filter((e) => e.kind === 'unblock').map(pair).sort()).toEqual(['unblock:priya→ana', 'unblock:priya→tomas']);
  });

  it('resumes across calls under a time budget without duplicating anything', async () => {
    const jira = new FakeJira({ canCreateProject: true });
    let t = 0;
    let st = newSeedState();
    let calls = 0;
    while (st.status !== 'done' && calls < 50) {
      st = await runSeed(jira, st, { budgetMs: 4, clock: () => t++ });
      calls++;
    }
    expect(calls).toBeGreaterThan(3);
    expect(st.status).toBe('done');
    expect([...jira.issues.values()].reduce((n, i) => n + i.comments.length, 0)).toBe(14);
  });

  it('records a warning (not a failure) when a workflow has no Done transition', async () => {
    const st = await seed(new FakeJira({ canCreateProject: true, noDoneTransition: true }));
    expect(st.status).toBe('done');
    expect(st.warnings).toHaveLength(6);
  });

  it('removes the project it created, or only the labelled issues in a borrowed project', async () => {
    const a = new FakeJira({ canCreateProject: true });
    expect((await removeSeed(a, await seed(a))).removed).toBe('project');
    expect(a.projects.has('UNSUNG')).toBe(false);
    const b = new FakeJira({ existingProjects: ['OPS'] });
    const st = await seed(b, 'OPS');
    expect(await removeSeed(b, st)).toEqual({ removed: 'issues', failed: [] });
    expect(b.projects.has('OPS')).toBe(true);
    expect(b.issues.size).toBe(0);
  });
});

describe('seeded project through the live detection pipeline', () => {
  it('finds exactly the planted help, with demo-cast attribution, teams and the newcomer tag', async () => {
    const jira = new FakeJira({ canCreateProject: true });
    await seed(jira);
    const events = detect(jira);
    expect(events.map(pair).sort()).toEqual(['answer:jonas→tomas', 'answer:priya→mei', 'unblock:priya→ana', 'unblock:priya→tomas']);
    const byPair = Object.fromEntries(events.map((e) => [pair(e), e]));
    expect(byPair['answer:jonas→tomas'].tags.sort()).toEqual(['cross-team', 'newcomer']);
    expect(byPair['unblock:priya→tomas'].tags).toEqual(['newcomer']);
    expect(byPair['unblock:priya→ana'].tags).toEqual(['cross-team']);
    expect(byPair['answer:priya→mei'].tags).toEqual(['cross-team']);
    // Receipts quote the comment without the marker.
    expect(byPair['unblock:priya→tomas'].receipt.quotes.some((q) => q.text.startsWith('The rotated secret'))).toBe(true);
    expect(JSON.stringify(events)).not.toContain('[Unsung demo ·');
    // Nothing is credited to the real admin, and planted noise (N1) earns nothing.
    for (const e of events) expect(isDemoId(e.helperId) && isDemoId(e.helpedId)).toBe(true);
    expect(events.some((e) => e.sourceKey === jira.toJiraIssue('UNSUNG-7').issue.key)).toBe(false);
  });

  it('ends in the tickets-vs-help reveal for Priya', async () => {
    const { summarize, makeWindow } = await import('../src/engine');
    const jira = new FakeJira({ canCreateProject: true, startAt: Date.parse('2026-12-08T02:00:00Z') });
    await seed(jira);
    const events = detect(jira);
    const people = [...new Map(events.flatMap((e) => [e.helperId, e.helpedId]).map((id) => [id, { accountId: id, displayName: id }])).values()].map((p) => ({ ...p, displayName: { [demoId('priya')]: 'Priya Raman' }[p.accountId] ?? p.accountId }));
    const tickets = [...jira.issues.values()].filter((i) => i.resolutiondate).map((i) => {
      const t = normalizeJiraIssue(jira.toJiraIssue(i.key).issue, { siteUrl: 'https://j', statusCategories: CATS }).timeline;
      return { issueKey: i.key, accountId: t.assigneeId!, resolvedAt: t.resolvedAt! };
    });
    const o = summarize({ events, people, teams: DEMO_TEAMS, tickets, window: makeWindow('sprint', new Date('2026-12-09T00:00:00Z')) });
    expect(o.spotlight).toMatchObject({ accountId: demoId('priya'), ticketsClosed: 1, peopleHelped: 3, teamsReached: 3, peopleUnblocked: 2 });
  });

  it('credits nothing when the same comments sit on an unlabelled issue (markers are inert)', async () => {
    const jira = new FakeJira({ canCreateProject: true });
    await seed(jira);
    expect(detect(jira, { dropLabels: true })).toEqual([]);
  });
});
