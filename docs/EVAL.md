# How precise is Unsung? (`npm run eval`)

Unsung only credits help it can show a receipt for, so the number that matters most is
**precision**: when it says someone helped, how often is that true?

## The set

- **63 labelled cases** in [`eval/cases.ts`](../eval/cases.ts): 35 threads with real help and
  **28 traps** that look like help and are not ("any ETA?", "+1, me too", "good luck!", "thanks in
  advance" with no reply, counter-questions, "no idea, ask Legal", a bot's auto-reply, the asker
  answering themselves, a typo fix, an automation reformatting a page, the owner editing their own page).
- A **different cast** from the sample data (People Ops, Finance, Support, Legal, Platform; two new
  joiners), so the engine is not graded on the data it was built with. English and Indonesian.
- Each case is a raw Jira REST issue or Confluence page, run through the same normalisers and
  detectors as a live scan, with default settings.
- Labels are what a fair reader would credit after reading the thread. Cross-team and new-joiner
  tags are labelled by hand on each expected credit.

## Results (default settings)

| Signal | Precision | Recall | TP | FP | FN |
|---|---|---|---|---|---|
| Unblocked | 0.92 | 0.86 | 12 | 1 | 2 |
| Answered | 0.94 | 0.80 | 16 | 1 | 4 |
| Cared for docs | 1.00 | 1.00 | 7 | 0 | 0 |
| New joiner (tag) | 0.94 | 0.88 | 15 | 1 | 2 |
| Cross-team (tag) | 0.96 | 0.86 | 25 | 1 | 4 |
| **All credits** | **0.95** | **0.85** | 35 | 2 | 6 |

**2 of 28 traps** earned any credit.

### Before and after one fix (read this before quoting the numbers)

The first run of this set found a real weakness: Unblocked credited **any** non-owner comment made
while an issue was blocked, so status pings and social lines got credit (precision 0.67, 7 of 28
traps credited, overall 0.83 / 0.85). I added one general rule: without the owner's
acknowledgement, the comment itself must carry help (substantive, and not a question). Unblocked
precision went to 0.92 and recall did not change.

That fix was made **after** seeing this set, so 0.95 is an in-sample number and likely optimistic.
The pre-fix run (0.83 precision overall) is the honest lower bound for unseen data until a
held-out set exists. The cases are small, synthetic and written by me; they are a regression test
and a sanity check, not a field study.

## What it still gets wrong

False positives (2):
- Someone says "I am also blocked by this…" (a long, substantive-looking line) and the vendor
  then fixes it. Credited as an unblock.
- An asker thanks the person who raised the question ("Thanks for flagging, Rina…") without
  answering. Credited as an answer.

Misses (6), mostly by design, because precision comes first:
- Help more than 48 h before the unblock (the window is a setting).
- The reporter supplying the missing piece (reporters are never credited for unblocking their own tickets).
- Short, correct answers with no acknowledgement (a single link, a one-line policy answer), which
  stay under the 0.5 confidence bar.
- A second question in the same thread from the same asker.
- The fourth answer to the same person on the same day (at most three per pair per day).

Run it yourself: `npm run eval` prints this table and every error; the raw numbers are in
`eval/results.json`. `test/eval.test.ts` keeps overall precision at or above 0.9 in CI.
