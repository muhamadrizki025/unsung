/** Read models for the UI, the Rovo actions and the MCP tools. Pure functions over HelpEvents. */
import type { AccountId, HelpEvent, Person, SignalKind } from './types';

export type WindowKey = 'sprint' | 'month' | 'quarter';
export const WINDOW_DAYS: Record<WindowKey, number> = { sprint: 14, month: 30, quarter: 90 };

export interface TimeWindow {
  key: WindowKey;
  from: string;
  to: string;
  label: string;
}

export function makeWindow(key: WindowKey, asOf: Date = new Date()): TimeWindow {
  const to = asOf.toISOString();
  const from = new Date(asOf.getTime() - WINDOW_DAYS[key] * 86_400_000).toISOString();
  const label = key === 'sprint' ? 'This sprint' : key === 'month' ? 'Last 30 days' : 'This quarter';
  return { key, from, to, label };
}

export const inWindow = (e: { occurredAt: string }, w: TimeWindow): boolean => e.occurredAt >= w.from && e.occurredAt <= w.to;

export interface TicketClose {
  accountId: AccountId;
  issueKey: string;
  resolvedAt: string;
}

export type KindCounts = Record<SignalKind, number>;
const zeroKinds = (): KindCounts => ({ unblock: 0, answer: 0, 'doc-care': 0 });

export interface PersonSummary {
  accountId: AccountId;
  displayName: string;
  avatarUrl?: string;
  team?: string;
  given: {
    total: number;
    byKind: KindCounts;
    peopleHelped: number;
    teamsReached: number;
    crossTeam: number;
    newcomer: number;
  };
  received: number;
  ticketsClosed: number;
}

export interface GraphNode {
  id: AccountId;
  name: string;
  team?: string;
  given: number;
  received: number;
}
export interface GraphEdge {
  from: AccountId;
  to: AccountId;
  weight: number;
  kinds: SignalKind[];
  crossTeam: boolean;
}

export interface Spotlight {
  accountId: AccountId;
  displayName: string;
  ticketsClosed: number;
  peopleHelped: number;
  peopleUnblocked: number;
  teamsReached: number;
  totalHelp: number;
}

export interface BalanceRow {
  accountId: AccountId;
  displayName: string;
  helpShare: number; // 0..1 of the team's help given
  unblockShare: number;
  ticketShare: number; // 0..1 of the team's tickets closed
}
export interface TeamBalance {
  team: string;
  /** Help events given by the team's members in the window. */
  totalHelp: number;
  totalTickets: number;
  members: BalanceRow[];
  /** False below the minimum number of help events: no alert is raised and the UI says it is too early to compare. */
  enoughData: boolean;
  alerts: { accountId: AccountId; displayName: string; share: number; kind: 'unblock-concentration' | 'help-vs-tickets'; message: string }[];
}

export interface Overview {
  window: TimeWindow;
  totals: { events: number; helpers: number; peopleHelped: number; crossTeam: number; newcomer: number; byKind: KindCounts };
  people: PersonSummary[];
  graph: { nodes: GraphNode[]; edges: GraphEdge[] };
  teams: string[];
  spotlight?: Spotlight;
}

