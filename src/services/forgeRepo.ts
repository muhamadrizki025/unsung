/** Repo on Forge SQL (events, people, teams, tickets, thanks) + Forge KVS (settings, scan status). */
import { sql, migrationRunner } from '@forge/sql';
import { kvs } from '@forge/kvs';
import { DEMO_ID_PREFIX, type HelpEvent, type Person } from '../engine';
import type { TicketClose } from '../engine/aggregate';
import { StorageError, combineScan, type EventQuery, type Repo, type ScanParts, type ScanRun, type ScanStatus, type ScanStream, type ScanStreamStatus, type TeamSource, type ThanksRecord } from '../core/repo';
import { DEFAULT_SETTINGS, sanitizeSettings, type AppSettings } from '../core/settings';

const MIGRATIONS: [string, string][] = [
  [
    'v001_help_event',
    `CREATE TABLE IF NOT EXISTS help_event (
      id VARCHAR(255) PRIMARY KEY,
      kind VARCHAR(16) NOT NULL,
      helper_id VARCHAR(128) NOT NULL,
      helped_id VARCHAR(128) NOT NULL,
      source_type VARCHAR(16) NOT NULL,
      source_id VARCHAR(64) NOT NULL,
      source_key VARCHAR(64) NOT NULL,
      container VARCHAR(64) NOT NULL,
      occurred_at VARCHAR(30) NOT NULL,
      confidence DECIMAL(4,2) NOT NULL,
      status VARCHAR(16) NOT NULL DEFAULT 'active',
      sample TINYINT NOT NULL DEFAULT 0,
      payload JSON NOT NULL,
      INDEX idx_helper (helper_id, occurred_at),
      INDEX idx_helped (helped_id, occurred_at),
      INDEX idx_source (source_type, source_id),
      INDEX idx_key (source_key),
      INDEX idx_time (sample, occurred_at)
    )`,
  ],
  [
    'v002_person',
    `CREATE TABLE IF NOT EXISTS person (
      account_id VARCHAR(128) PRIMARY KEY,
      display_name VARCHAR(255) NOT NULL,
      account_type VARCHAR(32),
      first_seen_at VARCHAR(30),
      avatar_url VARCHAR(512),
      team VARCHAR(255),
      opted_out TINYINT NOT NULL DEFAULT 0
    )`,
  ],
  [
    'v003_ticket_close',
    `CREATE TABLE IF NOT EXISTS ticket_close (
      issue_key VARCHAR(64) NOT NULL,
      sample TINYINT NOT NULL DEFAULT 0,
      account_id VARCHAR(128) NOT NULL,
      resolved_at VARCHAR(30) NOT NULL,
      PRIMARY KEY (issue_key, sample),
      INDEX idx_resolved (sample, resolved_at)
    )`,
  ],
  [
    'v004_thanks',
    `CREATE TABLE IF NOT EXISTS thanks (
      id BIGINT AUTO_RANDOM PRIMARY KEY,
      source_key VARCHAR(64) NOT NULL,
      helper_id VARCHAR(128) NOT NULL,
      thanker_id VARCHAR(128) NOT NULL,
      created_at VARCHAR(30) NOT NULL,
      comment_url VARCHAR(512),
      INDEX idx_source (source_key)
    )`,
  ],
  // Where each team came from, so the Jira-project fallback never overwrites Atlassian Teams.
  ['v005_person_team_source', 'ALTER TABLE person ADD COLUMN team_source VARCHAR(16)'],
  // Existing rows: "<KEY> project" names were the fallback; anything else is kept as set.
  ['v006_person_team_source_backfill', "UPDATE person SET team_source = IF(team LIKE '% project', 'projects', 'graph') WHERE team IS NOT NULL AND team_source IS NULL"],
];

let migrated: Promise<void> | undefined;
/**
 * Runs the schema migrations once per warm function instance. A failure (Forge SQL still being
 * provisioned on a fresh install, a transient outage) is surfaced as a StorageError and the next
 * call retries; the dispatcher turns it into a friendly message or a read-only sample preview.
 */
