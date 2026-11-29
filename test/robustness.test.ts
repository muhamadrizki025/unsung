import { describe, expect, it, vi } from 'vitest';
import { MemoryRepo, StorageError } from '../src/core/repo';
import { UnsungService, SEED_KEY, type ServiceDeps, type Writer } from '../src/core/service';
import { HANDLERS, READ_ONLY, STORAGE_MESSAGE, dispatch, samplePreviewService } from '../src/core/dispatch';
import { allowAll, demoId, normalizeJiraIssue, type HelpEvent } from '../src/engine';
import { FakeJira } from './fakeJira';
import { describeSeed } from '../src/core/demoSeed';

const now = () => new Date('2026-12-10T09:00:00Z');
const writer: Writer = {
  postIssueComment: vi.fn(async (k: string) => ({ id: 'c1', url: `https://x/browse/${k}` })),
  createConfluenceDraft: vi.fn(async () => ({ id: 'p1', url: 'https://x/wiki/p1' })),
};
function svc(repo: MemoryRepo, extra: Partial<ServiceDeps> = {}, viewer = { accountId: 'u-admin', isAdmin: true }) {
  return new UnsungService({ repo, checker: allowAll, viewer, writer, now, ...extra });
}

/** A repo whose storage is down, like Forge SQL before its first migration succeeds. */
const broken = () =>
  new Proxy(new MemoryRepo(), {
    get(target, prop, recv) {
      const v = Reflect.get(target, prop, recv);
      return typeof v === 'function' ? () => Promise.reject(new StorageError('SQL down')) : v;
    },
  }) as MemoryRepo;

describe('Jira-only sites and thin data', () => {
  it('bootstraps on an empty Jira-only site with clear flags and no errors', async () => {
    const b = await svc(new MemoryRepo(), { products: async () => ({ confluence: false }) }).bootstrap();
    expect(b).toMatchObject({ hasData: false, products: { confluence: false }, onboarded: false, storage: 'ok', liveEvents: 0, lowData: false, canLoadSample: true, canSeed: false });
  });

  it('treats a failing product probe as Jira-only instead of failing', async () => {
    const b = await svc(new MemoryRepo(), { products: async () => Promise.reject(new Error('boom')) }).bootstrap();
    expect(b.products.confluence).toBe(false);
  });

  it('refuses to save a self-review page without Confluence, with a copy-instead message', async () => {
    const repo = new MemoryRepo();
    await svc(repo).loadSample();
    await svc(repo).clearSample();
    await expect(svc(repo, { products: async () => ({ confluence: false }) }).saveSelfReview('quarter')).rejects.toThrow(/Copy the markdown/);
  });

  it('flags low data when only a few live events exist', async () => {
    const repo = new MemoryRepo();
    const e = { id: 'e1', kind: 'answer', tags: [], helperId: 'a', helpedId: 'b', sourceType: 'jira', sourceId: '1', sourceKey: 'X-1', sourceTitle: 't', container: 'X', url: 'u', occurredAt: '2026-12-09T00:00:00Z', confidence: 0.9, receipt: { headline: 'h', quotes: [], facts: [] } } as HelpEvent;
    await repo.replaceEventsForSource('jira', '1', [e, { ...e, id: 'e2' }], false);
    const b = await svc(repo, {}, { accountId: 'u-x', isAdmin: false }).bootstrap();
    expect(b).toMatchObject({ hasData: true, liveEvents: 2, lowData: true, canLoadSample: false });
  });

  it('remembers the first-run welcome per person', async () => {
    const repo = new MemoryRepo();
    await svc(repo).dismissWelcome();
    expect((await svc(repo).bootstrap()).onboarded).toBe(true);
    expect((await svc(repo, {}, { accountId: 'u-other', isAdmin: false }).bootstrap()).onboarded).toBe(false);
  });
});

