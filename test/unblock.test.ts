import { describe, expect, it } from 'vitest';
import { blockedIntervals, buildContext, detectAll, detectUnblocks, normalizeJiraIssue, type JiraIssue } from '../src/engine';
import linkIssue from './fixtures/jira-issue-blocked-link.json';
import reassigned from './fixtures/jira-issue-reassigned.json';
import { c, ctx, issue, t } from './helpers';

const blockedViaStatus = (extra: Parameters<typeof issue>[0] = {}) =>
  issue({
    changes: [
      { at: t(2, 9), authorId: 'u-ben', field: 'status', from: 'In Progress', to: 'Blocked' },
      { at: t(2, 15), authorId: 'u-ben', field: 'status', from: 'Blocked', to: 'In Progress' },
    ],
    ...extra,
  });

describe('blockedIntervals', () => {
  it('tracks status, flag and link blockers independently', () => {
    const tl = issue({
      changes: [
        { at: t(1, 9), authorId: 'u-ben', field: 'flagged', from: null, to: 'Impediment' },
        { at: t(1, 10), authorId: 'u-ben', field: 'link', from: null, to: 'This issue is blocked by OPS-1' },
        { at: t(1, 11), authorId: 'u-ben', field: 'flagged', from: 'Impediment', to: null },
        { at: t(1, 12), authorId: 'u-ana', field: 'link', from: 'This issue is blocked by OPS-1', to: null },
        { at: t(2, 9), authorId: 'u-ben', field: 'status', from: 'In Progress', to: 'On Hold' },
      ],
    });
    const ivs = blockedIntervals(tl, ['blocked', 'on hold']);
    expect(ivs).toHaveLength(2);
    expect(ivs[0]).toMatchObject({ start: t(1, 9), end: t(1, 12), reason: 'flagged as an impediment', endReason: 'blocker OPS-1 unlinked', endBy: 'u-ana' });
    expect(ivs[1]).toMatchObject({ start: t(2, 9), reason: 'in “On Hold”' });
    expect(ivs[1].end).toBeUndefined();
  });
  it('ignores status moves between non-blocked statuses', () => {
    const tl = issue({ changes: [{ at: t(1, 9), authorId: 'u-ben', field: 'status', from: 'To Do', to: 'In Progress' }] });
    expect(blockedIntervals(tl, ['blocked'])).toEqual([]);
  });
});

