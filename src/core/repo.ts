/**
 * Storage port. ForgeRepo (src/services/forgeRepo.ts) implements it on Forge SQL + KVS;
 * MemoryRepo implements it in memory for tests and the local dev harness.
 */
import type { AccountId, HelpEvent, Person } from '../engine';
import type { TicketClose } from '../engine/aggregate';
import { DEFAULT_SETTINGS, type AppSettings } from './settings';
import { DEMO_ID_PREFIX } from '../engine/demo';

export interface EventQuery {
  sample: boolean;
  from?: string;
  to?: string;
  sourceKey?: string;
  accountId?: AccountId; // helper OR helped
}

export interface ThanksRecord {
  sourceKey: string;
  helperId: AccountId;
  thankerId: AccountId;
  createdAt: string;
  commentUrl?: string;
}

/**
 * Where a person's team came from. Atlassian Teams from the Teamwork Graph ('graph'), the fictional
 * casts ('demo', 'sample') and anything an admin set are never replaced by the Jira-project fallback.
 */
export type TeamSource = 'graph' | 'projects' | 'demo' | 'sample';

/** Outcome of the last team refresh, kept for the admin page. */
export interface TeamRefresh {
  at: string;
  source: 'teamwork-graph' | 'projects';
  /** Distinct team names in effect after the refresh. */
  teams: number;
  fromGraph: number;
  fromProjects: number;
  graphAttempted: boolean;
  graphError?: string;
}

/** KV key for the last TeamRefresh. */
export const TEAMS_KV = 'teams:last';

export interface ScanStatus {
  state: 'idle' | 'running' | 'done' | 'error';
  startedAt?: string;
  finishedAt?: string;
  issuesScanned: number;
  pagesScanned: number;
  eventsFound: number;
  message?: string;
}

export type ScanStream = 'jira' | 'conf';
/** One background stream's progress. Each stream has its own key, so concurrent jobs never clobber each other. */
export interface ScanStreamStatus {
  state: 'running' | 'done' | 'error';
  scanned: number;
  events: number;
  finishedAt?: string;
  message?: string;
}
/** The run itself: when it started and which streams it waits for. */
export interface ScanRun {
  startedAt: string;
  streams: ScanStream[];
  message?: string;
  error?: string;
}
export interface ScanParts {
  run?: ScanRun;
  jira?: ScanStreamStatus;
  conf?: ScanStreamStatus;
}

/** The one status the UI shows, derived from the parts: "done" only once every stream has finished. */
export function combineScan(p: ScanParts): ScanStatus {
  if (!p.run) return { ...IDLE_SCAN };
  const streams = p.run.streams.map((k) => p[k]);
  const finished = streams.map((s) => s?.finishedAt).filter((x): x is string => !!x).sort();
  const state: ScanStatus['state'] =
    p.run.error || streams.some((s) => s?.state === 'error') ? 'error' : streams.every((s) => s?.state === 'done') ? 'done' : 'running';
  const messages = [p.run.error, p.run.message, p.jira?.message, p.conf?.message].filter((m): m is string => !!m);
  return {
    state,
    startedAt: p.run.startedAt,
    ...(state === 'done' && finished.length ? { finishedAt: finished[finished.length - 1] } : {}),
    issuesScanned: p.jira?.scanned ?? 0,
    pagesScanned: p.conf?.scanned ?? 0,
    eventsFound: (p.jira?.events ?? 0) + (p.conf?.events ?? 0),
    ...(messages.length ? { message: [...new Set(messages)].join(' · ') } : {}),
  };
}

/** Thrown by a Repo when its storage (Forge SQL / KVS) is unreachable or its schema could not be migrated. */
export class StorageError extends Error {
  readonly storage = true;
  constructor(message: string, public cause?: unknown) {
    super(message);
  }
}
export const isStorageError = (e: unknown): e is StorageError => !!e && typeof e === 'object' && (e as { storage?: unknown }).storage === true;

export interface Repo {
  listEvents(q: EventQuery): Promise<HelpEvent[]>;
  getEvent(id: string): Promise<HelpEvent | undefined>;
  /** Replace all events for one source, preserving 'not-help' feedback on ids that still exist. */
  replaceEventsForSource(sourceType: 'jira' | 'confluence', sourceId: string, events: HelpEvent[], sample: boolean): Promise<void>;
  setEventStatus(id: string, status: 'active' | 'not-help'): Promise<void>;
  clearSample(): Promise<void>;

