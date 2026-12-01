import { describe, expect, it } from 'vitest';
import { scanSample } from '../src/sample/load';
import { PERSONAS } from '../src/sample/dataset';

const anchor = new Date('2026-12-10T09:00:00Z');
const s = scanSample(anchor);
const keys = new Set(s.events.map((e) => e.sourceKey));

describe('sample dataset through the real engine', () => {
  it('has 9 personas on 4 teams', () => {
    expect(Object.keys(PERSONAS)).toHaveLength(9);
    expect(new Set(Object.values(s.teams))).toEqual(new Set(['Payments', 'Platform', 'Customer Care', 'People Ops']));
  });

  it('finds every kind of signal', () => {
    const kinds = new Set(s.events.map((e) => e.kind));
    expect(kinds).toEqual(new Set(['unblock', 'answer', 'doc-care']));
    expect(s.events.some((e) => e.tags.includes('cross-team'))).toBe(true);
    expect(s.events.some((e) => e.tags.includes('newcomer'))).toBe(true);
  });

  it('does not credit the planted noise', () => {
    for (const k of ['PAY-230', 'PAY-233', 'SUP-50', 'PLAT-99']) expect(keys.has(k), k).toBe(false);
    // Lena's typo fix on her own page and the bot comment never count.
    expect(s.events.some((e) => e.helperId === PERSONAS.lena.id)).toBe(false);
    expect(s.events.some((e) => e.helperId.includes('automation'))).toBe(false);
  });

  it('every event carries a receipt with at least one quote and one fact', () => {
    for (const e of s.events) {
      expect(e.receipt.quotes.length, e.id).toBeGreaterThan(0);
      expect(e.receipt.facts.length, e.id).toBeGreaterThan(0);
      expect(e.url).toMatch(/^https:\/\/unsung-sample\.atlassian\.net\//);
      expect(e.sample).toBe(true);
    }
  });

  it('PAY-212 credits Priya (primary) and Ana (acknowledged by name)', () => {
    const pay = s.events.filter((e) => e.sourceKey === 'PAY-212');
    expect(pay.map((e) => e.helperId).sort()).toEqual([PERSONAS.ana.id, PERSONAS.priya.id].sort());
    expect(pay.every((e) => e.helpedId === PERSONAS.diego.id)).toBe(true);
  });

  it('is stable for the same anchor and moves with a new anchor', () => {
    const again = scanSample(anchor);
    expect(again.events.map((e) => e.id)).toEqual(s.events.map((e) => e.id));
    const later = scanSample(new Date('2027-01-10T09:00:00Z'));
    expect(later.events[0].occurredAt > s.events[0].occurredAt).toBe(true);
  });

  it('respects opt-out in sample mode too', () => {
    const opted = scanSample(anchor, [PERSONAS.priya.id]);
    expect(opted.events.some((e) => e.helperId === PERSONAS.priya.id || e.helpedId === PERSONAS.priya.id)).toBe(false);
  });
});

describe('business-team personas', () => {
  it('People Ops helps and is helped, across teams, with receipts', () => {
    const ev = s.events;
    const sari = PERSONAS.sari.id;
    const given = ev.filter((e) => e.helperId === sari);
    const got = ev.filter((e) => e.helpedId === sari);
    expect(given.map((e) => [e.kind, e.sourceKey])).toEqual([['answer', 'SUP-53']]);
    expect(given[0].tags).toEqual(expect.arrayContaining(['cross-team', 'newcomer']));
    expect(got.map((e) => [e.kind, e.sourceKey, e.helperId]).sort()).toEqual([
      ['answer', 'PEOPLE-34', PERSONAS.grace.id],
      ['unblock', 'PEOPLE-31', PERSONAS.bayu.id],
    ]);
  });
});
