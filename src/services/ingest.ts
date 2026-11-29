/**
 * Ingestion: backfill through the async queue (resumable, paged), live updates from product
 * event triggers, and the nightly team refresh. Every path ends in the same pure engine.
 */
import { Queue } from '@forge/events';
import { buildContext, detectAll, isDemoId, type Person, type Timeline } from '../engine';
import { TEAMS_KV, type Repo, type ScanStreamStatus, type TeamRefresh } from '../core/repo';
import { PERSONAS } from '../sample/dataset';
import { detectProducts, fetchIssueTimeline, fetchPageTimeline, fetchUsers, listRecentPages, searchIssueKeys } from './atlassian';

export const queue = new Queue({ key: 'unsung-scan' });

export type ScanJob =
  | { kind: 'jira-page'; nextPageToken?: string }
  | { kind: 'conf-page'; cursor?: string }
  | { kind: 'jira-issue'; key: string }
  | { kind: 'conf-one'; pageId: string }
  /** endOfScan: the Jira stream of a backfill finishes here. Without it (nightly), scan status is untouched. */
  | { kind: 'teams'; endOfScan?: boolean };

export async function startBackfill(repo: Repo): Promise<void> {
  const prev = await repo.getScanStatus();
  if (prev.state === 'running' && prev.startedAt && Date.now() - Date.parse(prev.startedAt) < 30 * 60_000) return;
  const { confluence } = await detectProducts();
  await repo.setScanPart('run', {
    startedAt: new Date().toISOString(),
    streams: confluence ? ['jira', 'conf'] : ['jira'],
    ...(confluence ? {} : { message: 'Confluence isn’t on this site: scanning Jira only.' }),
  });
  await repo.setScanPart('jira', { state: 'running', scanned: 0, events: 0 });
  if (confluence) await repo.setScanPart('conf', { state: 'running', scanned: 0, events: 0 });
  // Jira-only install: never enqueue Confluence work that can only fail.
  await queue.push(confluence ? [{ body: { kind: 'jira-page' } }, { body: { kind: 'conf-page' } }] : [{ body: { kind: 'jira-page' } }]);
}

async function rescan(repo: Repo, t: Timeline, people: Person[]): Promise<number> {
  const settings = await repo.getSettings();
  await repo.upsertPeople(people);
  const [known, teams, optedOut] = await Promise.all([repo.listPeople(), repo.getTeams(), repo.getOptOuts()]);
  const ctx = buildContext({ people: [...known, ...people], teams, optedOut, config: settings.engine });
  const events = detectAll([t], ctx);
  await repo.replaceEventsForSource(t.source, t.id, events, false);
  return events.length;
}

export async function scanIssue(repo: Repo, key: string): Promise<number> {
  const { timeline, people } = await fetchIssueTimeline(key);
  // timeline.assigneeId (not the raw field) so seeded demo issues credit their fictional owner.
  if (timeline.source === 'jira' && timeline.resolvedAt && timeline.assigneeId) {
    await repo.upsertTickets([{ issueKey: key, accountId: timeline.assigneeId, resolvedAt: timeline.resolvedAt! }], false);
  }
  return rescan(repo, timeline, people);
}

export async function scanPage(repo: Repo, pageId: string): Promise<number> {
  const settings = await repo.getSettings();
  const since = new Date(Date.now() - settings.lookbackDays * 86_400_000).toISOString();
  const names = Object.fromEntries((await repo.listPeople()).map((p) => [p.accountId, p.displayName]));
  const { timeline, people, spaceKey } = await fetchPageTimeline(pageId, since, names);
  if (settings.scanSpaces.length && !settings.scanSpaces.includes(spaceKey)) return 0;
  return rescan(repo, timeline, people);
}

/** Looks up Atlassian Teams for account ids (Teamwork Graph, asUser). Injected so it is testable. */
export type GraphTeams = (accountIds: string[]) => Promise<{ teams: Record<string, string>; error?: string }>;