export async function ensureSchema(): Promise<void> {
  if (!migrated) {
    migrated = (async () => {
      let runner = migrationRunner;
      for (const [name, stmt] of MIGRATIONS) runner = runner.enqueue(name, stmt);
      await runner.run();
    })();
    migrated.catch(() => (migrated = undefined));
  }
  try {
    await migrated;
  } catch (e) {
    console.error('unsung: schema migration failed', e);
    throw new StorageError('Unsung’s database is still being set up on this site.', e);
  }
}

async function q<T>(query: string, ...params: unknown[]): Promise<T[]> {
  await ensureSchema();
  try {
    const res = await sql.prepare<T>(query).bindParams(...params).execute();
    return (res.rows as T[]) ?? [];
  } catch (e) {
    console.error('unsung: SQL failed', query.slice(0, 80), e);
    throw new StorageError('Unsung couldn’t reach its database.', e);
  }
}

async function kv<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    console.error('unsung: KVS failed', e);
    throw new StorageError('Unsung couldn’t reach its settings storage.', e);
  }
}

type EventRow = { payload: string | HelpEvent; status: string; sample: number };
const parseEvent = (r: EventRow): HelpEvent => {
  const e = (typeof r.payload === 'string' ? JSON.parse(r.payload) : r.payload) as HelpEvent;
  return { ...e, status: r.status as HelpEvent['status'], sample: !!r.sample };
};

const SETTINGS_KEY = 'settings:v1';
const SCAN_KEYS = { run: 'scan:run', jira: 'scan:jira', conf: 'scan:conf' } as const;

