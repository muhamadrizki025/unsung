import { describe, expect, it } from 'vitest';
import { eventsFor, goToHelpers, makeWindow, summarize, teamBalance } from '../src/engine';
import { scanSample } from '../src/sample/load';
import { PERSONAS } from '../src/sample/dataset';

const anchor = new Date('2026-12-10T09:00:00Z');
const s = scanSample(anchor);
const overview = (key: 'sprint' | 'month' | 'quarter') => summarize({ events: s.events, people: s.people, teams: s.teams, tickets: s.tickets, window: makeWindow(key, anchor) });

describe('summarize', () => {
  const o = overview('sprint');
  it('reveals the tickets-vs-help gap for the spotlight person', () => {
    expect(o.spotlight).toEqual({
      accountId: PERSONAS.priya.id,
      displayName: 'Priya Raman',
      ticketsClosed: 3,
      peopleHelped: 7,
      peopleUnblocked: 5,
      teamsReached: 3,
      totalHelp: 10,
    });
  });
  it('lists people alphabetically, never ranked', () => {
    const names = o.people.map((p) => p.displayName);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
  });
  it('builds graph edges with cross-team flags and weights', () => {
    const e = o.graph.edges.find((x) => x.from === PERSONAS.priya.id && x.to === PERSONAS.diego.id);
    expect(e).toMatchObject({ weight: 3, crossTeam: false });
    expect(e!.kinds.sort()).toEqual(['answer', 'doc-care', 'unblock']);
    expect(o.graph.edges.filter((x) => x.crossTeam).length).toBeGreaterThan(3);
    expect(o.teams).toEqual(['Customer Care', 'Payments', 'People Ops', 'Platform']);
  });
  it('totals add up', () => {
    const { byKind, events } = o.totals;
    expect(byKind.unblock + byKind.answer + byKind['doc-care']).toBe(events);
    expect(o.people.reduce((n, p) => n + p.given.total, 0)).toBe(events);
    expect(o.people.reduce((n, p) => n + p.received, 0)).toBe(events);
  });
  it('wider windows include older help', () => {
    expect(overview('quarter').totals.events).toBeGreaterThan(overview('sprint').totals.events);
    expect(overview('quarter').people.find((p) => p.displayName === 'Tomás Silva')!.given.total).toBeGreaterThan(o.people.find((p) => p.displayName === 'Tomás Silva')!.given.total);
  });
});

describe('teamBalance', () => {
  it('flags concentration of unblocking with a plain-language message', () => {
    const o = overview('sprint');
    const pay = teamBalance(o, s.events, { minEvents: 3 }).find((b) => b.team === 'Payments')!;
    const priya = pay.members.find((m) => m.accountId === PERSONAS.priya.id)!;
    expect(priya.unblockShare).toBe(1);
    expect(priya.ticketShare).toBeLessThan(0.3);
    expect(pay.alerts[0].message).toMatch(/^Priya carries 100% of Payments’ unblocking while owning \d+% of its closed tickets\.$/);
  });
  it('raises no alerts when nothing is concentrated', () => {
    const o = overview('sprint');
    const care = teamBalance(o, s.events).find((b) => b.team === 'Customer Care')!;
    expect(care.alerts).toEqual([]);
    expect(care.totalHelp).toBeLessThan(5); // under the 5-event minimum: too little data to judge, the UI says so
    expect(care.enoughData).toBe(false);
    expect(teamBalance(o, s.events).find((b) => b.team === 'Payments')!.enoughData).toBe(true);
  });
});

describe('lookups', () => {
  it('eventsFor returns newest first for a role', () => {
    const given = eventsFor(s.events, PERSONAS.priya.id, 'given');
    expect(given.length).toBe(10);
    expect(given[0].occurredAt >= given[given.length - 1].occurredAt).toBe(true);
    expect(eventsFor(s.events, PERSONAS.mei.id, 'received').every((e) => e.helpedId === PERSONAS.mei.id)).toBe(true);
  });
  it('goToHelpers finds helpers by project key or topic words', () => {
    const pay = goToHelpers(s.events, s.people, 'PAY');
    expect(pay[0].displayName).toBe('Priya Raman');
    const refunds = goToHelpers(s.events, s.people, 'refunds');
    expect(refunds.map((r) => r.displayName)).toContain('Priya Raman');
    expect(goToHelpers(s.events, s.people, 'zz')).toEqual([]);
  });
});