/** How long a graph refresh stays fresh before the next UI visit triggers another one. */
export const GRAPH_REFRESH_TTL_MS = 12 * 60 * 60_000;

/**
 * Fill in display names for people only seen in Confluence, then assign teams.
 * Atlassian Teams from the Teamwork Graph always win; the Jira-project fallback
 * ("the project you're helped in most") only fills people the graph has no team for, and the
 * repo refuses to let it overwrite a graph-sourced team on later scans or nightly runs.
 */
export async function refreshPeopleAndTeams(repo: Repo, opts: { graph?: GraphTeams } = {}): Promise<TeamRefresh> {
  const people = await repo.listPeople();
  const unnamed = people.filter((p) => !p.displayName || p.displayName === 'Unknown').map((p) => p.accountId);
  if (unnamed.length) await repo.upsertPeople(await fetchUsers(unnamed));
  const sampleIds = new Set<string>(Object.values(PERSONAS).map((p) => p.id));
  const humans = (await repo.listPeople()).filter((p) => p.accountType !== 'app' && !isDemoId(p.accountId) && !sampleIds.has(p.accountId)).map((p) => p.accountId);

  let graphTeams: Record<string, string> = {};
  let graphError: string | undefined;
  if (opts.graph && humans.length) {
    const r = await opts.graph(humans).catch((e: unknown) => ({ teams: {}, error: String((e as Error).message ?? e).slice(0, 200) }));
    graphTeams = r.teams;
    graphError = r.error;
    if (Object.keys(graphTeams).length) await repo.setTeams(graphTeams, 'graph');
  }

  // Fallback for everyone else: the project where someone is helped most is their "team".
  const sources = await repo.getTeamSources();
  const events = await repo.listEvents({ sample: false });
  const counts = new Map<string, Map<string, number>>();
  for (const e of events.filter((x) => x.sourceType === 'jira' && !isDemoId(x.helpedId))) {
    if (graphTeams[e.helpedId] || (sources[e.helpedId] && sources[e.helpedId] !== 'projects')) continue;
    const m = counts.get(e.helpedId) ?? new Map<string, number>();
    m.set(e.container, (m.get(e.container) ?? 0) + 1);
    counts.set(e.helpedId, m);
  }
  const fallback: Record<string, string> = {};
  for (const [id, m] of counts) fallback[id] = `${[...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0]} project`;
  if (Object.keys(fallback).length) await repo.setTeams(fallback, 'projects');

  const [after, afterSources, prev] = await Promise.all([repo.getTeams(), repo.getTeamSources(), repo.getKv<TeamRefresh>(TEAMS_KV)]);
  const live = Object.entries(after).filter(([id]) => !isDemoId(id) && !sampleIds.has(id));
  const fromGraph = live.filter(([id]) => afterSources[id] === 'graph').length;
  const result: TeamRefresh = {
    at: new Date().toISOString(),
    source: fromGraph ? 'teamwork-graph' : 'projects',
    teams: new Set(live.map(([, t]) => t)).size,
    fromGraph,
    fromProjects: live.filter(([id]) => afterSources[id] === 'projects').length,
    graphAttempted: !!opts.graph,
    ...(graphError ? { graphError } : {}),
  };
  // A background run (no user, so no graph) keeps the last graph attempt's time and error.
  await repo.setKv(TEAMS_KV, opts.graph || !prev ? result : { ...result, at: prev.at, graphAttempted: prev.graphAttempted, ...(prev.graphError ? { graphError: prev.graphError } : {}) });
  return result;
}

/** True when nobody has refreshed teams from the graph recently (or ever). */
export async function graphRefreshDue(repo: Repo, now = Date.now()): Promise<boolean> {
  const last = await repo.getKv<TeamRefresh>(TEAMS_KV);
  return !last || !last.graphAttempted || now - Date.parse(last.at) > GRAPH_REFRESH_TTL_MS;
}