export class ForgeRepo implements Repo {
  async listEvents(eq: EventQuery): Promise<HelpEvent[]> {
    const where = ['sample = ?'];
    const params: unknown[] = [eq.sample ? 1 : 0];
    if (eq.from) (where.push('occurred_at >= ?'), params.push(eq.from));
    if (eq.to) (where.push('occurred_at <= ?'), params.push(eq.to));
    if (eq.sourceKey) (where.push('source_key = ?'), params.push(eq.sourceKey));
    if (eq.accountId) (where.push('(helper_id = ? OR helped_id = ?)'), params.push(eq.accountId, eq.accountId));
    const rows = await q<EventRow>(`SELECT payload, status, sample FROM help_event WHERE ${where.join(' AND ')} ORDER BY occurred_at LIMIT 5000`, ...params);
    return rows.map(parseEvent);
  }
  async getEvent(id: string): Promise<HelpEvent | undefined> {
    const [r] = await q<EventRow>('SELECT payload, status, sample FROM help_event WHERE id = ?', id);
    return r ? parseEvent(r) : undefined;
  }
  async replaceEventsForSource(sourceType: 'jira' | 'confluence', sourceId: string, events: HelpEvent[], sample: boolean): Promise<void> {
    const s = sample ? 1 : 0;
    const keepNotHelp = new Set(
      (await q<{ id: string }>("SELECT id FROM help_event WHERE source_type = ? AND source_id = ? AND sample = ? AND status = 'not-help'", sourceType, sourceId, s)).map((r) => r.id),
    );
    await q('DELETE FROM help_event WHERE source_type = ? AND source_id = ? AND sample = ?', sourceType, sourceId, s);
    for (const e of events) {
      const status = keepNotHelp.has(e.id) ? 'not-help' : 'active';
      await q(
        `INSERT INTO help_event (id, kind, helper_id, helped_id, source_type, source_id, source_key, container, occurred_at, confidence, status, sample, payload)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE payload = VALUES(payload), confidence = VALUES(confidence), occurred_at = VALUES(occurred_at)`,
        e.id, e.kind, e.helperId, e.helpedId, e.sourceType, e.sourceId, e.sourceKey, e.container, e.occurredAt, e.confidence, status, s, JSON.stringify({ ...e, sample }),
      );
    }
  }
  async setEventStatus(id: string, status: 'active' | 'not-help'): Promise<void> {
    await q('UPDATE help_event SET status = ? WHERE id = ?', status, id);
  }
  async clearSample(): Promise<void> {
    await q('DELETE FROM help_event WHERE sample = 1');
    await q('DELETE FROM ticket_close WHERE sample = 1');
  }
  async listPeople(): Promise<Person[]> {
    const rows = await q<{ account_id: string; display_name: string; account_type: string | null; first_seen_at: string | null; avatar_url: string | null }>(
      'SELECT account_id, display_name, account_type, first_seen_at, avatar_url FROM person',
    );
    return rows.map((r) => ({ accountId: r.account_id, displayName: r.display_name, accountType: r.account_type ?? undefined, firstSeenAt: r.first_seen_at ?? undefined, avatarUrl: r.avatar_url ?? undefined }));
  }
  async upsertPeople(people: Person[]): Promise<void> {
    for (const p of people) {
      await q(
        `INSERT INTO person (account_id, display_name, account_type, first_seen_at, avatar_url) VALUES (?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           display_name = IF(VALUES(display_name) = 'Unknown', display_name, VALUES(display_name)),
           account_type = COALESCE(VALUES(account_type), account_type),
           first_seen_at = IF(first_seen_at IS NULL OR (VALUES(first_seen_at) IS NOT NULL AND VALUES(first_seen_at) < first_seen_at), VALUES(first_seen_at), first_seen_at),
           avatar_url = COALESCE(VALUES(avatar_url), avatar_url)`,
        p.accountId, p.displayName, p.accountType ?? null, p.firstSeenAt ?? null, p.avatarUrl ?? null,
      );
    }
  }
  async getTeams(): Promise<Record<string, string>> {
    const rows = await q<{ account_id: string; team: string }>('SELECT account_id, team FROM person WHERE team IS NOT NULL');
    return Object.fromEntries(rows.map((r) => [r.account_id, r.team]));
  }
  async setTeams(teams: Record<string, string>, source: TeamSource = 'projects'): Promise<void> {
    for (const [id, team] of Object.entries(teams)) {
      if (source === 'projects') {
        // Fallback: fill only people with no team, or whose team was itself the fallback.
        // (team is assigned before team_source, so both IFs read the row's original team_source.)
        await q(
          `INSERT INTO person (account_id, display_name, team, team_source) VALUES (?, 'Unknown', ?, 'projects')
           ON DUPLICATE KEY UPDATE
             team = IF(team_source IS NULL OR team_source = 'projects', VALUES(team), team),
             team_source = IF(team_source IS NULL OR team_source = 'projects', 'projects', team_source)`,
          id, team,
        );
      } else {
        await q(
          "INSERT INTO person (account_id, display_name, team, team_source) VALUES (?, 'Unknown', ?, ?) ON DUPLICATE KEY UPDATE team = VALUES(team), team_source = VALUES(team_source)",
          id, team, source,
        );
      }
    }
  }
  async getTeamSources(): Promise<Record<string, TeamSource>> {
    const rows = await q<{ account_id: string; team_source: string | null }>('SELECT account_id, team_source FROM person WHERE team IS NOT NULL');
    return Object.fromEntries(rows.map((r) => [r.account_id, (r.team_source ?? 'projects') as TeamSource]));
  }
  async listTickets(tq: { sample: boolean; from?: string; to?: string }): Promise<TicketClose[]> {
    const rows = await q<{ issue_key: string; account_id: string; resolved_at: string }>(
      'SELECT issue_key, account_id, resolved_at FROM ticket_close WHERE sample = ? AND resolved_at >= ? AND resolved_at <= ?',
      tq.sample ? 1 : 0, tq.from ?? '0000', tq.to ?? '9999',
    );
    return rows.map((r) => ({ issueKey: r.issue_key, accountId: r.account_id, resolvedAt: r.resolved_at }));
  }
  async upsertTickets(tickets: TicketClose[], sample: boolean): Promise<void> {
    for (const t of tickets) {
      await q(
        'INSERT INTO ticket_close (issue_key, sample, account_id, resolved_at) VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE account_id = VALUES(account_id), resolved_at = VALUES(resolved_at)',
        t.issueKey, sample ? 1 : 0, t.accountId, t.resolvedAt,
      );
    }
  }
  async getOptOuts(): Promise<Set<string>> {
    return new Set((await q<{ account_id: string }>('SELECT account_id FROM person WHERE opted_out = 1')).map((r) => r.account_id));
  }
  async setOptOut(accountId: string, optedOut: boolean): Promise<void> {
    await q("INSERT INTO person (account_id, display_name, opted_out) VALUES (?, 'Unknown', ?) ON DUPLICATE KEY UPDATE opted_out = VALUES(opted_out)", accountId, optedOut ? 1 : 0);
  }
  async recordThanks(r: ThanksRecord): Promise<void> {
    await q('INSERT INTO thanks (source_key, helper_id, thanker_id, created_at, comment_url) VALUES (?, ?, ?, ?, ?)', r.sourceKey, r.helperId, r.thankerId, r.createdAt, r.commentUrl ?? null);
  }
  async listThanks(sourceKey: string): Promise<ThanksRecord[]> {
    const rows = await q<{ source_key: string; helper_id: string; thanker_id: string; created_at: string; comment_url: string | null }>(
      'SELECT source_key, helper_id, thanker_id, created_at, comment_url FROM thanks WHERE source_key = ?',
      sourceKey,
    );
    return rows.map((r) => ({ sourceKey: r.source_key, helperId: r.helper_id, thankerId: r.thanker_id, createdAt: r.created_at, commentUrl: r.comment_url ?? undefined }));
  }
  async getSettings(): Promise<AppSettings> {
    const s = await kv(() => kvs.get<Partial<AppSettings>>(SETTINGS_KEY));
    return s ? sanitizeSettings(s, DEFAULT_SETTINGS) : structuredClone(DEFAULT_SETTINGS);
  }
  async saveSettings(s: AppSettings): Promise<void> {
    await kv(() => kvs.set(SETTINGS_KEY, s));
  }
  async getScanStatus(): Promise<ScanStatus> {
    return combineScan(await this.getScanParts());
  }
  async getScanParts(): Promise<ScanParts> {
    const [run, jira, conf] = await Promise.all([
      kv(() => kvs.get<ScanRun>(SCAN_KEYS.run)),
      kv(() => kvs.get<ScanStreamStatus>(SCAN_KEYS.jira)),
      kv(() => kvs.get<ScanStreamStatus>(SCAN_KEYS.conf)),
    ]);
    return { ...(run ? { run } : {}), ...(jira ? { jira } : {}), ...(conf ? { conf } : {}) };
  }
  async setScanPart(part: 'run' | ScanStream, v: ScanRun | ScanStreamStatus): Promise<void> {
    if (part === 'run') await Promise.all([kv(() => kvs.delete(SCAN_KEYS.jira)), kv(() => kvs.delete(SCAN_KEYS.conf))]);
    await kv(() => kvs.set(SCAN_KEYS[part], v as never));
  }
  async getKv<T>(key: string): Promise<T | undefined> {
    return ((await kv(() => kvs.get<T>(`app:${key}`))) ?? undefined) as T | undefined;
  }
  async setKv(key: string, value: unknown): Promise<void> {
    if (value === undefined || value === null) await kv(() => kvs.delete(`app:${key}`));
    else await kv(() => kvs.set(`app:${key}`, value as never));
  }
  async deleteDemoData(): Promise<{ events: number }> {
    const like = `${DEMO_ID_PREFIX}%`;
    const [{ n } = { n: 0 }] = await q<{ n: number }>('SELECT COUNT(*) AS n FROM help_event WHERE sample = 0 AND (helper_id LIKE ? OR helped_id LIKE ?)', like, like);
    await q('DELETE FROM help_event WHERE sample = 0 AND (helper_id LIKE ? OR helped_id LIKE ?)', like, like);
    await q('DELETE FROM ticket_close WHERE sample = 0 AND account_id LIKE ?', like);
    await q('DELETE FROM person WHERE account_id LIKE ?', like);
    return { events: Number(n) || 0 };
  }
  async countEvents(sample: boolean): Promise<number> {
    const [{ n } = { n: 0 }] = await q<{ n: number }>("SELECT COUNT(*) AS n FROM help_event WHERE sample = ? AND status <> 'not-help'", sample ? 1 : 0);
    return Number(n) || 0;
  }
}