  listPeople(): Promise<Person[]>;
  upsertPeople(people: Person[]): Promise<void>;
  getTeams(): Promise<Record<AccountId, string>>;
  /**
   * Assign teams. 'projects' (the fallback) only fills people whose team is unset or itself came
   * from the fallback; every other source replaces what is there.
   */
  setTeams(teams: Record<AccountId, string>, source?: TeamSource): Promise<void>;
  getTeamSources(): Promise<Record<AccountId, TeamSource>>;

  listTickets(q: { sample: boolean; from?: string; to?: string }): Promise<TicketClose[]>;
  upsertTickets(tickets: TicketClose[], sample: boolean): Promise<void>;

  getOptOuts(): Promise<Set<AccountId>>;
  setOptOut(accountId: AccountId, optedOut: boolean): Promise<void>;

  recordThanks(r: ThanksRecord): Promise<void>;
  listThanks(sourceKey: string): Promise<ThanksRecord[]>;

  getSettings(): Promise<AppSettings>;
  saveSettings(s: AppSettings): Promise<void>;
  /** combineScan(getScanParts()). */
  getScanStatus(): Promise<ScanStatus>;
  getScanParts(): Promise<ScanParts>;
  /** Write one part. A new run (part 'run') also clears both streams. */
  setScanPart(part: 'run', v: ScanRun): Promise<void>;
  setScanPart(part: ScanStream, v: ScanStreamStatus): Promise<void>;

  /** Small app-level key/value state: onboarding flags, demo-seed progress, capability cache. */
  getKv<T>(key: string): Promise<T | undefined>;
  setKv(key: string, value: unknown): Promise<void>;
  /** Remove every live event, ticket and person that belongs to the seeded demo cast. */
  deleteDemoData(): Promise<{ events: number }>;
  /** Number of live (non-sample) active events; cheap count for empty / low-data states. */
  countEvents(sample: boolean): Promise<number>;
}

export const IDLE_SCAN: ScanStatus = { state: 'idle', issuesScanned: 0, pagesScanned: 0, eventsFound: 0 };

export class MemoryRepo implements Repo {
  events = new Map<string, HelpEvent>();
  people = new Map<string, Person>();
  teams: Record<string, string> = {};
  teamSources: Record<string, TeamSource> = {};
  tickets: (TicketClose & { sample: boolean })[] = [];
  optOuts = new Set<string>();
  thanks: ThanksRecord[] = [];
  settings: AppSettings = structuredClone(DEFAULT_SETTINGS);
  scanParts: ScanParts = {};