export function summarize(input: {
  events: HelpEvent[];
  people: Person[];
  teams: Record<AccountId, string>;
  tickets: TicketClose[];
  window: TimeWindow;
}): Overview {
  const { window: w } = input;
  const events = input.events.filter((e) => e.status !== 'not-help' && inWindow(e, w));
  const tickets = input.tickets.filter((t) => t.resolvedAt >= w.from && t.resolvedAt <= w.to);
  const personMap = new Map(input.people.map((p) => [p.accountId, p]));
  const name = (id: string): string => personMap.get(id)?.displayName ?? 'Someone';

  const ids = new Set<string>();
  for (const e of events) ids.add(e.helperId).add(e.helpedId);
  for (const t of tickets) if (personMap.has(t.accountId)) ids.add(t.accountId);

  const summaries = new Map<string, PersonSummary & { _helped: Set<string>; _teams: Set<string> }>();
  for (const id of ids) {
    const p = personMap.get(id);
    summaries.set(id, {
      accountId: id,
      displayName: name(id),
      avatarUrl: p?.avatarUrl,
      team: input.teams[id],
      given: { total: 0, byKind: zeroKinds(), peopleHelped: 0, teamsReached: 0, crossTeam: 0, newcomer: 0 },
      received: 0,
      ticketsClosed: 0,
      _helped: new Set(),
      _teams: new Set(),
    });
  }
  for (const t of tickets) {
    const s = summaries.get(t.accountId);
    if (s) s.ticketsClosed++;
  }
  const edges = new Map<string, GraphEdge>();
  for (const e of events) {
    const s = summaries.get(e.helperId)!;
    s.given.total++;
    s.given.byKind[e.kind]++;
    if (e.tags.includes('cross-team')) s.given.crossTeam++;
    if (e.tags.includes('newcomer')) s.given.newcomer++;
    s._helped.add(e.helpedId);
    const team = input.teams[e.helpedId];
    if (team) s._teams.add(team);
    summaries.get(e.helpedId)!.received++;
    const k = `${e.helperId}>${e.helpedId}`;
    const edge = edges.get(k) ?? { from: e.helperId, to: e.helpedId, weight: 0, kinds: [], crossTeam: false };
    edge.weight++;
    if (!edge.kinds.includes(e.kind)) edge.kinds.push(e.kind);
    edge.crossTeam = edge.crossTeam || e.tags.includes('cross-team');
    edges.set(k, edge);
  }
  const people: PersonSummary[] = [...summaries.values()]
    .map(({ _helped, _teams, ...s }) => ({ ...s, given: { ...s.given, peopleHelped: _helped.size, teamsReached: _teams.size } }))
    // Alphabetical on purpose: Unsung celebrates, it doesn't rank.
    .sort((a, b) => a.displayName.localeCompare(b.displayName));

  const byKind = zeroKinds();
  for (const e of events) byKind[e.kind]++;
  const teams = [...new Set(Object.values(input.teams))].sort();

  return {
    window: w,
    totals: {
      events: events.length,
      helpers: new Set(events.map((e) => e.helperId)).size,
      peopleHelped: new Set(events.map((e) => e.helpedId)).size,
      crossTeam: events.filter((e) => e.tags.includes('cross-team')).length,
      newcomer: events.filter((e) => e.tags.includes('newcomer')).length,
      byKind,
    },
    people,
    graph: {
      nodes: people.map((p) => ({ id: p.accountId, name: p.displayName, team: p.team, given: p.given.total, received: p.received })),
      edges: [...edges.values()],
    },
    teams,
    spotlight: pickSpotlight(people, events),
  };
}

/** The "tickets vs help" reveal: the person whose help most outweighs their ticket count. */
export function pickSpotlight(people: PersonSummary[], events: HelpEvent[]): Spotlight | undefined {
  let best: { p: PersonSummary; score: number } | undefined;
  for (const p of people) {
    if (p.given.peopleHelped < 3) continue;
    const score = p.given.peopleHelped * 2 + p.given.teamsReached - p.ticketsClosed;
    if (!best || score > best.score || (score === best.score && p.displayName < best.p.displayName)) best = { p, score };
  }
  if (!best) return undefined;
  const p = best.p;
  const unblocked = new Set(events.filter((e) => e.helperId === p.accountId && e.kind === 'unblock').map((e) => e.helpedId));
  return {
    accountId: p.accountId,
    displayName: p.displayName,
    ticketsClosed: p.ticketsClosed,
    peopleHelped: p.given.peopleHelped,
    peopleUnblocked: unblocked.size,
    teamsReached: p.given.teamsReached,
    totalHelp: p.given.total,
  };
}

