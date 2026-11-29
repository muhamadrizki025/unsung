import { describe, expect, it } from 'vitest';
import { detectAll, detectAnswers } from '../src/engine';
import { c, ctx, issue, pageT, t } from './helpers';

describe('S2 answered-a-question detector', () => {
  it('credits the reply and uses the acknowledgement as a receipt', () => {
    const tl = issue({
      comments: [
        c('u-ben', t(3, 9), 'How do I get the merchant timezone for the payout report?'),
        c('u-ana', t(3, 11), 'It lives in merchant-settings: GET /settings/{id} and read locale.tz. The report job already has a client.', { mentions: ['u-ben'] }),
        c('u-ben', t(3, 12), 'Thanks Ana, that was it!'),
      ],
    });
    const [e] = detectAnswers(tl, ctx());
    expect(e).toMatchObject({ kind: 'answer', helperId: 'u-ana', helpedId: 'u-ben' });
    expect(e.confidence).toBe(0.9);
    expect(e.receipt.quotes.map((q) => q.role)).toEqual(['context', 'help', 'ack']);
    expect(e.receipt.facts).toEqual(['Replied 2h after the question', 'Ben confirmed it helped']);
  });

  it('keeps unconfirmed answers below the default threshold unless substantive and addressed', () => {
    const vague = issue({ comments: [c('u-ben', t(3, 9), 'Why does checkout-e2e fail on Mondays?'), c('u-ana', t(3, 10), 'Could be the weekly cron, not sure honestly.')] });
    expect(detectAll([vague], ctx())).toEqual([]);
    const solid = issue({
      comments: [
        c('u-ben', t(3, 9), 'Why does checkout-e2e fail on Mondays?'),
        c('u-ana', t(3, 10), 'Ben, the weekly cache purge runs Monday 06:00 UTC and the e2e fixtures read from that cache. Pin the fixture TTL in e2e/config.ts.'),
      ],
    });
    const ev = detectAll([solid], ctx());
    expect(ev).toHaveLength(1);
    expect(ev[0].receipt.facts[1]).toBe('Not confirmed by the asker yet');
  });

  it('does not treat "thanks in advance" as an acknowledgement', () => {
    const tl = issue({
      comments: [c('u-ben', t(3, 9), 'Does anyone know how to export the chargeback CSV?'), c('u-ana', t(3, 10), 'Not sure, maybe ask finance?'), c('u-ben', t(3, 11), 'Thanks in advance!')],
    });
    expect(detectAll([tl], ctx())).toEqual([]);
  });

  it('does not credit a counter-question', () => {
    const tl = issue({ comments: [c('u-ben', t(3, 9), 'How do I rotate the key?'), c('u-ana', t(3, 10), 'Which key do you mean, the API one?'), c('u-ben', t(3, 11), 'thanks')] });
    expect(detectAnswers(tl, ctx())).toEqual([]);
  });

  it('follows Confluence threads: reply and ack via parentId', () => {
    const tl = pageT({
      comments: [
        c('u-dan', t(4, 9), 'Is the service template the payments one or the generic one?', { id: 'q' }),
        c('u-cara', t(4, 10), 'Unrelated: page looks great.'),
        c('u-ana', t(4, 11), 'The generic one in platform/templates; the payments template is only for card data services.', { parentId: 'q' }),
        c('u-dan', t(4, 12), 'Thanks, that cleared it up.', { parentId: 'q' }),
      ],
    });
    const [e] = detectAnswers(tl, ctx());
    expect(e).toMatchObject({ helperId: 'u-ana', helpedId: 'u-dan', sourceType: 'confluence' });
    expect(e.tags).toContain('newcomer');
    expect(e.receipt.headline).toBe('Ana answered Dan\'s question on “Doc”');
  });

  it('ignores replies outside the answer window', () => {
    const tl = issue({ comments: [c('u-ben', t(1, 9), 'How do I rotate the key?'), c('u-ana', t(9, 9), 'Run the rotate-key job in the platform pipeline with the service name.'), c('u-ben', t(9, 10), 'thanks!')] });
    expect(detectAnswers(tl, ctx())).toEqual([]);
  });
});