describe('dispatcher', () => {
  const ok = (repo: MemoryRepo) => async () => svc(repo);
  it('maps user errors, unknown actions and internal errors to plain envelopes', async () => {
    const repo = new MemoryRepo();
    expect(await dispatch('getSettings', {}, {}, { service: async () => svc(repo, {}, { accountId: 'u', isAdmin: false }) })).toMatchObject({ ok: false, code: 'forbidden' });
    expect(await dispatch('nope', {}, {}, { service: ok(repo) })).toMatchObject({ ok: false, code: 'bad-request' });
    const log = vi.fn();
    const r = await dispatch('overview', {}, {}, { service: async () => Promise.reject(new TypeError('x is undefined')), log });
    expect(r).toMatchObject({ ok: false, code: 'internal' });
    expect(JSON.stringify(r)).not.toContain('x is undefined');
    expect(log).toHaveBeenCalled();
  });

  it('serves a read-only, clearly flagged sample preview when storage is down', async () => {
    const service = async () => svc(broken());
    const fallback = async () => samplePreviewService({ accountId: 'u-admin', isAdmin: true });
    const b = await dispatch('bootstrap', {}, {}, { service, fallback });
    expect(b).toMatchObject({ ok: true, degraded: true, data: { storage: 'degraded', sampleMode: true, canSeed: false, canLoadSample: false } });
    const o = await dispatch('overview', { window: 'sprint' }, {}, { service, fallback });
    expect(o.ok && (o.data as { totals: { events: number } }).totals.events).toBeGreaterThan(0);
  });

  it('never serves writes from the preview: they fail with the storage message', async () => {
    const service = async () => svc(broken());
    const fallback = vi.fn(async () => samplePreviewService({ accountId: 'u', isAdmin: true }));
    for (const name of ['setOptOut', 'thank', 'saveSettings', 'loadSample', 'markNotHelp', 'dismissWelcome']) {
      expect(READ_ONLY.has(name)).toBe(false);
      expect(await dispatch(name, {}, {}, { service, fallback })).toEqual({ ok: false, error: STORAGE_MESSAGE, code: 'storage' });
    }
    expect(fallback).not.toHaveBeenCalled();
  });

  it('exposes every UI resolver in one table', () => {
    expect(Object.keys(HANDLERS)).toEqual(expect.arrayContaining(['bootstrap', 'dismissWelcome', 'seedStatus', 'seedDemo', 'removeDemo', 'loadSample']));
  });
});

describe('seed demo through the service', () => {
  it('needs an admin, an explicit confirm and a user-scoped Jira client', async () => {
    const repo = new MemoryRepo();
    const jira = new FakeJira({ canCreateProject: true });
    await expect(svc(repo, { jiraAsUser: jira }, { accountId: 'u', isAdmin: false }).seedDemo({ confirm: true })).rejects.toMatchObject({ code: 'forbidden' });
    await expect(svc(repo, { jiraAsUser: jira }).seedDemo({})).rejects.toMatchObject({ code: 'needs-confirm' });
    await expect(svc(repo, { jiraAsUser: jira }).seedDemo({ confirm: 'yes' })).rejects.toMatchObject({ code: 'needs-confirm' });
    await expect(svc(repo).seedDemo({ confirm: true })).rejects.toMatchObject({ code: 'not-configured' });
    expect(jira.calls).toHaveLength(0);
  });

  it('seeds, leaves sample mode, assigns demo teams and queues scans of the new issues', async () => {
    const repo = new MemoryRepo();
    await svc(repo).loadSample();
    const jira = new FakeJira({ canCreateProject: true });
    const onSeeded = vi.fn(async () => undefined);
    const r = await svc(repo, { jiraAsUser: jira, onSeeded, seedBudgetMs: 60_000 }).seedDemo({ confirm: true });
    expect(r.state.status).toBe('done');
    expect(r.plan).toEqual(describeSeed());
    expect(onSeeded).toHaveBeenCalledWith(expect.arrayContaining(['UNSUNG-1', 'UNSUNG-7']));
    expect((await repo.getSettings()).sampleMode).toBe(false);
    expect(await repo.countEvents(true)).toBe(0);
    expect((await repo.getTeams())[demoId('mei')]).toBe('Customer Care');
    const b = await svc(repo, { jiraAsUser: jira }).bootstrap();
    expect(b).toMatchObject({ demoSeeded: true, canSeed: true });
    // A second press does nothing new.
    await svc(repo, { jiraAsUser: jira }).seedDemo({ confirm: true });
    expect(jira.issues.size).toBe(7);
  });

  it('reports needs-project and continues in an existing project the admin picks', async () => {
    const repo = new MemoryRepo();
    const jira = new FakeJira({ canCreateProject: false, existingProjects: ['OPS'] });
    const s = svc(repo, { jiraAsUser: jira, seedBudgetMs: 60_000 });
    const first = await s.seedDemo({ confirm: true });
    expect(first.state).toMatchObject({ status: 'error', errorCode: 'needs-project' });
    await expect(s.seedDemo({ confirm: true })).rejects.toMatchObject({ code: 'needs-project' });
    expect((await s.seedDemo({ confirm: true, projectKey: 'OPS' })).state.status).toBe('done');
  });

  it('removes the demo project and every demo event, keeping real data', async () => {
    const repo = new MemoryRepo();
    const jira = new FakeJira({ canCreateProject: true });
    const s = svc(repo, { jiraAsUser: jira, seedBudgetMs: 60_000 });
    await s.seedDemo({ confirm: true });
    // Simulate the queued scans landing.
    for (const key of jira.issues.keys()) {
      const { issue, comments } = jira.toJiraIssue(key);
      const t = normalizeJiraIssue(issue, { siteUrl: 'https://j', comments }).timeline;
      await repo.upsertPeople([]);
      await repo.replaceEventsForSource('jira', t.id, [{ id: `x-${key}`, kind: 'answer', tags: [], helperId: demoId('ana'), helpedId: demoId('mei'), sourceType: 'jira', sourceId: t.id, sourceKey: key, sourceTitle: '', container: 'UNSUNG', url: '', occurredAt: '2026-12-09T00:00:00Z', confidence: 1, receipt: { headline: '', quotes: [], facts: [] } }], false);
    }
    await repo.replaceEventsForSource('jira', 'real', [{ id: 'real-1', kind: 'answer', tags: [], helperId: 'u-a', helpedId: 'u-b', sourceType: 'jira', sourceId: 'real', sourceKey: 'OPS-1', sourceTitle: '', container: 'OPS', url: '', occurredAt: '2026-12-09T00:00:00Z', confidence: 1, receipt: { headline: '', quotes: [], facts: [] } }], false);
    await expect(s.removeDemo({})).rejects.toMatchObject({ code: 'needs-confirm' });
    const r = await s.removeDemo({ confirm: true });
    expect(r).toMatchObject({ removed: 'project', failed: [], events: 7 });
    expect(await repo.countEvents(false)).toBe(1);
    expect(await repo.getKv(SEED_KEY)).toBeUndefined();
    expect((await repo.listPeople()).some((p) => p.accountId.startsWith('unsung-demo:'))).toBe(false);
  });
});

