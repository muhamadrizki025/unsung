import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRepo, combineScan } from '../src/core/repo';

const pushed: { body: { kind: string } }[] = [];
vi.mock('@forge/events', () => ({
  Queue: class {
    push = async (j: unknown) => void pushed.push(...((Array.isArray(j) ? j : [j]) as never[]));
  },
}));
const tick = () => new Promise((r) => setTimeout(r, 1));
vi.mock('../src/services/atlassian', () => ({
  detectProducts: async () => ({ confluence: true }),
  searchIssueKeys: async () => (await tick(), { keys: ['A-1', 'A-2', 'A-3'], nextPageToken: undefined }),
  fetchIssueTimeline: async () => {
    await tick();
    throw new Error('not needed here');
  },
  listRecentPages: async (cursor?: string) => {
    await tick();
    const page = (id: string) => ({ id, version: { createdAt: new Date().toISOString() } });
    return cursor ? { pages: [page('3')], cursor: undefined } : { pages: [page('1'), page('2')], cursor: 'next' };
  },
  fetchPageTimeline: async () => {
    await tick();
    throw new Error('not needed here');
  },
  fetchUsers: async () => [],
}));

import { handleJob, markJobFailed, startBackfill } from '../src/services/ingest';

/** A repo whose KVS reads and writes yield, like real KVS calls, so concurrent jobs interleave. */
class SlowRepo extends MemoryRepo {
  override async getScanParts() {
    await tick();
    return super.getScanParts();
  }
  override async setScanPart(part: never, v: never) {
    await tick();
    return super.setScanPart(part, v);
  }
}

let repo: SlowRepo;
beforeEach(() => {
  pushed.length = 0;
  repo = new SlowRepo();
});

describe('scan status with two concurrent streams', () => {
  it('keeps both streams’ counts when Jira and Confluence jobs run at the same time', async () => {
    await startBackfill(repo);
    expect(pushed.map((p) => p.body.kind)).toEqual(['jira-page', 'conf-page']);
    await Promise.all([handleJob(repo, { kind: 'jira-page' }), handleJob(repo, { kind: 'conf-page' })]);
    const s = await repo.getScanStatus();
    expect(s).toMatchObject({ state: 'running', issuesScanned: 3, pagesScanned: 2 });
  });

  it('says done only after both streams finish, whichever ends first', async () => {
    await startBackfill(repo);
    await Promise.all([handleJob(repo, { kind: 'jira-page' }), handleJob(repo, { kind: 'conf-page' })]);
    await handleJob(repo, { kind: 'teams', endOfScan: true }); // Jira finished…
    expect((await repo.getScanStatus()).state).toBe('running'); // …but Confluence is still paging
    await handleJob(repo, { kind: 'conf-page', cursor: 'next' });
    const s = await repo.getScanStatus();
    expect(s).toMatchObject({ state: 'done', issuesScanned: 3, pagesScanned: 3 });
    expect(s.finishedAt).toBeTruthy();
  });

  it('the nightly team job never touches scan status', async () => {
    await startBackfill(repo);
    await handleJob(repo, { kind: 'teams' });
    expect((await repo.getScanParts()).jira?.state).toBe('running');
  });

  it('a failing live issue job does not mark the scan as failed; a failing stream does, with its message', async () => {
    await startBackfill(repo);
    await markJobFailed(repo, { kind: 'jira-issue', key: 'A-9' }, new Error('boom'));
    expect((await repo.getScanStatus()).state).toBe('running');
    await markJobFailed(repo, { kind: 'conf-page' }, new Error('Confluence 500'));
    expect(await repo.getScanStatus()).toMatchObject({ state: 'error', message: expect.stringContaining('Confluence 500') });
  });

  it('combineScan is idle before any run, and a Jira-only run is done when Jira is', () => {
    expect(combineScan({}).state).toBe('idle');
    expect(combineScan({ run: { startedAt: 'x', streams: ['jira'] }, jira: { state: 'done', scanned: 5, events: 2, finishedAt: 'y' } })).toMatchObject({ state: 'done', issuesScanned: 5, eventsFound: 2, finishedAt: 'y' });
  });
});
