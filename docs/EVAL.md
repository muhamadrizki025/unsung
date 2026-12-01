# How precise is Unsung? (`npm run eval`)

Unsung only credits help it can show a receipt for, so the number that matters most is
**precision**: when it says someone helped, how often is that true? And because Unsung must not
invent credit, the second number is **false credits on noise**: threads with no help in them at all.

`npm run eval` scores two sets with the same normalisers and detectors a live scan uses, at default
settings, and writes [`eval/results.md`](../eval/results.md) (tables and every hand-set error) and
[`eval/synth-results.json`](../eval/synth-results.json).

## The headline (blind held-out set, 400 threads)

| Signal | Precision | Recall | TP | FP | FN |
|---|---|---|---|---|---|
| Unblocked | 0.93 | 0.89 | 83 | 6 | 10 |
| Answered | 0.70 | 0.77 | 76 | 32 | 23 |
| Cared for docs | 1.00 | 1.00 | 38 | 0 | 0 |
| New joiner (tag) | 0.77 | 0.80 | 53 | 16 | 13 |
| Cross-team (tag) | 0.84 | 0.86 | 184 | 35 | 29 |
| **All credits** | **0.84** | **0.86** | 197 | 38 | 33 |

**38 false credits on 184 noise-only threads** (one each on 38 of them).

This is *held-out B*: 400 synthetic threads whose wording was written **after** every fix below and
run once. It is the number to quote. Read the caveats before quoting it.

What it says plainly:
- **Unblocked is solid** (0.93): a status, flag or blocker link moving out of "blocked" is strong
  evidence, and the remaining errors are fellow sufferers phrased in ways the rules do not know.
- **Answered is the weak signal** (0.70). It leans on the asker saying thanks, and people say
  "ok, thanks" to non-answers, promises and small talk in endless ways. Every one of those
  false credits is a receipt with the quote on it, so a reader can see it is not help, and anyone
  involved can remove it with one click (**Not help?**), which hides it from every view and the agent.
- **Cared for docs** makes no errors here; its traps (owner edits, typo fixes, bots, minor edits)
  are structural, not linguistic.

## The sets

### 1. Synthetic scale set ([`eval/synth.ts`](../eval/synth.ts))
- A seeded generator (mulberry32) writes **400 threads per split** from 20 scenario templates:
  - honest help: unblocks by status / flag / blocker link (with named, unnamed or no thanks), two
    helpers on one blocker, full and short answers, threaded Confluence answers, page improvements
    by non-owners, plus two kinds of help the engine skips **by design** (the reporter supplying the
    fix; help more than 48 h before the unblock);
  - noise: "thanks in advance", counter-questions, the asker answering themselves (and a colleague
    saying "glad you found it"), bot replies, small talk ("how was your weekend?"), status pings on a
    blocked issue, "no idea, ask Legal", "I'll check and get back to you", "I'm also blocked",
    owner edits, typo fixes and bot edits on pages.
- A **third cast** (People Ops, Support, Finance, IT, Sales, Marketing, Legal; four new joiners),
  different from both the sample data and the hand set. English, Indonesian, Javanese and Sundanese
  thanks; Indonesian questions and answers.
- Labels come from the scenario, decided before any detector runs. Tags are labelled from their
  definitions (cross-team = different teams; new joiner = joined ≤ 90 days before the help).
- Three splits share the templates but use **disjoint phrase pools** and different seeds:

| Split | Seed | Role |
|---|---|---|
| `dev` | 20261201 | I read its errors and fixed detector bugs against it |
| `heldout` (A) | 7000007 | Blind for round 1; **not blind after round 2** (see below) |
| `heldoutB` | 31337 | Written after both rounds, run once: the published number |

### 2. Hand set ([`eval/cases.ts`](../eval/cases.ts))
63 hand-written cases (35 with real help, 28 traps) with yet another cast, kept as a regression
test. Two of its errors (J14 "I am also blocked", J43 "Let me think…") are now fixed by the general
rules below, so its **1.00 precision / 0.85 recall is in-sample** and not a claim.

## What the scale eval found, and what changed

| Run | Dev P / R | Held-out A P / R | Held-out B P / R | Noise credits (A or B) |
|---|---|---|---|---|
| Before any change (2026-11-29 engine) | 0.77 / 0.81 | 0.79 / 0.80 | – | 47 of 197 (A) |
| Round 1: fixes from dev errors only | 1.00 / 0.86 | **0.77 / 0.87** | – | 58 of 197 (A) |
| Round 2: rules widened from general language | 1.00 / 0.86 | 1.00 / 0.87 (not blind) | **0.84 / 0.86** | 38 of 184 (B) |

**Round 1** (bugs found on dev, each fixed with a test in `test/scale-fixes.test.ts`):
- Indonesian questions starting with *kapan, siapa, berapa, di mana…* were not recognised as questions,
  so their answers were never credited (recall bug).
- Javanese and Sundanese thanks (*suwun, matur suwun, nuhun*) were not recognised.
- "Thanks anyway" counted as an acknowledgement.
- Replies that answer nothing ("no idea, maybe ask Legal", "I'll check with the vendor and get back
  to you") were credited when the asker said thanks out of politeness.
- Small talk ("how was your weekend?", lunch plans) was treated as a question.
- "I am also blocked by this" (a long, substantive-looking line) was credited as the unblock.

Round 1 lifted dev to 1.00, but on blind held-out A precision **fell** from 0.79 to 0.77: the fixes
were phrase lists, the held-out split phrased the same things differently, and better question
recognition found more polite non-answers to credit. That is exactly what a held-out set is for.

**Round 2** replaced the phrase lists with general rules written from how people decline, defer
and chat in English and Indonesian (no idea / dunno / not my area / *belum tahu*; let me ask /
circle back / *nanti aku tanyakan*; small talk keeps work words like "client dinner" or "holiday
calendar" as real questions; a deferral only counts when it leads the reply, so "…the steps are X.
I will also update the wiki" stays an answer). Because I also wrote the held-out A phrases, held-out
A is no longer blind after this round, so I wrote held-out B and ran it once.

## Caveats (read before quoting)

- **Synthetic, and one author.** Every thread is generated from templates I wrote. Disjoint
  phrase pools stop the eval from rewarding fixes to the exact errors seen, but not from my sense of
  how people write. Real threads are messier. This is a stress test, not a field study.
- **Held-out B is blind to the fixes, not to the engine.** I wrote its pools knowing roughly how the
  rules work and tried to phrase things naturally, not adversarially.
- **Recall misses are mostly by design:** answers with no acknowledgement stay under the 0.5
  confidence bar unless they are addressed to the asker; reporters are never credited for
  unblocking their own tickets; help more than 48 h before the unblock is outside the window (a
  setting).
- `test/eval.test.ts` keeps CI floors: hand set ≥ 0.9 precision, held-out B ≥ 0.8 precision and at
  most 45 false credits on its noise threads.

## What would make it better
- Consented, anonymised real threads from a pilot team as a true held-out set.
- For Answered: weigh *what* the reply says (a step, a link, a value, a name) more and the asker's
  "thanks" less, and show unacknowledged answers as "suggested" instead of credited.
