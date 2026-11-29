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

export interface ScanStatus {
  state: 'idle' | 'running' | 'done' | 'error';
  startedAt?: string;
  finishedAt?: string;
  issuesScanned: number;
  pagesScanned: number;
  eventsFound: number;
  message?: string;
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
  setTeams(teams: Record<AccountId, string>): Promise<void>;

  listTickets(q: { sample: boolean; from?: string; to?: string }): Promise<TicketClose[]>;
  upsertTickets(tickets: TicketClose[], sample: boolean): Promise<void>;

  getOptOuts(): Promise<Set<AccountId>>;
  setOptOut(accountId: AccountId, optedOut: boolean): Promise<void>;

  recordThanks(r: ThanksRecord): Promise<void>;
  listThanks(sourceKey: string): Promise<ThanksRecord[]>;

  getSettings(): Promise<AppSettings>;
  saveSettings(s: AppSettings): Promise<void>;
  getScanStatus(): Promise<ScanStatus>;
  setScanStatus(s: ScanStatus): Promise<void>;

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
  tickets: (TicketClose & { sample: boolean })[] = [];
  optOuts = new Set<string>();
  thanks: ThanksRecord[] = [];
  settings: AppSettings = structuredClone(DEFAULT_SETTINGS);
  scan: ScanStatus = { ...IDLE_SCAN };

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
  async setTeams(teams: Record<string, string>): Promise<void> {
    this.teams = { ...this.teams, ...teams };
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
    return { ...this.scan };
  }
  async setScanStatus(s: ScanStatus): Promise<void> {
    this.scan = { ...s };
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
    for (const id of Object.keys(this.teams)) if (id.startsWith(DEMO_ID_PREFIX)) delete this.teams[id];
    return { events: n };
  }
  async countEvents(sample: boolean): Promise<number> {
    return [...this.events.values()].filter((e) => !!e.sample === sample && e.status !== 'not-help').length;
  }
}
