import { describe, expect, it } from 'vitest';
import { adfToText, allowAll, applyPrivacy, buildSelfReview, buildThankYou, makeWindow, type PermissionChecker } from '../src/engine';
import { scanSample } from '../src/sample/load';
import { PERSONAS } from '../src/sample/dataset';

const anchor = new Date('2026-12-10T09:00:00Z');
const s = scanSample(anchor);
const priya = s.people.find((p) => p.accountId === PERSONAS.priya.id)!;

describe('applyPrivacy', () => {
  it('drops opted-out people and not-help events', async () => {
    const marked = s.events.map((e, i) => (i === 0 ? { ...e, status: 'not-help' as const } : e));
    const out = await applyPrivacy(marked, { optedOut: new Set([PERSONAS.grace.id]), checker: allowAll });
    expect(out.length).toBeLessThan(s.events.length - 1);
    expect(out.some((e) => e.helperId === PERSONAS.grace.id || e.helpedId === PERSONAS.grace.id)).toBe(false);
    expect(out.some((e) => e.id === s.events[0].id)).toBe(false);
  });

  it('redacts receipts from sources the viewer cannot open, but keeps the credit', async () => {
    const noConfluence: PermissionChecker = { visibleSources: async (type, ids) => new Set(type === 'jira' ? ids : []) };
    const out = await applyPrivacy(s.events, { optedOut: new Set(), checker: noConfluence });
    expect(out).toHaveLength(s.events.length);
    const docs = out.filter((e) => e.kind === 'doc-care');
    expect(docs.length).toBeGreaterThan(0);
    for (const d of docs) {
      expect(d.redacted).toBe(true);
      expect(d.receipt.quotes).toEqual([]);
      expect(d.url).toBe('');
      expect(JSON.stringify(d.receipt)).not.toMatch(/runbook|Argo/i);
    }
    expect(out.filter((e) => e.sourceType === 'jira').every((e) => !e.redacted)).toBe(true);
  });
});

describe('buildSelfReview', () => {
  const d = buildSelfReview({ person: priya, events: s.events, people: s.people, window: makeWindow('sprint', anchor) });
  it('groups help into themed sections with links to every receipt', () => {
    expect(d.title).toBe('Self-review draft: Priya Raman, this sprint');
    expect(d.sections.map((x) => x.heading)).toEqual(['Unblocking teammates', 'Answering questions', 'Improving shared documentation', 'Helping beyond my team', 'Welcoming new joiners']);
    expect(d.summary).toBe('Beyond my own tickets, I helped 7 people across 3 teams, 10 times in total. Every item below links to the issue or page where it happened.');
    expect(d.markdown).toContain('[Unblocked Diego on PAY-212');
    expect(d.eventCount).toBe(10);
  });
  it('produces safe Confluence storage format', () => {
    expect(d.storage).toContain('<h2>Unblocking teammates</h2>');
    expect(d.storage).not.toMatch(/<script/i);
    expect(d.storage).toContain('<blockquote><p>');
  });
  it('excludes redacted events', () => {
    const red = s.events.map((e) => ({ ...e, redacted: true }));
    expect(buildSelfReview({ person: priya, events: red, people: s.people, window: makeWindow('sprint', anchor) }).eventCount).toBe(0);
  });
});

describe('buildThankYou', () => {
  it('writes an ADF comment that @mentions the helper and quotes the help', () => {
    const events = s.events.filter((e) => e.sourceKey === 'PAY-212' && e.helperId === priya.accountId);
    const ty = buildThankYou({ helper: priya, events, note: 'Retries are clean.' });
    const { text, mentions } = adfToText(ty.adf);
    expect(mentions).toEqual([priya.accountId]);
    expect(text).toContain('Thank you @Priya Raman for unblocking this. Retries are clean.');
    expect(ty.preview).toContain('“The key needs the merchant prefix');
    expect(ty.preview).not.toContain('{{@');
  });
});