  async listEvents(q: EventQuery): Promise<HelpEvent[]> {
    return [...this.events.values()]
      .filter(
        (e) =>
          !!e.sample === q.sample &&
          (!q.from || e.occurredAt >= q.from) &&
          (!q.to || e.occurredAt <= q.to) &&
          (!q.sourceKey || e.sourceKey === q.sourceKey) &&
          (!q.accountId || e.helperId === q.accountId || e.helpedId === q.accountId),
      )
      .sort((a, b) => a.occurredAt.localeCompare(b.occurredAt));
  }
  async getEvent(id: string): Promise<HelpEvent | undefined> {
    return this.events.get(id);
  }
  async replaceEventsForSource(sourceType: 'jira' | 'confluence', sourceId: string, events: HelpEvent[], sample: boolean): Promise<void> {
    const feedback = new Map<string, HelpEvent['status']>();
    for (const [id, e] of this.events) {
      if (e.sourceType === sourceType && e.sourceId === sourceId && !!e.sample === sample) {
        if (e.status === 'not-help') feedback.set(id, 'not-help');
        this.events.delete(id);
      }
    }
    for (const e of events) this.events.set(e.id, { ...e, sample, status: feedback.get(e.id) ?? e.status ?? 'active' });
  }
  async setEventStatus(id: string, status: 'active' | 'not-help'): Promise<void> {
    const e = this.events.get(id);
    if (e) this.events.set(id, { ...e, status });
  }
  async clearSample(): Promise<void> {
    for (const [id, e] of this.events) if (e.sample) this.events.delete(id);
    this.tickets = this.tickets.filter((t) => !t.sample);
  }
  async listPeople(): Promise<Person[]> {
    return [...this.people.values()];
  }
  async upsertPeople(people: Person[]): Promise<void> {
    for (const p of people) {
      const prev = this.people.get(p.accountId);
      this.people.set(p.accountId, {
        ...prev,
        ...p,
        displayName: p.displayName !== 'Unknown' ? p.displayName : prev?.displayName ?? p.displayName,
        firstSeenAt: [prev?.firstSeenAt, p.firstSeenAt].filter(Boolean).sort()[0],
      });
    }
  }
  async getTeams(): Promise<Record<string, string>> {
    return { ...this.teams };
  }
  async setTeams(teams: Record<string, string>, source: TeamSource = 'projects'): Promise<void> {
    for (const [id, team] of Object.entries(teams)) {
      const prev = this.teamSources[id];
      if (source === 'projects' && prev && prev !== 'projects') continue;
      this.teams[id] = team;
      this.teamSources[id] = source;
    }
  }
  async getTeamSources(): Promise<Record<string, TeamSource>> {
    return { ...this.teamSources };
  }
  async listTickets(q: { sample: boolean; from?: string; to?: string }): Promise<TicketClose[]> {
    return this.tickets.filter((t) => t.sample === q.sample && (!q.from || t.resolvedAt >= q.from) && (!q.to || t.resolvedAt <= q.to)).map(({ sample: _s, ...t }) => t);
  }
  async upsertTickets(tickets: TicketClose[], sample: boolean): Promise<void> {
    const keys = new Set(tickets.map((t) => t.issueKey));
    this.tickets = this.tickets.filter((t) => !(keys.has(t.issueKey) && t.sample === sample)).concat(tickets.map((t) => ({ ...t, sample })));
  }
  async getOptOuts(): Promise<Set<string>> {
    return new Set(this.optOuts);
  }
  async setOptOut(accountId: string, optedOut: boolean): Promise<void> {
    if (optedOut) this.optOuts.add(accountId);
    else this.optOuts.delete(accountId);
  }
  async recordThanks(r: ThanksRecord): Promise<void> {
    this.thanks.push(r);
  }
  async listThanks(sourceKey: string): Promise<ThanksRecord[]> {
    return this.thanks.filter((t) => t.sourceKey === sourceKey);
  }
  async getSettings(): Promise<AppSettings> {
    return structuredClone(this.settings);
  }
  async saveSettings(s: AppSettings): Promise<void> {
    this.settings = structuredClone(s);
  }
  async getScanStatus(): Promise<ScanStatus> {
    return combineScan(await this.getScanParts());
  }
  async getScanParts(): Promise<ScanParts> {
    return structuredClone(this.scanParts);
  }
  async setScanPart(part: 'run' | ScanStream, v: ScanRun | ScanStreamStatus): Promise<void> {
    if (part === 'run') this.scanParts = { run: structuredClone(v as ScanRun) };
    else this.scanParts[part] = structuredClone(v as ScanStreamStatus);
  }
  kv = new Map<string, unknown>();
  async getKv<T>(key: string): Promise<T | undefined> {
    const v = this.kv.get(key);
    return v === undefined ? undefined : (structuredClone(v) as T);
  }
  async setKv(key: string, value: unknown): Promise<void> {
    if (value === undefined || value === null) this.kv.delete(key);
    else this.kv.set(key, structuredClone(value));
  }
  async deleteDemoData(): Promise<{ events: number }> {
    let n = 0;
    for (const [id, e] of this.events) {
      if (!e.sample && (e.helperId.startsWith(DEMO_ID_PREFIX) || e.helpedId.startsWith(DEMO_ID_PREFIX))) {
        this.events.delete(id);
        n++;
      }
    }
    this.tickets = this.tickets.filter((t) => t.sample || !t.accountId.startsWith(DEMO_ID_PREFIX));
    for (const id of [...this.people.keys()]) if (id.startsWith(DEMO_ID_PREFIX)) this.people.delete(id);
    for (const id of Object.keys(this.teams)) if (id.startsWith(DEMO_ID_PREFIX)) (delete this.teams[id], delete this.teamSources[id]);
    return { events: n };
  }
  async countEvents(sample: boolean): Promise<number> {
    return [...this.events.values()].filter((e) => !!e.sample === sample && e.status !== 'not-help').length;
  }
}
