/**
 * Detector bugs found by the synthetic scale eval (eval/synth.ts, DEV split only).
 * Each case is written in fresh wording, not copied from the generator, so the tests pin the rule
 * rather than one phrase.
 */
import { describe, expect, it } from 'vitest';
import { detectAll, isQuestion, isThanks } from '../src/engine';
import { c, ctx, issue, t } from './helpers';

describe('scale-eval fixes: lexicon', () => {
  it.each(['Kapan rapat evaluasi dimulai?', 'Siapa yang pegang akses gudang?', 'Berapa sisa cuti saya tahun ini?', 'Di mana form klaim asuransi?'])(
    'recognises the Indonesian question "%s"',
    (s) => expect(isQuestion(s)).toBe(true),
  );
  it.each(['Suwun mas!', 'Nuhun, Dewi', 'matur suwun'])('recognises the Javanese/Sundanese thanks "%s"', (s) => expect(isThanks(s)).toBe(true));
  it.each(['Ok, thanks anyway.', 'Thank you anyway!'])('rejects the consolation "%s"', (s) => expect(isThanks(s)).toBe(false));
});

describe('scale-eval fixes: answers', () => {
  it('a "no idea" reply followed by a polite thanks is not an answer', () => {
    const tl = issue({
      comments: [
        c('u-ben', t(3, 9), 'How do we request a parking permit for visitors?'),
        c('u-ana', t(3, 10), 'Not sure honestly, I always just ask reception about this kind of thing.'),
        c('u-ben', t(3, 11), 'Ok, thanks Ana.'),
      ],
    });
    expect(detectAll([tl], ctx())).toEqual([]);
  });

  it('a promise to look later is not an answer, even when the asker says thanks', () => {
    const tl = issue({
      comments: [
        c('u-ben', t(3, 9), 'Which cost centre do conference tickets go to?'),
        c('u-ana', t(3, 10), 'Good one, let me check with the controller this week and I will get back to you.'),
        c('u-ben', t(3, 11), 'Thank you Ana!'),
      ],
    });
    expect(detectAll([tl], ctx())).toEqual([]);
  });

  it('small talk is not a question worth credit', () => {
    const tl = issue({
      comments: [
        c('u-ben', t(3, 9), 'Anyone joining for lunch on Thursday?'),
        c('u-ana', t(3, 10), 'Yes please, I will book the usual table by the window for six people.'),
        c('u-ben', t(3, 11), 'Great, thanks!'),
      ],
    });
    expect(detectAll([tl], ctx())).toEqual([]);
  });

  it('a real answer that opens with "not sure about X, but" and carries a link still counts', () => {
    const tl = issue({
      comments: [
        c('u-ben', t(3, 9), 'How do we request a parking permit for visitors?'),
        c('u-ana', t(3, 10), 'Not sure about weekends, but on weekdays fill in the visitor form at https://intra.example.com/parking a day ahead.'),
        c('u-ben', t(3, 11), 'Thanks Ana, done.'),
      ],
    });
    expect(detectAll([tl], ctx())).toHaveLength(1);
  });
});

describe('scale-eval fixes: unblocks', () => {
  const blocked = (text: string, ack?: string) =>
    issue({
      assigneeId: 'u-ben',
      changes: [
        { at: t(3, 9), authorId: 'u-ben', field: 'status', from: 'In Progress', to: 'Blocked' },
        { at: t(3, 15), authorId: 'u-ben', field: 'status', from: 'Blocked', to: 'In Progress' },
      ],
      comments: [c('u-ana', t(3, 11), text), ...(ack ? [c('u-ben', t(3, 14), ack)] : [])],
    });
  it('"I am also blocked" is not what unblocked it', () => {
    expect(detectAll([blocked('I am also blocked by this, our nightly sync has been red since Tuesday and finance cannot close.')], ctx())).toEqual([]);
  });
  it('a substantive fix with no thanks is still credited', () => {
    expect(detectAll([blocked('Rotated the expired token on the sync service and re-ran the job; the nightly sync is green again.')], ctx())).toHaveLength(1);
  });
});

describe('round 2: rules widened from general language, not from one split', () => {
  const ask = (reply: string, close = 'Thanks!') =>
    issue({ comments: [c('u-ben', t(3, 9), 'Which form do I use for a travel advance?'), c('u-ana', t(3, 10), reply), c('u-ben', t(3, 11), close)] });
  it.each([
    'Dunno, that is really one for the travel desk I think.',
    'Beats me, I have only ever used the corporate card for trips.',
    'Not my department unfortunately, the finance folks would know.',
    'Belum tahu juga, aku baru pertama kali dengar soal itu.',
    'Thanks for raising it. I will find out from the travel desk and update this ticket.',
    'Good one. Let me ask around after standup and circle back.',
    'Nanti aku tanyakan ke tim travel ya, belum pernah urus juga.',
  ])('no credit for the non-answer "%s"', (reply) => expect(detectAll([ask(reply)], ctx())).toEqual([]));

  it('an answer that ends with "I will also update the wiki" still counts', () => {
    expect(detectAll([ask('Use the TA-2 form in the expense tool and attach the trip approval; finance pays it within two days. I will also update the wiki page.', 'Thanks Ana!')], ctx())).toHaveLength(1);
  });

  it.each(['Thanks all the same.', 'Ok, thanks though.'])('"%s" after an answer is not an acknowledgement', (s) => expect(isThanks(s)).toBe(false));

  it.each(['Anyone fancy coffee after the all-hands?', 'Who is going to the team dinner?', 'Gimana liburan kemarin?', 'Did you have a good birthday?'])(
    'small talk "%s" is not a question worth credit',
    (q) => {
      const tl = issue({ comments: [c('u-ben', t(3, 9), q), c('u-ana', t(3, 10), 'Absolutely, count me in and I will bring the snacks for everyone this time around.'), c('u-ben', t(3, 11), 'Nice, thanks!')] });
      expect(detectAll([tl], ctx())).toEqual([]);
    },
  );

  it.each(['Can I expense a client dinner over 60 euro?', 'Is the 2027 holiday calendar published yet?'])('a work question that mentions "%s" is still a question', (q) => {
    const tl = issue({ comments: [c('u-ben', t(3, 9), q), c('u-ana', t(3, 10), 'Yes, with the receipt and attendee list attached; the policy page has the details for each country.'), c('u-ben', t(3, 11), 'Thanks Ana!')] });
    expect(detectAll([tl], ctx())).toHaveLength(1);
  });

  it.each(['Also stuck on this here, none of our reports load since the upgrade went out this morning.', 'Kena juga di tim kami, laporan tidak bisa dibuka sejak update tadi pagi sama sekali.'])(
    'a fellow sufferer is not an unblocker: "%s"',
    (text) => {
      const tl = issue({
        assigneeId: 'u-ben',
        changes: [
          { at: t(3, 9), authorId: 'u-ben', field: 'status', from: 'In Progress', to: 'Blocked' },
          { at: t(3, 15), authorId: 'u-ben', field: 'status', from: 'Blocked', to: 'In Progress' },
        ],
        comments: [c('u-ana', t(3, 11), text)],
      });
      expect(detectAll([tl], ctx())).toEqual([]);
    },
  );
});