describe('resolution fallback', () => {
  it('uses the last move into a Done status when the workflow sets no resolution date', () => {
    const issue = {
      id: '9', key: 'TM-1',
      fields: { summary: 's', created: '2026-12-01T00:00:00.000+0000', project: { key: 'TM' }, resolutiondate: null, status: { name: 'Done', statusCategory: { key: 'done' } } },
      changelog: { histories: [
        { id: '1', created: '2026-12-02T00:00:00.000+0000', items: [{ field: 'status', fromString: 'To Do', toString: 'Done' }] },
        { id: '2', created: '2026-12-03T00:00:00.000+0000', items: [{ field: 'status', fromString: 'Done', toString: 'In Progress' }] },
        { id: '3', created: '2026-12-04T00:00:00.000+0000', items: [{ field: 'status', fromString: 'In Progress', toString: 'Done' }] },
      ] },
    };
    const cats = { done: 'done', 'in progress': 'indeterminate', 'to do': 'new' };
    expect(normalizeJiraIssue(issue as never, { siteUrl: 'https://j', statusCategories: cats }).timeline.resolvedAt).toBe('2026-12-04T00:00:00.000Z');
    const open = { ...issue, fields: { ...issue.fields, status: { name: 'In Progress', statusCategory: { key: 'indeterminate' } } } };
    expect(normalizeJiraIssue(open as never, { siteUrl: 'https://j', statusCategories: cats }).timeline.resolvedAt).toBeUndefined();
  });
});

describe('demo attribution guard in the Jira normaliser', () => {
  const base = { id: '1', key: 'X-1', fields: { summary: 's', created: '2026-12-01T00:00:00.000+0000', project: { key: 'X' }, reporter: { accountId: 'real-1', displayName: 'Real Person' } } };
  const comment = (text: string) => ({ id: 'c1', author: { accountId: 'real-1', displayName: 'Real Person' }, created: '2026-12-01T01:00:00.000+0000', body: { type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] } });
  it('ignores markers on issues without the demo label', () => {
    const t = normalizeJiraIssue(base as never, { siteUrl: 'https://j', comments: [comment('[Unsung demo · Priya] hi')] }).timeline;
    expect(t.comments[0].authorId).toBe('real-1');
  });
  it('ignores names outside the demo cast and can never yield a real account id', () => {
    const issue = { ...base, fields: { ...base.fields, labels: ['unsung-demo'] } };
    const t = normalizeJiraIssue(issue as never, { siteUrl: 'https://j', comments: [comment('[Unsung demo · Mallory] hi'), comment('[Unsung demo · priya] hello')] }).timeline;
    expect(t.comments.map((c) => c.authorId)).toEqual(['real-1', demoId('priya')]);
    expect(t.comments[1].text).toBe('hello');
  });
});