const fresh = (): ScanStreamStatus => ({ state: 'running', scanned: 0, events: 0 });
const finish = (s: ScanStreamStatus, message?: string): ScanStreamStatus => ({ ...s, state: 'done', finishedAt: new Date().toISOString(), ...(message ? { message } : {}) });

/**
 * One queue job. The Jira and Confluence streams run at the same time, so each one reads and
 * writes only its own status part (scan:jira / scan:conf); the run is "done" when both are.
 */
export async function handleJob(repo: Repo, job: ScanJob): Promise<void> {
  const settings = await repo.getSettings();
  switch (job.kind) {
    case 'jira-page': {
      const status = (await repo.getScanParts()).jira ?? fresh();
      const projects = settings.scanProjects.length ? ` AND project in (${settings.scanProjects.map((p) => `"${p.replace(/"/g, '')}"`).join(',')})` : '';
      const { keys, nextPageToken } = await searchIssueKeys(`updated >= -${settings.lookbackDays}d${projects} ORDER BY updated DESC`, job.nextPageToken);
      let found = 0;
      for (const key of keys) found += await scanIssue(repo, key).catch(() => 0);
      status.scanned += keys.length;
      status.events += found;
      await repo.setScanPart('jira', status);
      if (nextPageToken && status.scanned < 2000) await queue.push({ body: { kind: 'jira-page', nextPageToken } });
      else await queue.push({ body: { kind: 'teams', endOfScan: true } });
      return;
    }
    case 'conf-page': {
      const status = (await repo.getScanParts()).conf ?? fresh();
      if (!(await detectProducts()).confluence) return void (await repo.setScanPart('conf', finish(status)));
      const since = new Date(Date.now() - settings.lookbackDays * 86_400_000).toISOString();
      let listed: Awaited<ReturnType<typeof listRecentPages>>;
      try {
        listed = await listRecentPages(job.cursor);
      } catch (e) {
        // A Confluence problem must never fail the Jira scan: note it and finish this stream.
        return void (await repo.setScanPart('conf', finish(status, `Confluence pages skipped: ${String((e as Error).message ?? e).slice(0, 120)}`)));
      }
      const { pages, cursor } = listed;
      let found = 0;
      const recent = pages.filter((p) => (p.version?.createdAt ?? since) >= since);
      for (const p of recent) found += await scanPage(repo, p.id).catch(() => 0);
      status.scanned += recent.length;
      status.events += found;
      if (cursor && recent.length === pages.length && status.scanned < 1000) {
        await repo.setScanPart('conf', status);
        await queue.push({ body: { kind: 'conf-page', cursor } });
      } else await repo.setScanPart('conf', finish(status));
      return;
    }
    case 'jira-issue':
      await scanIssue(repo, job.key);
      return;
    case 'conf-one':
      if ((await detectProducts()).confluence) await scanPage(repo, job.pageId);
      return;
    case 'teams': {
      // Background jobs have no user, and the Teamwork Graph is asUser-only: graph refreshes run
      // from the UI (automatically on a visit, or the admin's "Refresh teams"). Here we only keep
      // names and the project fallback fresh; graph-sourced teams are never overwritten.
      await refreshPeopleAndTeams(repo).catch((e) => console.error('unsung: team refresh failed', e));
      if (job.endOfScan) {
        const jira = (await repo.getScanParts()).jira;
        if (jira) await repo.setScanPart('jira', finish(jira));
      }
      return;
    }
  }
}

/** A failed scan job marks only its own stream; live single-issue jobs never flip the scan to "error". */
export async function markJobFailed(repo: Repo, job: ScanJob, e: unknown): Promise<void> {
  const stream = job.kind === 'jira-page' || (job.kind === 'teams' && job.endOfScan) ? 'jira' : job.kind === 'conf-page' ? 'conf' : undefined;
  if (!stream) return;
  const cur = (await repo.getScanParts())[stream] ?? fresh();
  await repo.setScanPart(stream, { ...cur, state: 'error', message: String((e as Error).message ?? e).slice(0, 300) });
}
