import { describe, expect, it } from 'vitest';
import { applyGuards, detectAll, type HelpEvent } from '../src/engine';
import { c, ctx, issue, t } from './helpers';

const unblockIssue = (id = '1', key = 'T-1') =>
  issue({
    id,
    key,
    changes: [
      { at: t(2, 9), authorId: 'u-ben', field: 'status', from: 'In Progress', to: 'Blocked' },
      { at: t(2, 15), authorId: 'u-ben', field: 'status', from: 'Blocked', to: 'In Progress' },
    ],
    comments: [
      c('u-ben', t(2, 9, 5), 'How do I get past the 403 from the tokenization API?'),
      c('u-ana', t(2, 12), 'Ben, the service account needs the vault:tokenize scope. I added it in the IAM repo and redeployed the broker.'),
      c('u-ben', t(2, 15, 5), 'Works now, thanks Ana!'),
    ],
  });

describe('detectAll guards', () => {
  it('merges an answer into the unblock when it is the same comment', () => {
    const ev = detectAll([unblockIssue()], ctx());
    expect(ev).toHaveLength(1);
    expect(ev[0].kind).toBe('unblock');
    expect(ev[0].receipt.quotes.filter((q) => q.role === 'context')).toHaveLength(1);
  });

  it('honours opt-out for helpers and helped people', () => {
    expect(detectAll([unblockIssue()], ctx({}, {}, ['u-ana']))).toEqual([]);
    expect(detectAll([unblockIssue()], ctx({}, {}, ['u-ben']))).toEqual([]);
  });

  it('honours excluded people, excluded projects and disabled signals', () => {
    expect(detectAll([unblockIssue()], ctx({ excludedAccountIds: ['u-ana'] }))).toEqual([]);
    expect(detectAll([unblockIssue()], ctx({ excludedContainers: ['T'] }))).toEqual([]);
    const onlyAnswers = detectAll([unblockIssue()], ctx({ enabledSignals: { unblock: false, answer: true, 'doc-care': true } }));
    expect(onlyAnswers.map((e) => e.kind)).toEqual(['answer']);
  });

  it('tags cross-team help from team membership', () => {
    const [e] = detectAll([unblockIssue()], ctx({}, { 'u-ana': 'Platform', 'u-ben': 'Payments' }));
    expect(e.tags).toContain('cross-team');
    expect(e).toMatchObject({ helperTeam: 'Platform', helpedTeam: 'Payments' });
    const [same] = detectAll([unblockIssue()], ctx({}, { 'u-ana': 'Payments', 'u-ben': 'Payments' }));
    expect(same.tags).not.toContain('cross-team');
  });

  it('applies the min-confidence threshold', () => {
    expect(detectAll([unblockIssue()], ctx({ minConfidence: 1.01 }))).toEqual([]);
  });

  it('caps events per helper→helped pair per day, keeping the strongest', () => {
    const base = detectAll([unblockIssue()], ctx())[0];
    const clones: HelpEvent[] = [0.6, 0.9, 0.7, 0.8].map((conf, i) => ({ ...base, id: `x${i}`, sourceId: `s${i}`, occurredAt: t(2, 10 + i), confidence: conf }));
    const kept = applyGuards(clones, ctx({ pairDailyCap: 2 }));
    expect(kept.map((e) => e.confidence).sort()).toEqual([0.8, 0.9]);
  });

  it('is deterministic: same input, same ids, same order', () => {
    const a = detectAll([unblockIssue('1', 'T-1'), unblockIssue('2', 'T-2')], ctx());
    const b = detectAll([unblockIssue('2', 'T-2'), unblockIssue('1', 'T-1')], ctx());
    expect(a.map((e) => e.id)).toEqual(b.map((e) => e.id));
  });
});