/** Manager view: share of the team's help vs share of its tickets, plus concentration alerts. */
export function teamBalance(overview: Overview, events: HelpEvent[], opts: { concentration?: number; minEvents?: number } = {}): TeamBalance[] {
  const concentration = opts.concentration ?? 0.5;
  const minEvents = opts.minEvents ?? 5;
  const w = overview.window;
  const scoped = events.filter((e) => e.status !== 'not-help' && inWindow(e, w));
  const out: TeamBalance[] = [];
  const poss = (t: string): string => (t.endsWith('s') ? `${t}’` : `${t}’s`);
  for (const team of overview.teams) {
    const members = overview.people.filter((p) => p.team === team);
    const help = members.reduce((n, p) => n + p.given.total, 0);
    const tix = members.reduce((n, p) => n + p.ticketsClosed, 0);
    const unblocksBy = new Map<string, number>();
    for (const e of scoped) if (e.kind === 'unblock' && members.some((m) => m.accountId === e.helperId)) unblocksBy.set(e.helperId, (unblocksBy.get(e.helperId) ?? 0) + 1);
    const unblocks = [...unblocksBy.values()].reduce((a, b) => a + b, 0);
    const rows: BalanceRow[] = members.map((p) => ({
      accountId: p.accountId,
      displayName: p.displayName,
      helpShare: help ? p.given.total / help : 0,
      unblockShare: unblocks ? (unblocksBy.get(p.accountId) ?? 0) / unblocks : 0,
      ticketShare: tix ? p.ticketsClosed / tix : 0,
    }));
    const alerts: TeamBalance['alerts'] = [];
    for (const r of rows) {
      if (unblocks >= minEvents && r.unblockShare >= concentration) {
        alerts.push({
          accountId: r.accountId,
          displayName: r.displayName,
          share: r.unblockShare,
          kind: 'unblock-concentration',
          message: `${r.displayName.split(' ')[0]} carries ${Math.round(r.unblockShare * 100)}% of ${poss(team)} unblocking while owning ${Math.round(r.ticketShare * 100)}% of its closed tickets.`,
        });
      } else if (help >= minEvents && r.helpShare - r.ticketShare >= 0.3) {
        alerts.push({
          accountId: r.accountId,
          displayName: r.displayName,
          share: r.helpShare,
          kind: 'help-vs-tickets',
          message: `${r.displayName.split(' ')[0]} gives ${Math.round(r.helpShare * 100)}% of ${poss(team)} help but closes ${Math.round(r.ticketShare * 100)}% of its tickets. Make sure reviews see it.`,
        });
      }
    }
    out.push({ team, totalHelp: help, totalTickets: tix, enoughData: help >= minEvents, members: rows.sort((a, b) => a.displayName.localeCompare(b.displayName)), alerts });
  }
  return out;
}

export function eventsFor(events: HelpEvent[], accountId: AccountId, role: 'given' | 'received', w?: TimeWindow): HelpEvent[] {
  return events
    .filter((e) => e.status !== 'not-help' && (role === 'given' ? e.helperId === accountId : e.helpedId === accountId) && (!w || inWindow(e, w)))
    .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt));
}

/** Go-to helpers for a topic: matches project/space key or words in titles and receipts. */
export function goToHelpers(events: HelpEvent[], people: Person[], topic: string, limit = 3): { accountId: AccountId; displayName: string; count: number; examples: HelpEvent[] }[] {
  const words = topic.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((x) => x.length > 2);
  const everything = !topic.trim();
  const matches = events.filter((e) => {
    if (e.status === 'not-help') return false;
    if (everything) return true;
    if (e.container.toLowerCase() === topic.toLowerCase()) return true;
    const hay = `${e.sourceTitle} ${e.sourceKey} ${e.container} ${e.receipt.quotes.map((q) => q.text).join(' ')}`.toLowerCase();
    return words.length > 0 && words.some((w) => hay.includes(w));
  });
  const by = new Map<string, HelpEvent[]>();
  for (const e of matches) (by.get(e.helperId) ?? by.set(e.helperId, []).get(e.helperId)!).push(e);
  const name = new Map(people.map((p) => [p.accountId, p.displayName]));
  return [...by.entries()]
    .map(([id, es]) => ({ accountId: id, displayName: name.get(id) ?? 'Someone', count: es.length, examples: es.slice(-2).reverse() }))
    .sort((a, b) => b.count - a.count || a.displayName.localeCompare(b.displayName))
    .slice(0, limit);
}
