import { describe, expect, it, vi } from 'vitest';
import { MemoryRepo, TEAMS_KV, type TeamRefresh } from '../src/core/repo';
import type { HelpEvent } from '../src/engine';
import { scanSample } from '../src/sample/load';
import { GRAPH_REFRESH_TTL_MS, graphRefreshDue, handleJob, refreshPeopleAndTeams } from '../src/services/ingest';
import { teamNamesFromGraph } from '../src/services/atlassian';

const pushed: unknown[] = [];
vi.mock('@forge/events', () => ({ Queue: class { push = async (j: unknown) => void pushed.push(j); } }));
vi.mock('../src/services/atlassian', async (orig) => ({
  ...(await orig<typeof import('../src/services/atlassian')>()),
  fetchUsers: async (ids: string[]) => ids.map((accountId) => ({ accountId, displayName: `User ${accountId}` })),
  detectProducts: async () => ({ confluence: false }),
}));


const template = scanSample(new Date('2026-12-10T09:00:00Z')).events.find((e) => e.sourceType === 'jira')!;
const ev = (id: string, helper: string, helped: string, container: string): HelpEvent => ({
  ...template,
  id,
  helperId: helper,
  helpedId: helped,
  container,
  sourceId: id,
  sourceKey: `${container}-${id}`,
  sample: false,
  status: 'active',
});

async function liveRepo(): Promise<MemoryRepo> {
  const repo = new MemoryRepo();
  await repo.upsertPeople(['ana', 'ben', 'cid', 'dee'].map((accountId) => ({ accountId, displayName: accountId.toUpperCase() })));
  const events = [ev('1', 'ana', 'ben', 'PAY'), ev('2', 'ben', 'cid', 'OPS'), ev('3', 'cid', 'ana', 'PAY'), ev('4', 'ana', 'dee', 'OPS')];
  for (const e of events) await repo.replaceEventsForSource('jira', e.sourceId, [e], false);
  return repo;
}

describe('team sources', () => {
  it('the project fallback never replaces a graph, demo or sample team', async () => {
    const repo = new MemoryRepo();
    await repo.setTeams({ a: 'Payments squad', b: 'Ledger' }, 'graph');
    await repo.setTeams({ c: 'Payments' }, 'sample');
    await repo.setTeams({ a: 'PAY project', b: 'OPS project', c: 'PAY project', d: 'OPS project' }, 'projects');
    expect(await repo.getTeams()).toEqual({ a: 'Payments squad', b: 'Ledger', c: 'Payments', d: 'OPS project' });
    await repo.setTeams({ d: 'Platform' }, 'graph');
    expect((await repo.getTeams()).d).toBe('Platform');
    expect(await repo.getTeamSources()).toEqual({ a: 'graph', b: 'graph', c: 'sample', d: 'graph' });
  });
});

describe('refreshPeopleAndTeams', () => {
  const graph = vi.fn(async (ids: string[]) => ({ teams: Object.fromEntries(ids.filter((i) => i === 'ben' || i === 'cid').map((i) => [i, i === 'ben' ? 'Payments squad' : 'Platform'])) }));

  it('uses Atlassian Teams first and falls back to the Jira project only for the rest', async () => {
    const repo = await liveRepo();
    const r = await refreshPeopleAndTeams(repo, { graph });
    expect(graph).toHaveBeenCalledWith(['ana', 'ben', 'cid', 'dee']);
    expect(await repo.getTeams()).toEqual({ ben: 'Payments squad', cid: 'Platform', ana: 'PAY project', dee: 'OPS project' });
    expect(r).toMatchObject({ source: 'teamwork-graph', fromGraph: 2, fromProjects: 2, teams: 4, graphAttempted: true });
  });

  it('graph teams survive the nightly job and every later scan (regression: they were overwritten by "<KEY> project")', async () => {
    const repo = await liveRepo();
    await refreshPeopleAndTeams(repo, { graph });
    await handleJob(repo, { kind: 'teams' }); // nightly() and the end of every scan enqueue exactly this
    await refreshPeopleAndTeams(repo); // a background refresh has no user, so no graph
    const teams = await repo.getTeams();
    expect(teams.ben).toBe('Payments squad');
    expect(teams.cid).toBe('Platform');
    expect(teams.ana).toBe('PAY project');
    const last = await repo.getKv<TeamRefresh>(TEAMS_KV);
    expect(last).toMatchObject({ graphAttempted: true, fromGraph: 2 });
  });

  it('records the graph error for the admin page and still assigns fallback teams', async () => {
    const repo = await liveRepo();
    const r = await refreshPeopleAndTeams(repo, { graph: async () => ({ teams: {}, error: 'Unauthorized scope' }) });
    expect(r).toMatchObject({ source: 'projects', fromGraph: 0, fromProjects: 4, graphError: 'Unauthorized scope' });
    expect((await repo.getKv<TeamRefresh>(TEAMS_KV))?.graphError).toBe('Unauthorized scope');
  });

  it('a graph refresh is due when none has run, or the last one is older than 12 h', async () => {
    const repo = await liveRepo();
    expect(await graphRefreshDue(repo)).toBe(true);
    await refreshPeopleAndTeams(repo);
    expect(await graphRefreshDue(repo)).toBe(true); // background-only so far
    await refreshPeopleAndTeams(repo, { graph });
    expect(await graphRefreshDue(repo)).toBe(false);
    expect(await graphRefreshDue(repo, Date.now() + GRAPH_REFRESH_TTL_MS + 1000)).toBe(true);
  });
});

describe('teamNamesFromGraph', () => {
  it('reads the curated atlassianUserInTeams shape', () => {
    const body = { data: { atlassianUserInTeams: { edges: [{ node: { displayName: 'Payments squad' } }, { node: { displayName: 'Guild: API' } }, { node: {} }] } } };
    expect(teamNamesFromGraph(body)).toEqual(['Guild: API', 'Payments squad']);
  });
  it('reads the persisted customQuery shape', () => {
    const body = { data: { customQuery: { edges: [{ node: { columns: [{ key: 'teams', value: { nodes: [{ data: { displayName: 'Ledger' } }] } }] } }] } } };
    expect(teamNamesFromGraph(body)).toEqual(['Ledger']);
  });
});

describe('UnsungService.teamStatus (admin page)', () => {
  it('counts live people by team source, ignoring the sample cast, and is admin-only', async () => {
    const { UnsungService } = await import('../src/core/service');
    const repo = await liveRepo();
    const mk = (isAdmin: boolean) =>
      new UnsungService({ repo, checker: { visibleSources: async (_t, ids) => new Set(ids) }, viewer: { accountId: 'admin', isAdmin }, writer: {} as never, products: async () => ({ confluence: false }) });
    await mk(true).loadSample();
    await refreshPeopleAndTeams(repo, { graph: async () => ({ teams: { ben: 'Payments squad' } }) });
    expect(await mk(true).teamStatus()).toMatchObject({ fromGraph: 1, fromProjects: 3, method: 'curated', last: { graphAttempted: true } });
    await expect(mk(false).teamStatus()).rejects.toThrow(/admins/);
  });
});
