import { describe, expect, it } from 'vitest';
import { humanDuration, isQuestion, isSubstantive, isThanks, mentionsName, quote, toIso, wordsChanged } from '../src/engine';

describe('isThanks', () => {
  it.each([
    'Thanks Priya!',
    'thank you so much',
    'That worked 🙏',
    'makasih bang',
    'Terima kasih banyak',
    'terimakasih ya',
    'Works now, cheers',
    'Danke!',
    'gracias por la ayuda',
    'You rock',
    '👍',
  ])('recognises "%s"', (s) => expect(isThanks(s)).toBe(true));

  it.each(['Thanks in advance!', 'No thanks, I will do it myself', 'Thanks, but this did not fix it', 'Deploy is still failing', 'TIA, anyone?'])(
    'rejects "%s"',
    (s) => expect(isThanks(s)).toBe(false),
  );

  it('supports admin-configured extra words', () => {
    expect(isThanks('arigatou', ['arigatou'])).toBe(true);
    expect(isThanks('arigatou')).toBe(false);
  });
});

describe('isQuestion', () => {
  it.each([
    'How do I rotate the key?',
    'Does anyone know why checkout fails on Mondays?',
    'Any idea what the gateway expects?',
    'Is there a sandbox card for 3DS? I tried three.',
    "I'm stuck on the webhook signature, can anyone help?",
    'Gimana cara export laporan ini?',
  ])('detects "%s"', (s) => expect(isQuestion(s)).toBe(true));
  it.each(['Deployed to staging.', 'Blocked until the replica is resized.', '?', 'LGTM'])('ignores "%s"', (s) => expect(isQuestion(s)).toBe(false));
});

describe('text helpers', () => {
  it('isSubstantive weighs code/links lower than prose', () => {
    expect(isSubstantive('Use `buildRefundKey()` for retries')).toBe(true);
    expect(isSubstantive('ok will check')).toBe(false);
    expect(isSubstantive('The rotation job starts before the sidecar is ready so add an init container that waits')).toBe(true);
  });
  it('wordsChanged counts the multiset difference', () => {
    expect(wordsChanged('a b c', 'a b c')).toBe(0);
    expect(wordsChanged('a b c', 'a b d')).toBe(2);
    expect(wordsChanged('', 'one two three')).toBe(3);
  });
  it('quote trims on a word boundary with an ellipsis', () => {
    const q = quote('word '.repeat(100), 40);
    expect(q.length).toBeLessThanOrEqual(41);
    expect(q.endsWith('…')).toBe(true);
    expect(quote('  short   text ')).toBe('short text');
  });
  it('toIso normalises Jira offsets to UTC', () => {
    expect(toIso('2026-11-22T08:30:00.000+0700')).toBe('2026-11-22T01:30:00.000Z');
    expect(toIso('not a date')).toBe('not a date');
  });
  it('mentionsName matches first names as words, not substrings', () => {
    expect(mentionsName('thanks Ana!', 'Ana Kovač')).toBe(true);
    expect(mentionsName('thanks @ana', 'Ana Kovač')).toBe(true);
    expect(mentionsName('banana bread', 'Ana Kovač')).toBe(false);
  });
  it('humanDuration', () => {
    expect(humanDuration(0.25)).toBe('15 min');
    expect(humanDuration(3.2)).toBe('3h');
    expect(humanDuration(50)).toBe('2 days');
  });
});