describe('S1 unblock detector', () => {
  it('credits the commenter whose help preceded the unblock', () => {
    const tl = blockedViaStatus({ comments: [c('u-ben', t(2, 9, 5), 'Blocked on the webhook signature.'), c('u-ana', t(2, 12), 'The signing secret rotated on Monday; the new one is in the vault under webhooks/v2. Swap it and the signature check passes.')] });
    const [e] = detectUnblocks(tl, ctx());
    expect(e).toMatchObject({ kind: 'unblock', helperId: 'u-ana', helpedId: 'u-ben', sourceKey: 'T-1' });
    expect(e.receipt.headline).toBe('Ana unblocked Ben on T-1');
    expect(e.receipt.facts).toContain('moved Blocked → In Progress 3h after Ana\'s comment');
    expect(e.receipt.quotes.map((q) => q.role)).toEqual(['context', 'help']);
    expect(e.confidence).toBeCloseTo(0.75);
  });

  it('raises confidence when the owner thanks the helper by name', () => {
    const tl = blockedViaStatus({ comments: [c('u-ana', t(2, 12), 'Try the new signing secret in webhooks/v2.'), c('u-ben', t(2, 15, 5), 'That worked, thanks Ana!')] });
    const [e] = detectUnblocks(tl, ctx());
    expect(e.confidence).toBeGreaterThanOrEqual(0.85);
    expect(e.receipt.quotes.at(-1)).toMatchObject({ role: 'ack', authorId: 'u-ben' });
  });

  it('never credits the owner, the reporter or bots', () => {
    const tl = blockedViaStatus({
      comments: [c('u-ben', t(2, 10), 'Fixed it myself after a coffee.'), c('u-cara', t(2, 11), 'Reporter here, any update?'), c('u-bot', t(2, 12), 'This issue has been blocked for 3 hours.')],
    });
    expect(detectUnblocks(tl, ctx())).toEqual([]);
  });

  it('ignores help that came too long before the unblock', () => {
    const tl = issue({
      changes: [
        { at: t(1, 9), authorId: 'u-ben', field: 'status', from: 'In Progress', to: 'Blocked' },
        { at: t(5, 9), authorId: 'u-ben', field: 'status', from: 'Blocked', to: 'In Progress' },
      ],
      comments: [c('u-ana', t(1, 10), 'The vault secret for this service rotates every Monday; re-run the sync job after rotation and it will pick up the new value.')],
    });
    expect(detectUnblocks(tl, ctx())).toEqual([]);
    expect(detectUnblocks(tl, ctx({ unblockWindowHours: 120 }))).toHaveLength(1);
  });

  it('without an acknowledgement, a status ping, a "+1" or a social line is not credited', () => {
    for (const text of ['Any ETA on this? I need it for Friday.', 'Where are we with this one? The start date is next Monday.', 'Same here.', 'Good luck with this one, it looks painful 😅']) {
      expect(detectUnblocks(blockedViaStatus({ comments: [c('u-ana', t(2, 12), text)] }), ctx()), text).toEqual([]);
    }
    // The same short line counts once the owner thanks the commenter for it.
    const acked = blockedViaStatus({ comments: [c('u-ana', t(2, 12), 'Restart the worker.'), c('u-ben', t(2, 15, 5), 'That worked, thanks Ana!')] });
    expect(detectUnblocks(acked, ctx()).map((e) => e.helperId)).toEqual(['u-ana']);
  });

  it('credits secondary helpers only when the owner acknowledges them', () => {
    const base = [c('u-dan', t(2, 10), 'Checked the gateway, it passes the header through untouched.'), c('u-ana', t(2, 12), 'Use the merchant-prefixed key and reuse it on retries.')];
    const without = blockedViaStatus({ comments: [...base, c('u-ben', t(2, 15, 5), 'Thanks Ana!')] });
    expect(detectUnblocks(without, ctx()).map((e) => e.helperId)).toEqual(['u-ana']);
    const withAck = blockedViaStatus({ comments: [...base, c('u-ben', t(2, 15, 5), 'Thanks Ana! And thanks Dan for ruling out the gateway.')] });
    expect(detectUnblocks(withAck, ctx()).map((e) => e.helperId).sort()).toEqual(['u-ana', 'u-dan']);
  });

  it('respects admin-defined blocked statuses', () => {
    const tl = issue({
      changes: [
        { at: t(2, 9), authorId: 'u-ben', field: 'status', from: 'In Progress', to: 'Waiting for Legal' },
        { at: t(2, 15), authorId: 'u-ben', field: 'status', from: 'Waiting for Legal', to: 'In Progress' },
      ],
      comments: [c('u-ana', t(2, 12), 'Legal approved the wording; the signed copy is attached to LEGAL-12 now.')],
    });
    expect(detectUnblocks(tl, ctx())).toEqual([]);
    expect(detectUnblocks(tl, ctx({ blockedStatuses: ['waiting for legal'] }))).toHaveLength(1);
  });

  it('handles a real "is blocked by" link fixture with ADF, offsets, bots and Indonesian thanks', () => {
    const n = normalizeJiraIssue(linkIssue as unknown as JiraIssue, { siteUrl: 'https://acme.atlassian.net' });
    const ev = detectAll([n.timeline], buildContext({ people: n.people }));
    expect(ev).toHaveLength(1);
    const e = ev[0];
    expect(e).toMatchObject({ kind: 'unblock', helperId: '557058:cc33', helpedId: '557058:bb22', sourceKey: 'OPS-17' });
    expect(e.receipt.facts[0]).toBe('Was blocked by DATA-301');
    expect(e.receipt.facts[1]).toMatch(/^blocker DATA-301 unlinked 40 min after Kwame's comment$/);
    expect(e.receipt.quotes.find((q) => q.role === 'ack')?.text).toContain('Terima kasih');
    expect(e.confidence).toBe(1);
  });

  it('credits whoever owned the issue when it was blocked, even after reassignment', () => {
    const n = normalizeJiraIssue(reassigned as unknown as JiraIssue, { siteUrl: 'https://x' });
    const ev = detectUnblocks(n.timeline, buildContext({ people: n.people }));
    expect(ev).toHaveLength(1);
    expect(ev[0]).toMatchObject({ helperId: 'u-legal', helpedId: 'u-old' });
    expect(ev[0].confidence).toBeCloseTo(0.75);
  });

});
